<?php
/**
 * /backend/api/usuarios.php
 * Gestión de usuarios y permisos (módulo de Seguridad / OSI).
 * Accesible para roles 'osi' y 'admin'.
 *
 * GET    -> Lista de usuarios.
 * POST   -> Alta de usuario (debe_cambiar_password = 1).
 * PUT    -> Edición de datos, rol, permisos, estado o reseteo de contraseña.
 * PATCH  -> Baja lógica / reactivación.
 * DELETE -> Baja lógica.
 */

require __DIR__ . '/../config/database.php';

const ROLES_VALIDOS = ['admin', 'ventas', 'osi'];

$method = $_SERVER['REQUEST_METHOD'];
$auth = requireOsiOrAdmin();

switch ($method) {
    case 'GET':
        listarUsuarios();
        break;
    case 'POST':
        crearUsuario();
        break;
    case 'PUT':
        actualizarUsuario($auth);
        break;
    case 'PATCH':
    case 'DELETE':
        cambiarEstadoUsuario($auth);
        break;
    default:
        jsonResponse(['error' => 'Método no permitido'], 405);
}

// ------------------------------------------------------------

function asegurarRolId(string $rol): int
{
    $nombreRol = $rol === 'osi' ? 'OSI' : ucfirst($rol);
    $stmt = db()->prepare('SELECT id FROM roles WHERE LOWER(nombre) = LOWER(?) LIMIT 1');
    $stmt->execute([$nombreRol]);
    $id = $stmt->fetchColumn();
    if ($id !== false) {
        return (int) $id;
    }
    db()->prepare('INSERT INTO roles (nombre) VALUES (?)')->execute([$nombreRol]);
    return (int) db()->lastInsertId();
}

function normalizarRol($valor, string $defecto = 'ventas'): string
{
    $rol = strtolower(textValue($valor, 30));
    return in_array($rol, ROLES_VALIDOS, true) ? $rol : $defecto;
}

function normalizarPermisos($valor): array
{
    if (!is_array($valor)) {
        $valor = parsePermisos($valor);
    }
    $limpios = [];
    foreach ($valor as $modulo) {
        $modulo = strtolower(textValue($modulo, 50));
        if ($modulo !== '' && !in_array($modulo, $limpios, true)) {
            $limpios[] = $modulo;
        }
    }
    return $limpios;
}

function usuarioResponse(array $row): array
{
    return [
        'id'                    => (int) $row['id'],
        'nombre'                => $row['nombre'],
        'email'                 => $row['email'],
        'rol'                   => strtolower((string) ($row['rol'] ?? 'ventas')),
        'estado'                => (int) ($row['estado'] ?? 1),
        'permisos'              => parsePermisos($row['permisos'] ?? null),
        'debe_cambiar_password' => (int) ($row['debe_cambiar_password'] ?? 0) === 1,
        'created_at'            => $row['created_at'] ?? null,
    ];
}

function listarUsuarios(): void
{
    $stmt = db()->query(
        'SELECT id, nombre, email, rol, estado, permisos, debe_cambiar_password, created_at
           FROM usuarios
          ORDER BY id ASC'
    );
    $usuarios = array_map('usuarioResponse', $stmt->fetchAll());

    jsonResponse(['usuarios' => $usuarios]);
}

function crearUsuario(): void
{
    $input = jsonBody();
    $nombre = textValue($input['nombre'] ?? '', 120);
    $email = strtolower(textValue($input['email'] ?? '', 150));
    $password = (string) ($input['password'] ?? '');
    $rol = normalizarRol($input['rol'] ?? 'ventas');
    $permisos = normalizarPermisos($input['permisos'] ?? []);

    if ($nombre === '' || $email === '' || $password === '') {
        jsonResponse(['error' => 'Nombre, correo y contraseña son obligatorios.'], 422);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonResponse(['error' => 'El correo electrónico no es válido.'], 422);
    }
    if (strlen($password) < 8) {
        jsonResponse(['error' => 'La contraseña temporal debe tener al menos 8 caracteres.'], 422);
    }

    $stmt = db()->prepare('SELECT id FROM usuarios WHERE email = ?');
    $stmt->execute([$email]);
    if ($stmt->fetch()) {
        jsonResponse(['error' => 'Ya existe un usuario con ese correo.'], 422);
    }

    $rolId = asegurarRolId($rol);
    $stmt = db()->prepare(
        'INSERT INTO usuarios
            (nombre, email, password, rol_id, rol, estado, debe_cambiar_password, permisos)
         VALUES (?, ?, ?, ?, ?, 1, 1, ?)'
    );
    $stmt->execute([
        $nombre,
        $email,
        password_hash($password, PASSWORD_BCRYPT),
        $rolId,
        $rol,
        json_encode($permisos, JSON_UNESCAPED_UNICODE),
    ]);

    $id = (int) db()->lastInsertId();
    jsonResponse([
        'success'  => true,
        'message'  => 'Usuario creado correctamente. Deberá cambiar su contraseña en el primer ingreso.',
        'usuario'  => obtenerUsuario($id),
    ], 201);
}

function actualizarUsuario(array $auth): void
{
    $input = jsonBody();
    $id = (int) ($_GET['id'] ?? ($input['id'] ?? 0));
    if ($id <= 0) {
        jsonResponse(['error' => 'El id del usuario es obligatorio.'], 422);
    }

    $actual = obtenerFilaUsuario($id);
    if (!$actual) {
        jsonResponse(['error' => 'Usuario no encontrado.'], 404);
    }

    $nombre = array_key_exists('nombre', $input)
        ? textValue($input['nombre'], 120)
        : $actual['nombre'];
    $email = array_key_exists('email', $input)
        ? strtolower(textValue($input['email'], 150))
        : $actual['email'];
    $rol = array_key_exists('rol', $input)
        ? normalizarRol($input['rol'], strtolower((string) $actual['rol']))
        : strtolower((string) $actual['rol']);
    $estado = array_key_exists('estado', $input)
        ? (int) $input['estado'] === 0 ? 0 : 1
        : (int) $actual['estado'];
    $permisos = array_key_exists('permisos', $input)
        ? normalizarPermisos($input['permisos'])
        : parsePermisos($actual['permisos'] ?? null);
    $debeCambiar = (int) ($actual['debe_cambiar_password'] ?? 0);

    if ($nombre === '' || $email === '') {
        jsonResponse(['error' => 'Nombre y correo son obligatorios.'], 422);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonResponse(['error' => 'El correo electrónico no es válido.'], 422);
    }
    if ($id === (int) $auth['id'] && $estado === 0) {
        jsonResponse(['error' => 'No puedes dar de baja tu propia cuenta.'], 422);
    }

    $stmt = db()->prepare('SELECT id FROM usuarios WHERE email = ? AND id <> ?');
    $stmt->execute([$email, $id]);
    if ($stmt->fetch()) {
        jsonResponse(['error' => 'Ya existe otro usuario con ese correo.'], 422);
    }

    $passwordNueva = (string) ($input['password'] ?? $input['reset_password'] ?? '');
    if ($passwordNueva !== '') {
        if (strlen($passwordNueva) < 8) {
            jsonResponse(['error' => 'La contraseña temporal debe tener al menos 8 caracteres.'], 422);
        }
        $debeCambiar = 1;
    }

    $rolId = asegurarRolId($rol);

    $sql = 'UPDATE usuarios
               SET nombre = ?, email = ?, rol_id = ?, rol = ?, estado = ?, permisos = ?, debe_cambiar_password = ?';
    $params = [
        $nombre,
        $email,
        $rolId,
        $rol,
        $estado,
        json_encode($permisos, JSON_UNESCAPED_UNICODE),
        $debeCambiar,
    ];

    if ($passwordNueva !== '') {
        $sql .= ', password = ?';
        $params[] = password_hash($passwordNueva, PASSWORD_BCRYPT);
    }

    $sql .= ' WHERE id = ?';
    $params[] = $id;

    db()->prepare($sql)->execute($params);

    jsonResponse([
        'success' => true,
        'message' => 'Usuario actualizado correctamente.',
        'usuario' => obtenerUsuario($id),
    ]);
}

function cambiarEstadoUsuario(array $auth): void
{
    $input = jsonBody();
    $id = (int) ($_GET['id'] ?? ($input['id'] ?? 0));
    if ($id <= 0) {
        jsonResponse(['error' => 'El id del usuario es obligatorio.'], 422);
    }

    $actual = obtenerFilaUsuario($id);
    if (!$actual) {
        jsonResponse(['error' => 'Usuario no encontrado.'], 404);
    }

    if ($id === (int) $auth['id']) {
        jsonResponse(['error' => 'No puedes cambiar el estado de tu propia cuenta.'], 422);
    }

    $estado = array_key_exists('estado', $input)
        ? (int) $input['estado'] === 0 ? 0 : 1
        : ((int) $actual['estado'] === 1 ? 0 : 1);

    db()->prepare('UPDATE usuarios SET estado = ? WHERE id = ?')->execute([$estado, $id]);

    jsonResponse([
        'success' => true,
        'message' => $estado === 1 ? 'Usuario reactivado correctamente.' : 'Usuario dado de baja correctamente.',
        'usuario' => obtenerUsuario($id),
    ]);
}

function obtenerFilaUsuario(int $id): ?array
{
    $stmt = db()->prepare(
        'SELECT id, nombre, email, rol, estado, permisos, debe_cambiar_password, created_at
           FROM usuarios
          WHERE id = ?'
    );
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function obtenerUsuario(int $id): ?array
{
    $row = obtenerFilaUsuario($id);
    return $row ? usuarioResponse($row) : null;
}
