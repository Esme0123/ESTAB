<?php
/**
 * POST /backend/api/login.php
 * Autenticación por email y password.
 * Retorna token, nombre, email y rol.
 * Además abre una sesión PHP (PHPSESSID) como segunda vía de autenticación.
 */

require __DIR__ . '/../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'Método no permitido'], 405);
}

$input = jsonBody();
$email = strtolower(trim($input['email'] ?? ''));
$password = $input['password'] ?? '';

if ($email === '' || $password === '') {
    jsonResponse(['error' => 'Email y contraseña son obligatorios'], 422);
}

$stmt = db()->prepare(
    'SELECT u.id, u.nombre, u.email, u.password,
            COALESCE(NULLIF(u.rol, \'\'), LOWER(r.nombre)) AS rol,
            u.estado, u.debe_cambiar_password, u.permisos
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
      WHERE u.email = ?'
);
$stmt->execute([$email]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password'])) {
    jsonResponse(['error' => 'Credenciales incorrectas. Verifica e inténtalo de nuevo.'], 401);
}

if ((int) ($user['estado'] ?? 1) !== 1) {
    jsonResponse(['error' => 'Usuario dado de baja o inactivo'], 403);
}

$user['rol'] = strtolower((string) $user['rol']);
$permisos = parsePermisos($user['permisos'] ?? null);
$debeCambiarPassword = (int) ($user['debe_cambiar_password'] ?? 0) === 1;

// Sesión PHP: permite seguir autenticado aunque el token caduque.
if (session_status() === PHP_SESSION_NONE) {
    session_start([
        'cookie_httponly' => true,
        'cookie_samesite' => 'Lax',
        'use_strict_mode' => 1,
        'use_only_cookies' => 1,
    ]);
}
loginPhpSession(array_merge($user, ['permisos' => $permisos]));

jsonResponse([
    'token'                 => generateToken((int) $user['id']),
    'nombre'                => $user['nombre'],
    'email'                 => $user['email'],
    'rol'                   => $user['rol'],
    'estado'                => (int) ($user['estado'] ?? 1),
    'permisos'              => $permisos,
    'debe_cambiar_password' => $debeCambiarPassword,
]);