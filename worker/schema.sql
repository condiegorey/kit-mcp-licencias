-- Esquema D1 del servidor de licencias (GHL Pro MCP).
-- Aplicar con:
--   wrangler d1 execute ghlpro-licen --remote --file=schema.sql
-- Es idempotente: se puede volver a ejecutar sin perder datos.

-- Licencias de pago unico y PERMANENTE (sin caducidad, sin cuota, sin renovaciones).
CREATE TABLE IF NOT EXISTS licencias (
  id            TEXT PRIMARY KEY,
  clave_hash    TEXT UNIQUE NOT NULL,      -- sha256 hex de la clave normalizada (NUNCA la clave en claro)
  clave_cifrada TEXT NOT NULL,             -- AES-GCM de la clave, solo para la idempotencia de /v1/compras
  max_puntos    INTEGER NOT NULL DEFAULT 3,
  -- 0 = permanente; > 0 = días de la licencia de prueba.
  dias_vigencia INTEGER NOT NULL DEFAULT 0,
  -- epoch del primer uso de una licencia de prueba (NULL hasta que se activa).
  trial_inicio  INTEGER,
  activa        INTEGER NOT NULL DEFAULT 1,
  compra_id     TEXT UNIQUE,               -- id de la compra en la tienda (NULL si se emitio a mano)
  email         TEXT,
  nombre        TEXT,
  origen        TEXT,                      -- "compra" | "admin"
  notas         TEXT,
  creada        INTEGER NOT NULL           -- epoch en segundos
);

-- Puntos de IA: 1 fila = 1 instalacion de IA (huella = maquina + cliente + plataforma).
-- Al liberar, la fila NO se borra: se marca liberado = 1 y deja de contar.
CREATE TABLE IF NOT EXISTS puntos (
  id          TEXT PRIMARY KEY,
  licencia_id TEXT NOT NULL,
  huella      TEXT NOT NULL,               -- sha256 hex que calcula el paquete Python; se trata como opaca
  cliente     TEXT,                        -- "claude" | "codex" | "dsh" ...
  so          TEXT,
  creada      INTEGER NOT NULL,
  visto       INTEGER NOT NULL,
  liberado    INTEGER NOT NULL DEFAULT 0,
  liberado_ts INTEGER
);

-- Un punto vivo por (licencia, huella). Cierra la carrera de dos activaciones simultaneas
-- de la MISMA huella: la segunda choca aqui y se responde de forma idempotente.
CREATE UNIQUE INDEX IF NOT EXISTS puntos_activos ON puntos(licencia_id, huella) WHERE liberado = 0;

-- Auditoria. Nunca se guardan claves ni cuerpos de peticion; la IP solo como hash.
CREATE TABLE IF NOT EXISTS eventos (
  id          TEXT PRIMARY KEY,
  licencia_id TEXT,
  punto_id    TEXT,
  tipo        TEXT NOT NULL,               -- activar | liberar | compra | emitir | revocar | admin_liberar
  ip_hash     TEXT,                        -- sha256(ip + COMPRAS_HMAC_SECRET)
  ts          INTEGER NOT NULL,
  detalle     TEXT
);

CREATE INDEX IF NOT EXISTS idx_licencias_clave_hash ON licencias(clave_hash);
CREATE INDEX IF NOT EXISTS idx_licencias_compra ON licencias(compra_id);
CREATE INDEX IF NOT EXISTS idx_puntos_licencia ON puntos(licencia_id);
CREATE INDEX IF NOT EXISTS idx_puntos_huella ON puntos(huella);
CREATE INDEX IF NOT EXISTS idx_eventos_licencia ON eventos(licencia_id);
CREATE INDEX IF NOT EXISTS idx_eventos_ts ON eventos(ts);
