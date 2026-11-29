-- Publicidad Canal 11 TVU - UAGRM (INF513 Proyecto 2) - PostgreSQL
-- Tablas del sistema + datos base (roles con sus permisos, servicios y cuentas de redes). Sin usuarios.
-- Después de cargarlo, crear el Director con: php artisan crear:director

BEGIN;


-- ===================== Acceso y seguridad =====================
CREATE TABLE roles (
    id            BIGSERIAL PRIMARY KEY,
    nombre        VARCHAR(30)  NOT NULL UNIQUE,
    descripcion   VARCHAR(150),
    solo_propios  BOOLEAN      NOT NULL DEFAULT FALSE,   -- TRUE = Cliente: solo ve lo suyo
    permisos      JSON         NOT NULL DEFAULT '[]',    -- matriz de acceso: ["cotizaciones.ver", "pagos.pagar", ...]
    created_at    TIMESTAMP(0),
    updated_at    TIMESTAMP(0)
);

CREATE TABLE usuarios (
    id          BIGSERIAL PRIMARY KEY,
    rol_id      BIGINT       NOT NULL REFERENCES roles(id),
    nombres     VARCHAR(80)  NOT NULL,
    apellidos   VARCHAR(80)  NOT NULL,
    ci_nit      VARCHAR(20),
    email       VARCHAR(120) NOT NULL UNIQUE,
    telefono    VARCHAR(20),
    password    VARCHAR(255) NOT NULL,
    estado      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMP(0),
    updated_at  TIMESTAMP(0)
);

-- Bitácora: inicios de sesión aceptados y fallidos, cierres y recursos usados
CREATE TABLE bitacora (
    id          BIGSERIAL PRIMARY KEY,
    usuario_id  BIGINT       REFERENCES usuarios(id) ON DELETE SET NULL,
    email       VARCHAR(120),
    evento      VARCHAR(20)  NOT NULL,                    -- login_ok, login_fallido, logout, acceso
    recurso     VARCHAR(150),
    metodo      VARCHAR(10),
    ip          VARCHAR(45),
    agente      VARCHAR(255),
    fecha       TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ===================== Catálogo =====================
CREATE TABLE servicios (
    id           BIGSERIAL PRIMARY KEY,
    nombre       VARCHAR(80)    NOT NULL,
    descripcion  TEXT,
    precio       NUMERIC(10,3)  NOT NULL,
    estado       BOOLEAN        NOT NULL DEFAULT TRUE,
    piezas       JSON,                                    -- publicaciones por unidad: [{"tipo":"reel","red":"TikTok"}]
    created_at   TIMESTAMP(0),
    updated_at   TIMESTAMP(0)
);

CREATE TABLE cuentas_red_social (
    id             BIGSERIAL PRIMARY KEY,
    red_social     VARCHAR(20)  NOT NULL,                 -- TV, Facebook, Instagram, TikTok, YouTube
    nombre_cuenta  VARCHAR(100) NOT NULL,
    url            VARCHAR(255) NOT NULL UNIQUE,
    seguidores     INTEGER      NOT NULL DEFAULT 0,
    estado         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMP(0),
    updated_at     TIMESTAMP(0)
);

-- ===================== Cotizaciones y contratos =====================
CREATE TABLE cotizaciones (
    id          BIGSERIAL PRIMARY KEY,
    cliente_id  BIGINT         NOT NULL REFERENCES usuarios(id),
    usuario_id  BIGINT         REFERENCES usuarios(id) ON DELETE SET NULL,   -- quién la registró
    fecha       DATE           NOT NULL,
    total       NUMERIC(10,3)  NOT NULL DEFAULT 0,
    tipo_pago   VARCHAR(10)    NOT NULL DEFAULT 'contado',                   -- contado (pago único) o cuotas
    nro_cuotas  SMALLINT       NOT NULL DEFAULT 1,
    estado      VARCHAR(15)    NOT NULL DEFAULT 'pendiente',                 -- pendiente, aprobada (contrato), pagada, rechazada
    created_at  TIMESTAMP(0),
    updated_at  TIMESTAMP(0)
);

CREATE TABLE detalle_cotizacion (
    id               BIGSERIAL PRIMARY KEY,
    cotizacion_id    BIGINT         NOT NULL REFERENCES cotizaciones(id) ON DELETE CASCADE,
    servicio_id      BIGINT         NOT NULL REFERENCES servicios(id),
    cantidad         INTEGER        NOT NULL,
    precio_unitario  NUMERIC(10,3)  NOT NULL,
    subtotal         NUMERIC(10,3)  NOT NULL
);

-- ===================== Pagos =====================
CREATE TABLE cuotas (
    id             BIGSERIAL PRIMARY KEY,
    cotizacion_id  BIGINT         NOT NULL REFERENCES cotizaciones(id) ON DELETE CASCADE,
    nro            SMALLINT       NOT NULL,
    monto          NUMERIC(10,3)  NOT NULL,
    vencimiento    DATE           NOT NULL,
    estado         VARCHAR(10)    NOT NULL DEFAULT 'pendiente',              -- pendiente, pagada, vencida
    UNIQUE (cotizacion_id, nro)
);

CREATE TABLE pagos (
    id               BIGSERIAL PRIMARY KEY,
    cuota_id         BIGINT         NOT NULL REFERENCES cuotas(id) ON DELETE CASCADE,
    usuario_id       BIGINT         NOT NULL REFERENCES usuarios(id),
    metodo           VARCHAR(15)    NOT NULL,                                -- tarjeta (Stripe) o efectivo
    monto            NUMERIC(10,3)  NOT NULL,
    pedido           VARCHAR(60)    NOT NULL UNIQUE,                         -- nuestro n° de pedido
    estado           VARCHAR(10)    NOT NULL DEFAULT 'pendiente',            -- pendiente, pagado, anulado
    nro_transaccion  VARCHAR(60),                                            -- id del cobro en Stripe (pi_...) o n° de comprobante
    verificado_por   BIGINT         REFERENCES usuarios(id) ON DELETE SET NULL,
    pagado_en        TIMESTAMP(0),
    created_at       TIMESTAMP(0),
    updated_at       TIMESTAMP(0)
);

-- ===================== Publicidad =====================
CREATE TABLE materiales (
    id             BIGSERIAL PRIMARY KEY,
    cotizacion_id  BIGINT        NOT NULL REFERENCES cotizaciones(id) ON DELETE CASCADE,
    titulo         VARCHAR(120)  NOT NULL,
    archivo        VARCHAR(500)  NOT NULL,                                   -- enlace o /storage/materiales/...
    tipo           VARCHAR(10)   NOT NULL,                                   -- imagen o video
    estado         VARCHAR(10)   NOT NULL DEFAULT 'pendiente',               -- pendiente, aprobado, rechazado
    observacion    TEXT,
    validado_por   BIGINT        REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at     TIMESTAMP(0),
    updated_at     TIMESTAMP(0)
);

CREATE TABLE pautas (
    id                     BIGSERIAL PRIMARY KEY,
    material_id            BIGINT        NOT NULL REFERENCES materiales(id) ON DELETE CASCADE,
    detalle_cotizacion_id  BIGINT        REFERENCES detalle_cotizacion(id) ON DELETE SET NULL,
    cuenta_red_social_id   BIGINT        NOT NULL REFERENCES cuentas_red_social(id),
    tipo                   VARCHAR(10)   NOT NULL,                           -- spot, mencion, en_vivo, post, historia, reel
    inicio                 TIMESTAMP(0)  NOT NULL,
    fin                    TIMESTAMP(0)  NOT NULL,
    url_publicacion        VARCHAR(500),
    estado                 VARCHAR(12)   NOT NULL DEFAULT 'programada',      -- programada, publicada, cancelada
    created_at             TIMESTAMP(0),
    updated_at             TIMESTAMP(0)
);

CREATE TABLE metricas (
    id             BIGSERIAL PRIMARY KEY,
    pauta_id       BIGINT        NOT NULL REFERENCES pautas(id) ON DELETE CASCADE,
    vistas         INTEGER       NOT NULL DEFAULT 0,
    reacciones     INTEGER       NOT NULL DEFAULT 0,
    comentarios    INTEGER       NOT NULL DEFAULT 0,
    compartidos    INTEGER       NOT NULL DEFAULT 0,
    fecha_captura  TIMESTAMP(0)  NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Scraping: páginas que usan el nombre del canal sin ser cuentas oficiales
CREATE TABLE paginas_detectadas (
    id             BIGSERIAL PRIMARY KEY,
    red_social     VARCHAR(20)   NOT NULL,
    nombre_pagina  VARCHAR(255)  NOT NULL,
    url            VARCHAR(500)  NOT NULL UNIQUE,
    palabra_clave  VARCHAR(80)   NOT NULL,
    seguidores     INTEGER       NOT NULL DEFAULT 0,
    estado         VARCHAR(12)   NOT NULL DEFAULT 'detectada',               -- detectada, denunciada, descartada
    revisado_por   BIGINT        REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at     TIMESTAMP(0),
    updated_at     TIMESTAMP(0)
);

-- ===================== Índices =====================
CREATE INDEX idx_usuarios_rol_id                  ON usuarios (rol_id);
CREATE INDEX idx_bitacora_evento_fecha            ON bitacora (evento, fecha);
CREATE INDEX idx_bitacora_usuario_id              ON bitacora (usuario_id);
CREATE INDEX idx_cotizaciones_cliente_id_estado   ON cotizaciones (cliente_id, estado);
CREATE INDEX idx_cotizaciones_estado_tipo_pago    ON cotizaciones (estado, tipo_pago);
CREATE INDEX idx_detalle_cotizacion_cotizacion_id ON detalle_cotizacion (cotizacion_id);
CREATE INDEX idx_detalle_cotizacion_servicio_id   ON detalle_cotizacion (servicio_id);
CREATE INDEX idx_cuotas_estado_vencimiento        ON cuotas (estado, vencimiento);
CREATE INDEX idx_pagos_cuota_id                   ON pagos (cuota_id);
CREATE INDEX idx_pagos_usuario_id                 ON pagos (usuario_id);
CREATE INDEX idx_pagos_estado_pagado_en           ON pagos (estado, pagado_en);
CREATE INDEX idx_materiales_cotizacion_id         ON materiales (cotizacion_id);
CREATE INDEX idx_pautas_material_id               ON pautas (material_id);
CREATE INDEX idx_pautas_detalle_cotizacion_id     ON pautas (detalle_cotizacion_id);
CREATE INDEX idx_pautas_cuenta_red_social_id      ON pautas (cuenta_red_social_id);
CREATE INDEX idx_pautas_estado_inicio             ON pautas (estado, inicio);
CREATE INDEX idx_metricas_pauta_id_fecha_captura  ON metricas (pauta_id, fecha_captura);

-- ===================== Datos base =====================
-- Roles con su matriz de acceso (lista de permisos "modulo.accion")
INSERT INTO roles (id, nombre, descripcion, solo_propios, created_at, updated_at, permisos) VALUES
  (1, 'Director', 'Dirige el canal: acceso total', false, '2026-11-06 23:45:11', '2026-11-06 23:45:11', '["usuarios.ver","usuarios.crear","usuarios.editar","usuarios.eliminar","roles.ver","roles.crear","roles.editar","roles.eliminar","bitacora.ver","servicios.crear","servicios.editar","servicios.eliminar","cuentas.ver","cuentas.crear","cuentas.editar","cuentas.eliminar","cotizaciones.ver","cotizaciones.crear","cotizaciones.editar","cotizaciones.eliminar","cotizaciones.aprobar","materiales.ver","materiales.crear","materiales.validar","pautas.ver","pautas.crear","pautas.editar","metricas.ver","metricas.crear","pagos.ver","pagos.pagar","pagos.confirmar","estadisticas.negocio","reportes.ver","paginas.ver","paginas.buscar","paginas.revisar"]'),
  (2, 'Encargado', 'Ventas: atiende anunciantes, programa pautas y cobra', false, '2026-11-06 23:45:11', '2026-11-06 23:45:11', '["usuarios.ver","usuarios.crear","servicios.crear","servicios.editar","servicios.eliminar","cuentas.ver","cuentas.crear","cuentas.editar","cuentas.eliminar","cotizaciones.ver","cotizaciones.crear","cotizaciones.editar","cotizaciones.eliminar","cotizaciones.aprobar","materiales.ver","materiales.crear","materiales.validar","pautas.ver","pautas.crear","pautas.editar","metricas.ver","metricas.crear","pagos.ver","pagos.pagar","pagos.confirmar","estadisticas.negocio","reportes.ver","paginas.ver","paginas.buscar","paginas.revisar"]'),
  (3, 'Cliente', 'Anunciante: contrata publicidad y paga en línea', true, '2026-11-06 23:45:11', '2026-11-06 23:45:11', '["cotizaciones.ver","cotizaciones.crear","cotizaciones.editar","cotizaciones.eliminar","materiales.ver","materiales.crear","pautas.ver","metricas.ver","pagos.ver","pagos.pagar"]');

-- Servicios que se ofrecen
INSERT INTO servicios (id, nombre, descripcion, precio, estado, created_at, updated_at, piezas) VALUES
  (1, 'Spot de TV 30 s', 'Spot en la tanda publicitaria de Canal 11, señal abierta', 0.020, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11', '[{"tipo":"spot","red":"TV"}]'),
  (2, 'Mención en vivo', 'El conductor presenta su marca durante un programa en vivo', 0.020, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11', '[{"tipo":"mencion","red":"TV"}]'),
  (3, 'Post en Facebook', 'Publicación con imagen en la página del canal (27 mil seguidores)', 0.020, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11', '[{"tipo":"post","red":"Facebook"}]'),
  (4, 'Reel / TikTok', 'Video corto vertical en Instagram, TikTok y Facebook', 0.020, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11', '[{"tipo":"reel","red":"Instagram"},{"tipo":"reel","red":"TikTok"},{"tipo":"reel","red":"Facebook"}]'),
  (5, 'Historia', 'Historia de 24 horas en Instagram y Facebook', 0.020, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11', '[{"tipo":"historia","red":"Instagram"},{"tipo":"historia","red":"Facebook"}]'),
  (6, 'Transmisión patrocinada', 'Su marca en pantalla durante una transmisión en vivo de hasta 1 hora', 0.020, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11', '[{"tipo":"en_vivo","red":"TV"}]'),
  (7, 'Paquete TV + Redes', 'Spot de TV + Reel + Post en todas las redes del canal', 0.020, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11', '[{"tipo":"spot","red":"TV"},{"tipo":"reel","red":"Instagram"},{"tipo":"reel","red":"TikTok"},{"tipo":"reel","red":"Facebook"},{"tipo":"post","red":"Facebook"},{"tipo":"post","red":"Instagram"}]'),
  (8, 'Short en YouTube', 'Video corto en YouTube', 100.000, true, '2026-11-25 19:49:39', '2026-11-25 19:49:39', '[{"tipo":"reel","red":"YouTube"}]');

-- Cuentas oficiales del canal
INSERT INTO cuentas_red_social (id, red_social, nombre_cuenta, url, seguidores, estado, created_at, updated_at) VALUES
  (1, 'TV', 'Canal 11 TVU (señal abierta)', 'https://tvu.uagrm.edu.bo', 0, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11'),
  (2, 'Facebook', 'Canal 11 TVU - UAGRM', 'https://www.facebook.com/canal11tvuuagrm', 27000, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11'),
  (3, 'Instagram', 'canal11tvuuagrm', 'https://www.instagram.com/canal11tvuuagrm', 0, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11'),
  (4, 'TikTok', 'canal11tvuuagrm', 'https://www.tiktok.com/@canal11tvuuagrm', 0, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11'),
  (5, 'YouTube', 'Canal 11 TVU', 'https://youtube.com/@canal11tvuuagrm', 0, true, '2026-11-06 23:45:11', '2026-11-06 23:45:11');

-- Los contadores siguen después de los ids cargados
SELECT setval('roles_id_seq', (SELECT max(id) FROM roles));
SELECT setval('servicios_id_seq', (SELECT max(id) FROM servicios));
SELECT setval('cuentas_red_social_id_seq', (SELECT max(id) FROM cuentas_red_social));

COMMIT;
