<?php
/**
 * POST /backend/api/contacto.php
 * Recibe el formulario de Contáctenos y envía un correo real a Estab Group.
 */

require __DIR__ . '/../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'Método no permitido'], 405);
}

$input = jsonBody();
$nombre = textValue($input['nombre'] ?? '', 120);
$correo = textValue($input['correo'] ?? '', 150);
$telefono = textValue($input['telefono'] ?? '', 40);
$mensaje = textValue($input['mensaje'] ?? '', 4000);

if ($nombre === '' || $correo === '' || $telefono === '' || $mensaje === '') {
    jsonResponse(['error' => 'Todos los campos son obligatorios.'], 422);
}

if (!filter_var($correo, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['error' => 'El correo electrónico no tiene un formato válido.'], 422);
}

$destinatario = 'estabgroup@gmail.com';
$asunto = 'Nueva Consulta Web - Estab Group: ' . $nombre;

$cuerpo = implode("\n", [
    'Nueva consulta recibida desde el formulario web de Estab Group S.R.L.',
    '',
    'Datos del cliente:',
    '----------------------------------------',
    'Nombre: ' . $nombre,
    'Correo: ' . $correo,
    'Teléfono: ' . $telefono,
    '',
    'Mensaje:',
    $mensaje,
    '----------------------------------------',
    '',
    'Enviado el ' . date('d/m/Y H:i:s'),
]);

$headers = [
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    'From: Estab Group Web <no-reply@estab.com.bo>',
    'Reply-To: Estab Group <estabgroup@gmail.com>',
    'X-Mailer: PHP/' . phpversion(),
];

$enviado = @mail(
    $destinatario,
    '=?UTF-8?B?' . base64_encode($asunto) . '?=',
    $cuerpo,
    implode("\r\n", $headers)
);

if (!$enviado) {
    jsonResponse([
        'success' => false,
        'error' => 'No se pudo enviar el correo. Intenta nuevamente o contáctanos por WhatsApp.',
    ], 500);
}

jsonResponse([
    'success' => true,
    'message' => 'Tu consulta fue enviada correctamente a Estab Group.',
]);
