<?php
/**
 * GET/PUT /backend/api/configuracion.php
 *
 * GET  -> configuración pública del sistema (términos de cotización).
 * PUT  -> actualiza la configuración (solo administradores).
 */

require __DIR__ . '/../config/database.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $stmt = db()->prepare(
        'SELECT valor FROM configuracion_sistema WHERE clave = ?'
    );
    $stmt->execute(['terminos_cotizacion']);
    $valor = $stmt->fetchColumn();

    jsonResponse([
        'terminos_cotizacion' => $valor === false ? '' : (string) $valor,
    ]);
}

if ($method !== 'PUT' && $method !== 'POST') {
    jsonResponse(['error' => 'Método no permitido'], 405);
}

requireAdmin();

$input = jsonBody();
if (!array_key_exists('terminos_cotizacion', $input)) {
    jsonResponse(['error' => 'Falta el campo terminos_cotizacion.'], 422);
}

$terminos = textValue($input['terminos_cotizacion'], 8000);

db()->prepare(
    'INSERT INTO configuracion_sistema (clave, valor)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE valor = VALUES(valor)'
)->execute(['terminos_cotizacion', $terminos]);

jsonResponse([
    'success' => true,
    'message' => 'Términos de cotización actualizados.',
    'terminos_cotizacion' => $terminos,
]);
