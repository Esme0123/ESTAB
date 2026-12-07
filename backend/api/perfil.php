<?php
/**
 * /backend/api/perfil.php
 * Perfil del usuario autenticado (cualquier rol).
 *
 * GET -> datos actuales (id, nombre, email, rol, permisos).
 * PUT -> actualiza nombre/email y/o cambia la contraseña.
 */

require __DIR__ . '/../config/database.php';

$method = $_SERVER['REQUEST_METHOD'];
$auth = authUser();

if (!$auth) {
    jsonResponse(['error' => 'Sesión no válida o expirada. Inicia sesión nuevamente.'], 401);
}

if ($method === 'GET') {
    jsonResponse([
        'id'                    => (int) $auth['id'],
        'nombre'                => $auth['nombre'],
        'email'                 => $auth['email'],
        'rol'                   => strtolower((string) $auth['rol']),
        'estado'                => (int) ($auth['estado'] ?? 1),
        'permisos'              => parsePermisos($auth['permisos'] ?? null),
        'debe_cambiar_password' => (bool) ($auth['debe_cambiar_password'] ?? false),
    ]);
}

if ($method !== 'PUT') {
    jsonResponse(['error' => 'Método no permitido'], 405);
}

$input = jsonBody();

$stmt = db()->prepare('SELECT * FROM usuarios WHERE id = ?');
$stmt->execute([(int) $auth['id']]);
$actual = $stmt->fetch();
if (!$actual) {
    jsonResponse(['error' => 'Usuario no encontrado.'], 404);
}

$nombre = array_key_exists('nombre', $input)
    ? textValue($input['nombre'], 120)
    : $actual['nombre'];
$email = array_key_exists('email', $input)
    ? strtolower(textValue($input['email'], 150))
    : $actual['email'];

if ($nombre === '' || $email === '') {
    jsonResponse(['error' => 'Nombre y correo son obligatorios.'], 422);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['error' => 'El correo electrónico no es válido.'], 422);
}

$stmt = db()->prepare('SELECT id FROM usuarios WHERE email = ? AND id <> ?');
$stmt->execute([$email, (int) $auth['id']]);
if ($stmt->fetch()) {
    jsonResponse(['error' => 'Ese correo ya está registrado por otro usuario.'], 422);
}

$nuevaPassword = (string) ($input['nueva_password'] ?? $input['password'] ?? '');
$passwordActual = (string) ($input['password_actual'] ?? $input['current_password'] ?? '');
$confirmar = (string) ($input['confirmar_password'] ?? $input['confirm_password'] ?? '');
$debeCambiar = (int) ($actual['debe_cambiar_password'] ?? 0) === 1;

$cambiaPassword = $nuevaPassword !== '';

if ($cambiaPassword) {
    $errorSeguridad = validarPasswordSegura($nuevaPassword);
    if ($errorSeguridad !== null) {
        jsonResponse(['error' => $errorSeguridad], 422);
    }
    if ($confirmar !== '' && $confirmar !== $nuevaPassword) {
        jsonResponse(['error' => 'La confirmación de la contraseña no coincide.'], 422);
    }

    // En el primer ingreso (cambio obligatorio) se permite fijar la nueva
    // contraseña sin la anterior. Fuera de ese caso se exige la actual.
    if (!$debeCambiar) {
        if ($passwordActual === '' || !password_verify($passwordActual, $actual['password'])) {
            jsonResponse(['error' => 'La contraseña actual no es correcta.'], 422);
        }
    }
}

$sql = 'UPDATE usuarios SET nombre = ?, email = ?';
$params = [$nombre, $email];

if ($cambiaPassword) {
    $sql .= ', password = ?, debe_cambiar_password = 0';
    $params[] = password_hash($nuevaPassword, PASSWORD_BCRYPT);
}

$sql .= ' WHERE id = ?';
$params[] = (int) $auth['id'];

db()->prepare($sql)->execute($params);

$stored = db()->prepare(
    'SELECT u.id, u.nombre, u.email,
            COALESCE(NULLIF(u.rol, \'\'), LOWER(r.nombre)) AS rol,
            u.estado, u.permisos, u.debe_cambiar_password
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
      WHERE u.id = ?'
);
$stored->execute([(int) $auth['id']]);
$user = $stored->fetch();

jsonResponse([
    'success' => true,
    'message' => $cambiaPassword
        ? 'Contraseña actualizada correctamente.'
        : 'Perfil actualizado correctamente.',
    'usuario' => [
        'id'                    => (int) $user['id'],
        'nombre'                => $user['nombre'],
        'email'                 => $user['email'],
        'rol'                   => strtolower((string) $user['rol']),
        'estado'                => (int) ($user['estado'] ?? 1),
        'permisos'              => parsePermisos($user['permisos'] ?? null),
        'debe_cambiar_password' => (int) ($user['debe_cambiar_password'] ?? 0) === 1,
    ],
]);
