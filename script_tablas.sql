-- Publicidad Canal 11 TVU - UAGRM (INF513 Proyecto 2) - PostgreSQL
-- Tablas del sistema (sin las tablas internas de Laravel y sin datos)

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
