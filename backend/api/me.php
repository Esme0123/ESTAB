<?php
/**
 * GET /backend/api/me.php
 * Devuelve el usuario autenticado (sesión PHP o token Bearer).
 */

require __DIR__ . '/../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    jsonResponse(['error' => 'Método no permitido'], 405);
}

$user = authUser();
if (!$user) {
    jsonResponse(['error' => 'Sesión no válida o expirada. Inicia sesión nuevamente.'], 401);
}

jsonResponse([
    'id'                    => (int) $user['id'],
    'nombre'                => $user['nombre'],
    'email'                 => $user['email'],
    'rol'                   => strtolower((string) $user['rol']),
    'estado'                => (int) ($user['estado'] ?? 1),
    'permisos'              => parsePermisos($user['permisos'] ?? null),
    'debe_cambiar_password' => (bool) ($user['debe_cambiar_password'] ?? false),
]);
