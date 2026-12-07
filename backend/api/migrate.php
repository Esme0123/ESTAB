<?php
/**
 * GET/POST /backend/api/migrate.php
 * Auto-migración: crea las tablas (IF NOT EXISTS) y siembra datos iniciales
 * si las tablas están vacías. Ideal para ejecutar al arrancar el servidor
 * (p. ej. en Render) o de forma manual tras desplegar.
 */

require __DIR__ . '/../config/database.php';

$db = db();

// ---------- Creación de tablas (IF NOT EXISTS) ----------
$tables = [
    'roles' => 'CREATE TABLE IF NOT EXISTS roles (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nombre VARCHAR(50) NOT NULL UNIQUE
    ) ENGINE=InnoDB',

    'usuarios' => 'CREATE TABLE IF NOT EXISTS usuarios (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nombre VARCHAR(120) NOT NULL,
        email VARCHAR(150) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        rol_id INT NOT NULL,
        rol VARCHAR(30) NOT NULL DEFAULT \'ventas\',
        estado TINYINT(1) NOT NULL DEFAULT 1,
        debe_cambiar_password TINYINT(1) NOT NULL DEFAULT 0,
        permisos JSON NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_usuarios_rol FOREIGN KEY (rol_id) REFERENCES roles(id)
    ) ENGINE=InnoDB',

    'categorias' => 'CREATE TABLE IF NOT EXISTS categorias (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nombre VARCHAR(120) NOT NULL UNIQUE,
        descripcion VARCHAR(200) NULL,
        icono VARCHAR(60) NULL
    ) ENGINE=InnoDB',

    'productos' => 'CREATE TABLE IF NOT EXISTS productos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nombre VARCHAR(180) NOT NULL,
        descripcion TEXT,
        precio_referencial DECIMAL(10,2) NOT NULL DEFAULT 0.00,
        marca VARCHAR(100) NULL,
        procedencia VARCHAR(100) NULL,
        unidad VARCHAR(50) NULL DEFAULT \'PIEZA\',
        categoria_id INT NOT NULL,
        estado TINYINT NOT NULL DEFAULT 1,
        CONSTRAINT fk_productos_categoria FOREIGN KEY (categoria_id) REFERENCES categorias(id)
    ) ENGINE=InnoDB',

    'producto_imagenes' => 'CREATE TABLE IF NOT EXISTS producto_imagenes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        producto_id INT NOT NULL,
        url_imagen VARCHAR(500) NOT NULL,
        CONSTRAINT fk_imagenes_producto FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
    ) ENGINE=InnoDB',

    'producto_especificaciones' => 'CREATE TABLE IF NOT EXISTS producto_especificaciones (
        id INT AUTO_INCREMENT PRIMARY KEY,
        producto_id INT NOT NULL,
        especificacion VARCHAR(500) NOT NULL,
        CONSTRAINT fk_specs_producto FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
    ) ENGINE=InnoDB',

    'configuracion_sistema' => 'CREATE TABLE IF NOT EXISTS configuracion_sistema (
        clave VARCHAR(100) NOT NULL PRIMARY KEY,
        valor TEXT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB',
];

foreach ($tables as $sql) {
    $db->exec($sql);
}

// ---------- Columnas nuevas en bases de datos existentes (idempotente) ----------
$columnaNueva = static function (string $tabla, string $columna, string $alterSql) use ($db): void {
    $stmt = $db->prepare(
        'SELECT COUNT(*) FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?'
    );
    $stmt->execute([$tabla, $columna]);
    if ((int) $stmt->fetchColumn() === 0) {
        $db->exec($alterSql);
    }
};

$columnaNueva(
    'productos',
    'marca',
    'ALTER TABLE productos ADD COLUMN marca VARCHAR(100) NULL AFTER precio_referencial'
);
$columnaNueva(
    'productos',
    'procedencia',
    'ALTER TABLE productos ADD COLUMN procedencia VARCHAR(100) NULL AFTER marca'
);
$columnaNueva(
    'productos',
    'unidad',
    "ALTER TABLE productos ADD COLUMN unidad VARCHAR(50) NULL DEFAULT 'PIEZA' AFTER procedencia"
);
$columnaNueva(
    'usuarios',
    'rol',
    "ALTER TABLE usuarios ADD COLUMN rol VARCHAR(30) NOT NULL DEFAULT 'ventas' AFTER rol_id"
);
$columnaNueva(
    'usuarios',
    'estado',
    'ALTER TABLE usuarios ADD COLUMN estado TINYINT(1) NOT NULL DEFAULT 1 AFTER rol'
);
$columnaNueva(
    'usuarios',
    'debe_cambiar_password',
    'ALTER TABLE usuarios ADD COLUMN debe_cambiar_password TINYINT(1) NOT NULL DEFAULT 0 AFTER estado'
);
$columnaNueva(
    'usuarios',
    'permisos',
    'ALTER TABLE usuarios ADD COLUMN permisos JSON NULL AFTER debe_cambiar_password'
);
$columnaNueva(
    'usuarios',
    'created_at',
    'ALTER TABLE usuarios ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER permisos'
);
$columnaNueva(
    'categorias',
    'descripcion',
    'ALTER TABLE categorias ADD COLUMN descripcion VARCHAR(200) NULL AFTER nombre'
);
$columnaNueva(
    'categorias',
    'icono',
    'ALTER TABLE categorias ADD COLUMN icono VARCHAR(60) NULL AFTER descripcion'
);
$columnaNueva(
    'categorias',
    'imagen',
    'ALTER TABLE categorias ADD COLUMN imagen VARCHAR(500) NULL AFTER icono'
);

// ---------- Unidad: migra el valor desde la descripción ("Unidad: CAJA") ----------
$unidadUpdate = $db->prepare('UPDATE productos SET unidad = ? WHERE id = ?');
foreach ($db->query('SELECT id, descripcion, unidad FROM productos') as $prod) {
    $unidadActual = strtoupper(trim((string) ($prod['unidad'] ?? '')));
    $descripcion = (string) ($prod['descripcion'] ?? '');
    $extraida = null;

    if (preg_match('/Unidad\s*:\s*([^\r\n;,.<]+)/iu', $descripcion, $m)) {
        $extraida = strtoupper(trim($m[1]));
        $extraida = mb_substr($extraida, 0, 50);
    }

    if ($extraida !== null && $extraida !== '' && ($unidadActual === '' || $unidadActual === 'PIEZA')) {
        $unidadUpdate->execute([$extraida, $prod['id']]);
    } elseif ($unidadActual === '') {
        $unidadUpdate->execute(['PIEZA', $prod['id']]);
    }
}

// Sincroniza la tabla producto_imagenes con el esquema esperado por la API.
$columnaNueva(
    'producto_imagenes',
    'producto_id',
    'ALTER TABLE producto_imagenes ADD COLUMN producto_id INT NOT NULL DEFAULT 0'
);
$columnaNueva(
    'producto_imagenes',
    'url_imagen',
    "ALTER TABLE producto_imagenes ADD COLUMN url_imagen VARCHAR(500) NOT NULL DEFAULT ''"
);
$columnaNueva(
    'producto_especificaciones',
    'producto_id',
    'ALTER TABLE producto_especificaciones ADD COLUMN producto_id INT NOT NULL DEFAULT 0'
);
$columnaNueva(
    'producto_especificaciones',
    'especificacion',
    "ALTER TABLE producto_especificaciones ADD COLUMN especificacion VARCHAR(500) NOT NULL DEFAULT ''"
);

// Índice para las consultas por producto_id (lectura y reemplazo de imágenes).
$indiceExiste = static function (string $tabla, string $indice) use ($db): bool {
    $stmt = $db->prepare(
        'SELECT COUNT(*) FROM information_schema.STATISTICS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?'
    );
    $stmt->execute([$tabla, $indice]);
    return (int) $stmt->fetchColumn() > 0;
};

if (!$indiceExiste('producto_imagenes', 'idx_imagenes_producto')) {
    $db->exec('CREATE INDEX idx_imagenes_producto ON producto_imagenes (producto_id)');
}
if (!$indiceExiste('producto_especificaciones', 'idx_specs_producto')) {
    $db->exec('CREATE INDEX idx_specs_producto ON producto_especificaciones (producto_id)');
}

// ---------- Siembra de datos iniciales (solo si están vacías) ----------

$rolesCount = (int) $db->query('SELECT COUNT(*) FROM roles')->fetchColumn();
if ($rolesCount === 0) {
    $stmt = $db->prepare('INSERT INTO roles (nombre) VALUES (?)');
    $stmt->execute(['Admin']);
    $stmt->execute(['Ventas']);
}

$categoriasCount = (int) $db->query('SELECT COUNT(*) FROM categorias')->fetchColumn();

// ---------- Categorías oficiales (registro oficial de la empresa) ----------
$CATEGORIAS_OFICIALES = [
    1 => ['nombre' => 'Equipamiento y Prendas Médicas', 'descripcion' => 'Equipamiento médico, insumos, prendas y ropa hospitalaria', 'icono' => 'Stethoscope', 'imagen' => 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=800&q=80'],
    2 => ['nombre' => 'Mobiliario de Oficina y Clínica', 'descripcion' => 'Mobiliario ergonómico de oficina, clínico y de laboratorio', 'icono' => 'Building2', 'imagen' => 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=800&q=80'],
    3 => ['nombre' => 'Equipos de Computación y Audiovisual', 'descripcion' => 'Computadoras, laptops, material educativo y equipos audiovisuales', 'icono' => 'Laptop', 'imagen' => 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80'],
    4 => ['nombre' => 'Material de Escritorio y Papelería', 'descripcion' => 'Material de escritorio, suministros de oficina y papelería general', 'icono' => 'FileText', 'imagen' => 'https://images.unsplash.com/photo-1585776245991-cf89dd7fc73a?auto=format&fit=crop&w=800&q=80'],
    5 => ['nombre' => 'Material de Limpieza y Corporativo', 'descripcion' => 'Insumos de higiene, desinfectantes y productos corporativos', 'icono' => 'Sparkles', 'imagen' => 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=800&q=80'],
    6 => ['nombre' => 'Maquinaria Industrial y Ferretería', 'descripcion' => 'Maquinaria pesada, industrial y herramientas de ferretería', 'icono' => 'Wrench', 'imagen' => 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80'],
    7 => ['nombre' => 'Electrodomésticos y Material Eléctrico', 'descripcion' => 'Línea blanca, electrodomésticos e instalaciones eléctricas', 'icono' => 'Zap', 'imagen' => 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=800&q=80'],
    8 => ['nombre' => 'Confección y Textiles en General', 'descripcion' => 'Confección de textiles, uniformes y ropa en general', 'icono' => 'Scissors', 'imagen' => 'https://images.unsplash.com/photo-1604719312566-8912e9227c6a?auto=format&fit=crop&w=800&q=80'],
];

// Categorías históricas reemplazadas por el listado oficial => id destino.
$CATEGORIAS_ANTIGUAS = [
    'Equipamiento Médico' => 1,
    'Insumos Médicos' => 1,
    'Mobiliario de Laboratorio y Clínica' => 2,
    'Material Corporativo y Limpieza' => 5,
];

$nombresOficiales = array_column($CATEGORIAS_OFICIALES, 'nombre');

/** Mueve una categoría a otro id liberando la FK de los productos. */
$moverCategoria = static function (int $desde, int $hasta) use ($db): void {
    if ($desde === $hasta) {
        return;
    }
    $tmp = (int) $db->query('SELECT COALESCE(MAX(id), 0) + 1 FROM categorias')->fetchColumn();
    $db->prepare('INSERT INTO categorias (id, nombre) VALUES (?, ?)')->execute([$tmp, '__tmp_' . $tmp]);
    $db->prepare('UPDATE productos SET categoria_id = ? WHERE categoria_id = ?')->execute([$tmp, $desde]);
    $db->prepare('UPDATE categorias SET id = ? WHERE id = ?')->execute([$hasta, $desde]);
    $db->prepare('UPDATE productos SET categoria_id = ? WHERE categoria_id = ?')->execute([$hasta, $tmp]);
    $db->prepare('DELETE FROM categorias WHERE id = ?')->execute([$tmp]);
};

$nombreExiste = static function (string $nombre) use ($db): ?int {
    $stmt = $db->prepare('SELECT id FROM categorias WHERE nombre = ?');
    $stmt->execute([$nombre]);
    $row = $stmt->fetch();
    return $row ? (int) $row['id'] : null;
};

$idLibre = static function (int $id) use ($db): bool {
    $stmt = $db->prepare('SELECT id FROM categorias WHERE id = ?');
    $stmt->execute([$id]);
    return !$stmt->fetch();
};

if ($categoriasCount > 0) {
    // A) Dar de alta primero las categorías NUEVAS (ids 5 a 8): la
    //    reasignación de productos de más abajo apunta a esos ids.
    foreach ($CATEGORIAS_OFICIALES as $id => $cat) {
        if ($id <= 4 || $nombreExiste($cat['nombre']) !== null || !$idLibre($id)) {
            continue;
        }
        $db->prepare('INSERT INTO categorias (id, nombre, descripcion, icono) VALUES (?, ?, ?, ?)')
            ->execute([$id, $cat['nombre'], $cat['descripcion'], $cat['icono']]);
    }

    // B) Reasignar los productos de las categorías antiguas (por nombre).
    foreach ($CATEGORIAS_ANTIGUAS as $vieja => $nueva) {
        if (!isset($CATEGORIAS_OFICIALES[$nueva])) {
            continue;
        }
        $db->prepare(
            'UPDATE productos p
               JOIN categorias c ON c.id = p.categoria_id
                SET p.categoria_id = ?
              WHERE c.nombre = ? AND p.categoria_id <> ?'
        )->execute([$nueva, $vieja, $nueva]);
    }
}

// C) Asegurar las 8 categorías oficiales con sus ids fijos.
//    Fase 1: mover a su id oficial las categorías que ya existen con ese
//    nombre (se hace antes de absorber para no pisar nombres oficiales).
foreach ($CATEGORIAS_OFICIALES as $id => $cat) {
    $existenteId = $nombreExiste($cat['nombre']);
    if ($existenteId !== null && $existenteId !== $id && $idLibre($id)) {
        $moverCategoria($existenteId, $id);
    }
}

//    Fase 2: crear las que falten en el id oficial libre.
foreach ($CATEGORIAS_OFICIALES as $id => $cat) {
        if ($nombreExiste($cat['nombre']) === null && $idLibre($id)) {
        $db->prepare('INSERT INTO categorias (id, nombre, descripcion, icono, imagen) VALUES (?, ?, ?, ?, ?)')
            ->execute([$id, $cat['nombre'], $cat['descripcion'], $cat['icono'], $cat['imagen'] ?? null]);
    }
}

//    Fase 3: descripción / ícono + absorción de los ids oficiales ocupados.
foreach ($CATEGORIAS_OFICIALES as $id => $cat) {
    $existenteId = $nombreExiste($cat['nombre']);

    if ($existenteId === null) {
        // El id oficial lo ocupa una categoría que NO es oficial: absorbe el
        // id (no se pierden los productos que ya apuntan a él).
        $stmt = $db->prepare('SELECT nombre FROM categorias WHERE id = ?');
        $stmt->execute([$id]);
        $ocupante = $stmt->fetch();
        if ($ocupante && in_array($ocupante['nombre'], $nombresOficiales, true)) {
            continue; // nunca pisar otro nombre oficial
        }
        $db->prepare('UPDATE categorias SET nombre = ?, descripcion = ?, icono = ?, imagen = ? WHERE id = ?')
            ->execute([$cat['nombre'], $cat['descripcion'], $cat['icono'], $cat['imagen'] ?? null, $id]);
        continue;
    }

        $db->prepare('UPDATE categorias SET descripcion = ?, icono = ?, imagen = ? WHERE id = ?')
            ->execute([$cat['descripcion'], $cat['icono'], $cat['imagen'] ?? null, $id]);
    }

// D) Limpieza: retira las categorías que ya no son oficiales y sin productos.
$placeholders = implode(',', array_fill(0, count($nombresOficiales), '?'));
$db->prepare(
    "DELETE FROM categorias
      WHERE nombre NOT IN ({$placeholders})
        AND id NOT IN (SELECT categoria_id FROM (SELECT categoria_id FROM productos) t)"
)->execute($nombresOficiales);

$maxCat = (int) $db->query('SELECT COALESCE(MAX(id), 8) FROM categorias')->fetchColumn();
$db->exec('ALTER TABLE categorias AUTO_INCREMENT = ' . ($maxCat + 1));

// ---------- Usuarios iniciales (upsert: inserta o actualiza ambos) ----------
// Garantiza que Admin, Ventas y OSI existan siempre con hashing BCRYPT consistente.
$ensureRole = static function (string $nombre) use ($db): int {
    $stmt = $db->prepare('SELECT id FROM roles WHERE LOWER(nombre) = LOWER(?) LIMIT 1');
    $stmt->execute([$nombre]);
    $id = $stmt->fetchColumn();
    if ($id !== false) {
        return (int) $id;
    }
    $db->prepare('INSERT INTO roles (nombre) VALUES (?)')->execute([$nombre]);
    return (int) $db->lastInsertId();
};

$roleIds = [];
foreach (['Admin', 'Ventas', 'OSI'] as $nombreRol) {
    $roleIds[$nombreRol] = $ensureRole($nombreRol);
}

// Sincroniza la columna textual 'rol' con la tabla roles (admin, ventas, osi).
$db->exec(
    'UPDATE usuarios u
       JOIN roles r ON r.id = u.rol_id
        SET u.rol = LOWER(r.nombre)'
);

$seedUsers = [
    ['nombre' => 'Administrador', 'email' => 'admin@estabgroup.com', 'rol' => 'Admin'],
    ['nombre' => 'Ventas', 'email' => 'ventas@estabgroup.com', 'rol' => 'Ventas'],
];

$upsert = $db->prepare(
    'INSERT INTO usuarios (nombre, email, password, rol_id, rol, estado)
     VALUES (?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE
       nombre = VALUES(nombre),
       password = VALUES(password),
       rol_id = VALUES(rol_id),
       rol = VALUES(rol)'
);

foreach ($seedUsers as $u) {
    $upsert->execute([
        $u['nombre'],
        $u['email'],
        password_hash('password', PASSWORD_BCRYPT),
        $roleIds[$u['rol']],
        strtolower($u['rol']),
    ]);
}

// Usuario OSI por defecto (sólo si todavía no existe ninguno con rol 'osi').
$osiCount = (int) $db->query("SELECT COUNT(*) FROM usuarios WHERE rol = 'osi'")->fetchColumn();
if ($osiCount === 0) {
    $db->prepare(
        'INSERT INTO usuarios
            (nombre, email, password, rol_id, rol, estado, debe_cambiar_password, permisos)
         VALUES (?, ?, ?, ?, ?, 1, 0, ?)
         ON DUPLICATE KEY UPDATE
            rol_id = VALUES(rol_id),
            rol = VALUES(rol),
            estado = 1,
            debe_cambiar_password = 0'
    )->execute([
        'Oficial de Seguridad de la Información',
        'osi@estab.com.bo',
        password_hash('OsiEstab2026*', PASSWORD_BCRYPT),
        $roleIds['OSI'],
        'osi',
        json_encode(['catalogo', 'cotizador', 'precios', 'usuarios'], JSON_UNESCAPED_UNICODE),
    ]);
}

// ---------- Configuración del sistema (términos de cotización) ----------
$configCount = (int) $db
    ->query("SELECT COUNT(*) FROM configuracion_sistema WHERE clave = 'terminos_cotizacion'")
    ->fetchColumn();
if ($configCount === 0) {
    $terminosDefault = implode("\n", [
        '• La presente cotización es una oferta no vinculante y está sujeta a confirmación de stock y disponibilidad.',
        '• La validez de los precios es de 15 días calendario a partir de la fecha de emisión.',
        '• Plazo de entrega estimado de 5 a 10 días hábiles, previa confirmación del pedido.',
        '• Forma de pago: 50% de anticipo y saldo contra entrega (depósito o transferencia bancaria).',
        '• No incluye instalación ni transporte, salvo acuerdo previo con el asesor comercial.',
    ]);
    $db->prepare(
        'INSERT INTO configuracion_sistema (clave, valor) VALUES (?, ?)'
    )->execute(['terminos_cotizacion', $terminosDefault]);
}

jsonResponse([
    'success' => true,
    'message' => 'Estructura de base de datos sincronizada correctamente',
]);