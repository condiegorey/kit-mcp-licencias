-- Licencia de prueba de 3 días.
--
-- Aplicar UNA sola vez sobre una base D1 que YA existe, ANTES de desplegar el
-- Worker nuevo. Si se repite, SQLite responde "duplicate column name": no pasa
-- nada, pero el comando falla.
--
--   wrangler d1 execute ghlpro-licen --remote --file=migraciones/001-prueba.sql

ALTER TABLE licencias ADD COLUMN dias_vigencia INTEGER NOT NULL DEFAULT 0;
ALTER TABLE licencias ADD COLUMN trial_inicio INTEGER;
