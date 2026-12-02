# Servidor de licencias · tu MCP

Worker de Cloudflare (TypeScript) + D1 que emite y administra las **licencias de pago
único y permanente** del producto tu MCP.

El paquete Python **no llama a este servidor para funcionar**: pide un token una vez, lo
firma este Worker con Ed25519 y el paquete lo verifica **sin conexión** a partir de ese
momento. El servidor solo gobierna las **activaciones**: cuántas instalaciones de IA puede
usar una licencia y en qué ordenadores.

---

## El modelo de negocio (decidido, no se cambia)

- **Pago único y permanente.** Sin cuota, sin renovaciones, sin validación periódica. El
  token lleva `x: 0`, que significa PERMANENTE.
- **Licencia de prueba de 3 días.** Se emite con `--dias 3` (o `--prueba`). Los 3 días
  cuentan desde el **primer uso** (`trial_inicio`), no desde que se emite la clave. El
  token lleva `x = trial_inicio + 3*86400`; al caducar, el producto bloquea. Reactivar la
  misma clave **no** reinicia los días.
- **3 puntos también en la prueba.** El límite es independiente de la duración: se puede
  emitir con `--max`.
- **3 PUNTOS de IA por licencia.** 1 punto = **1 instalación de IA** (una app de IA en un
  ordenador), **no** un ordenador.
  - Claude Code en el PC A = 1 punto.
  - Codex en el PC B = 1 punto.
  - DSH en el PC C = 1 punto.
  - Las mismas tres IA en el MISMO PC = **3 puntos** también.
- La huella la calcula el paquete Python:
  `sha256("kit:v2:" + huella_maquina + ":" + cliente + ":" + plataforma)`.
  Este Worker la trata como **opaca y única**: no la interpreta ni la reconstruye.
- Al **liberar** un punto, el asiento queda libre **al instante** para otra IA.

---

## Qué hay en esta carpeta

```
worker/
  wrangler.toml            configuración del Worker y binding D1
  schema.sql               esquema D1 (tablas licencias, puntos, eventos)
  migraciones/             ALTER TABLE para bases que ya existen (001-prueba.sql)
  package.json             dependencia única: @noble/ed25519 (+ TypeScript para compilar)
  tsconfig.json            `tsc --noEmit`
  src/
    index.ts               rutas HTTP y toda la lógica
    firma.ts               token Ed25519 (v1.payload.firma) y payload exacto
    vigencia.ts            permanente vs prueba, vencimiento y días restantes
    cifrado.ts             AES-256-GCM de la clave (idempotencia de /v1/compras)
    utiles.ts              hashes, base64url, claves, HMAC, respuestas JSON
    tipos.ts               tipos del entorno D1 (sin @cloudflare/workers-types)
  scripts/
    clave.mjs              genera el par Ed25519 (no escribe a disco)
    admin.mjs              CLI de administración (fetch)
    selftest.mjs           prueba del contrato del token, sin red
    selftest-trial.mjs     flujo de activación de una prueba con D1 en memoria
  README.md                esto
```

---

## Antes de empezar

- Node.js **20 o superior** para wrangler y los scripts `clave.mjs` y `admin.mjs`. La prueba `selftest.mjs` importa TypeScript directamente y necesita Node **23.6 o superior** (o Node 22.6 con `--experimental-strip-types`).
- Una cuenta de **Cloudflare** (el plan gratuito de Workers y D1 sobra).
- `wrangler` instalado como comando global.
- La clave pública que genere el paso 4 se pega en el paquete Python, en
  `paquete/src/plantilla/licencia.py`.

---

## Despliegue paso a paso

Todos los comandos se ejecutan **dentro de `worker/`**.

### 1. Instala wrangler y entra en Cloudflare

```bash
npm install -g wrangler
wrangler --version
wrangler login
```

`wrangler login` abre el navegador para autorizar. Si ya tienes la sesión, no hace
falta repetirlo.

### 2. Crea la base de datos D1

```bash
wrangler d1 create licencias
```

La respuesta trae un `database_id` (un UUID). **Cópialo** y pégalo en
`wrangler.toml`, sustituyendo el de relleno:

```toml
[[d1_databases]]
binding = "DB"
database_name = "licencias"
database_id = "PEGA-AQUI-EL-UUID-QUE-HA-DEVUELTO"
```

**Mientras siga el de relleno (`0000…`), `wrangler deploy` falla**: es a
propósito, para que no se despliegue contra una base que no existe.

### 3. Aplica el esquema

```bash
wrangler d1 execute licencias --remote --file=schema.sql
```

`--remote` es la base de producción. **Sin `--remote` se aplica a la base
local de `wrangler dev`**, que no es la que usa el Worker desplegado.

El esquema es idempotente (`CREATE TABLE IF NOT EXISTS`): se puede repetir sin
perder datos.

**Si la base YA existe** (la de producción), `schema.sql` no añade columnas a una tabla
creada: aplica **una vez** la migración de la prueba, **antes** de desplegar el Worker:

```bash
wrangler d1 execute licencias --remote --file=migraciones/001-prueba.sql
```

Si se repite, SQLite responde «duplicate column name» y no cambia nada.

### 4. Genera el par de firma Ed25519

```bash
node scripts/clave.mjs
```

Imprime:

- `SIGNING_KEY_HEX=…` — la **semilla privada** (32 bytes en hex). Es un secreto.
- `PUBLIC_KEY_B64=…` — la **clave pública** (32 bytes en base64). Va en Python.
- `PUBLIC_KEY_B64URL=…` — la misma, en base64url, por si se necesita.
- `PUBLIC_KEY_HEX=…` — la misma en hexadecimal; es la que usa `paquete/` en este repositorio.

El script **no escribe nada a disco** y comprueba que el par firma y verifica antes de
imprimirlo. Guarda la semilla en un gestor de contraseñas. Si se pierde, no se pueden
volver a emitir tokens que valgan con esa clave pública.

### 5. Carga los cuatro secretos

```bash
wrangler secret put SIGNING_KEY_HEX
wrangler secret put ADMIN_TOKEN
wrangler secret put COMPRAS_HMAC_SECRET
wrangler secret put CLAVE_CIFRADO_KEY
```

Cada comando pide el valor por teclado: no pasa por el historial del shell.

| Secreto | Qué es | Cómo generarlo |
|---|---|---|
| `SIGNING_KEY_HEX` | Semilla Ed25519, **32 bytes en hex** (64 caracteres) | `node scripts/clave.mjs` |
| `ADMIN_TOKEN` | Token de administración (cadena larga aleatoria) | `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` |
| `COMPRAS_HMAC_SECRET` | Secreto compartido con la tienda para firmar `/v1/compras` | igual que el anterior |
| `CLAVE_CIFRADO_KEY` | Clave AES-GCM, **32 bytes en hex** (64 caracteres) | `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` |

**Ninguno de estos valores se escribe en `wrangler.toml`** (lo que se escribe ahí
acaba en el repositorio y deja de ser secreto). En `wrangler.toml` solo queda
`MAX_PUNTOS_DEFECTO`, que no es un secreto.

### 6. Despliega

```bash
wrangler deploy
```

Anota la URL que imprime, del estilo
`https://licencias.TU-SUBDOMINIO.workers.dev`.

Si cambias de cuenta o de proyecto, actualiza `compatibility_date` en
`wrangler.toml` a una fecha reciente y vuelve a desplegar.

### 7. Comprueba que está vivo

```bash
curl https://licencias.TU-SUBDOMINIO.workers.dev/v1/salud
```

Respuesta esperada:

```json
{"ok":true,"version":"2"}
```

### 8. Emite la primera licencia

PowerShell:

```powershell
$env:LICEN_URL="https://licencias.TU-SUBDOMINIO.workers.dev"
$env:ADMIN_TOKEN="el-valor-que-cargaste-en-el-paso-5"
node scripts/admin.mjs emitir --email cliente@ejemplo.com --nombre "Cliente" --notas "primera licencia"
```

En bash/zsh:

```bash
export LICEN_URL="https://licencias.TU-SUBDOMINIO.workers.dev"
export ADMIN_TOKEN="el-valor-que-cargaste-en-el-paso-5"
node scripts/admin.mjs emitir --email cliente@ejemplo.com --nombre "Cliente" --notas "primera licencia"
```

La respuesta trae la clave en claro:

```json
{"ok":true,"clave":"LIC-XXXX-XXXX-XXXX-XXXX"}
```

**Guárdala y entrégasela al cliente en ese momento.** `/v1/admin/licencias` no
devuelve claves (solo metadatos), así que si se pierde solo queda revocar y emitir otra.
Si la compra entra por `/v1/compras`, la clave se puede recuperar mientras no se
cambie `CLAVE_CIFRADO_KEY` (ver la limitación correspondiente).

La URL y el token van **por variables de entorno, nunca por argumento**: un argumento
acaba en el historial y el token deja de ser secreto.

### 9. Pega la clave pública en el paquete Python

En `paquete/src/plantilla/licencia.py`, sustituye la constante vacía por la
clave que imprimió el paso 4:

```python
CLAVE_PUBLICA_HEX = "…el valor de PUBLIC_KEY_HEX…"
```

Esa constante (32 bytes) es lo único que el paquete necesita para verificar tokens sin
conexión. **No es un secreto**: puede ir en el repositorio y en el wheel.

---

## Contrato HTTP

Todas las respuestas son JSON. No hay CORS (los clientes son procesos locales, no
navegadores). Los errores tienen la forma `{"ok":false,"error":"…"}`.

| Método | Ruta | Autenticación |
|---|---|---|
| POST | `/v1/activar` | clave de licencia en el cuerpo |
| POST | `/v1/liberar` | clave de licencia en el cuerpo |
| POST | `/v1/estado` | clave de licencia en el cuerpo |
| GET | `/v1/salud` | ninguna |
| POST | `/v1/compras` | HMAC del cuerpo con `COMPRAS_HMAC_SECRET` |
| POST | `/v1/admin/emitir` | `Authorization: Bearer ADMIN_TOKEN` |
| GET | `/v1/admin/licencias` | Bearer |
| POST | `/v1/admin/buscar` | Bearer |
| POST | `/v1/admin/liberar` | Bearer |
| POST | `/v1/admin/revocar` | Bearer |
| POST | `/v1/admin/estadisticas` | Bearer |

Todas las rutas comprueban `licencias.activa = 1`: una licencia revocada responde
`403 {"ok":false,"error":"revocada"}` en `activar`, `liberar` y
`estado`.

### POST /v1/activar

Petición:

```json
{"clave":"LIC-XXXX-XXXX-XXXX-XXXX","huella":"<sha256 hex de 64 caracteres>","cliente":"claude","so":"win32","version":"0.3.0"}
```

- `clave` y `huella` son obligatorios. `cliente`, `so` y
  `version` son opcionales (se recortan a 120/60/— caracteres).
- Si la **misma huella** ya tiene un punto vivo: **no gasta asiento**; se actualiza
  `visto` y se devuelve un token nuevo del **mismo** `punto.id` (idempotente).
- Si se alcanza `max_puntos`: `409` con `usados`, `max` y los
  puntos ocupados.
- Si es una **prueba ya caducada**: `403 {"ok":false,"error":"vencida","vence":<epoch>}`.
  Reactivarla no reinicia nada.
- En la primera activación de una prueba se fija `trial_inicio`; las siguientes
  activaciones de la misma licencia usan ese mismo valor.

Respuesta 200:

```json
{
  "ok": true,
  "token": "v1.eyJ2IjoyLCJraWQiOiJrMSIs….<firma>",
  "punto": {"id":"uuid","cliente":"claude","so":"win32","creada":1700000000},
  "usados": 1,
  "max": 3,
  "libres": 2,
  "tipo": "permanente",
  "dias": 0,
  "vence": 0,
  "dias_restantes": null
}
```

Errores:

- `400 {"ok":false,"error":"datos"}` — falta la clave o la huella, o el cuerpo no es JSON.
- `401 {"ok":false,"error":"clave"}` — licencia desconocida.
- `403 {"ok":false,"error":"revocada"}` — licencia desactivada.
- `403 {"ok":false,"error":"vencida","vence":<epoch>}` — la prueba ya caducó.
- `409 {"ok":false,"error":"limite","usados":3,"max":3,"puntos":[…] }` — sin puntos libres.

**Atomicidad (requisito duro):** el alta es **una sola sentencia**:

```sql
INSERT INTO puntos (id, licencia_id, huella, cliente, so, creada, visto, liberado)
SELECT ?, ?, ?, ?, ?, ?, ?, 0
WHERE (SELECT COUNT(*) FROM puntos WHERE licencia_id = ? AND liberado = 0) < ?
```

La comprobación del límite y el alta van juntas, y el índice único parcial
`puntos_activos ON puntos(licencia_id, huella) WHERE liberado = 0` cierra la carrera
de dos activaciones simultáneas de la misma huella. Dos activaciones simultáneas nunca
superan `max_puntos`: la que pierde responde 409 (o la idempotente si era la misma
huella).

### POST /v1/liberar

```json
{"clave":"LIC-…","punto":"uuid-del-punto"}
```

`punto` acepta el **id del punto** o la **huella**. libera el asiento y responde
`{"ok":true,"liberados":1}`. Si el punto no existe o ya estaba liberado:
`404 {"ok":false,"error":"punto"}`. Mismos 401/403 que `activar`.

### POST /v1/estado

```json
{"clave":"LIC-…"}
```

```json
{"ok":true,"max":3,"usados":1,"libres":2,"activa":true,
 "tipo":"prueba","dias":3,"trial_inicio":1700000000,
 "vence":1700259200,"vencida":false,"dias_restantes":3,
 "puntos":[{"id":"uuid","cliente":"claude","so":"win32","creada":1700000000,"visto":1700000100}]}
```

`puntos` solo incluye los activos (liberado = 0). Mismos 401/403.

### GET /v1/salud

```json
{"ok":true,"version":"2"}
```

No toca la base de datos: sirve para comprobar que el Worker está desplegado.

### POST /v1/compras (tienda → servidor)

La usa la tienda para emitir una licencia tras un pago. Es **idempotente por
`compra_id`**: si se reintenta, devuelve **la misma clave** descifrando
`clave_cifrada`.

Cabeceras obligatorias:

- `x-timestamp`: epoch en **segundos**, con una ventana de **±300 s**.
- `x-firma`: HMAC-SHA256 en **hex** del **cuerpo crudo** (los bytes exactos que se
  envían, en UTF-8) usando `COMPRAS_HMAC_SECRET`.
- `content-type: application/json`.

Cuerpo:

```json
{"compra_id":"PED-123","email":"cliente@ejemplo.com","nombre":"Ana","max":3}
```

- `compra_id` y `email` son obligatorios. `nombre` y `max` son
  opcionales; `max` por defecto es `MAX_PUNTOS_DEFECTO` (3), entre 1 y 100.

Respuesta:

```json
{"ok":true,"clave":"LIC-XXXX-XXXX-XXXX-XXXX"}
```

Errores: `401 {"ok":false,"error":"hmac"}` (firma, formato o ventana mal) y
`400 {"ok":false,"error":"datos"}`.

Ejemplo en Python (servidor de la tienda):

```python
import hashlib, hmac, json, time, urllib.request

cuerpo = json.dumps(
    {"compra_id": "PED-123", "email": "cliente@ejemplo.com", "nombre": "Ana", "max": 3},
    ensure_ascii=False,
    separators=(",", ":"),
).encode("utf-8")
marca = str(int(time.time()))
firma = hmac.new(SECRETO.encode("utf-8"), cuerpo, hashlib.sha256).hexdigest()
peticion = urllib.request.Request(
    URL_BASE + "/v1/compras",
    data=cuerpo,
    method="POST",
    headers={"content-type": "application/json", "x-firma": firma, "x-timestamp": marca},
)
with urllib.request.urlopen(peticion) as respuesta:
    print(respuesta.read().decode("utf-8"))
```

**La firma es de los bytes exactos.** Si el cliente serializa el JSON dos veces y firma
una versión distinta de la que envía, da 401. Construye el cuerpo una vez, fírmalo y
envíalo tal cual.

### Endpoints de administración

Todos exigen `Authorization: Bearer <ADMIN_TOKEN>`, comparado en tiempo constante.
Sin token o con token incorrecto: `401 {"ok":false,"error":"admin"}`.

- `POST /v1/admin/emitir` — `{"notas?","email?","nombre?","max?","dias?"}` →
  `{"ok":true,"clave","tipo","dias","max"}`. `dias = 0` (defecto) es permanente;
  `dias = 3` es una prueba de 3 días desde el primer uso.
- `GET /v1/admin/licencias` →
  `{"ok":true,"licencias":[{"id","email","nombre","notas","max","tipo","dias","trial_inicio","vence","activa","usados","creadas"}]}`.
  `usados` = puntos activos; `creadas` = puntos creados en total (histórico).
- `POST /v1/admin/buscar` — `{"email"}` → misma forma que el listado. Busca
  primero por email exacto (sin distinguir mayúsculas) y, si no hay, por trozo de email.
- `POST /v1/admin/liberar` — `{"id_o_clave","huella?"}` →
  `{"ok":true,"liberados":n}`. Sin `huella` libera **todos** los puntos
  activos de esa licencia.
- `POST /v1/admin/revocar` — `{"id_o_clave"}` → `{"ok":true}`. Pone
  `activa = 0`: corta nuevas activaciones, liberaciones y consultas de estado.
- `POST /v1/admin/estadisticas` → `{"ok":true,"licencias","puntos_activos","activaciones_7d","ventas_30d"}`.
  `activaciones_7d` = puntos creados en los últimos 7 días;
  `ventas_30d` = licencias con `compra_id` creadas en los últimos 30 días.

`id_o_clave` acepta el id de la licencia o la clave con formato LIC-… (se normaliza
igual que en `activar`).

---

## La clave de licencia

- Formato: `LIC-` + 4 grupos de 4 caracteres en base32 **sin 0, 1, I ni O**
  (alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`). 16 caracteres = 80 bits de entropía.
- Normalización para comparar: **minúsculas y fuera todo lo que no sea `[a-z0-9]`**.
  El prefijo `lic` se queda dentro del hash. En Python:

```python
import hashlib, re
normalizada = re.sub(r"[^a-z0-9]", "", clave.lower())
clave_hash = hashlib.sha256(normalizada.encode("ascii")).hexdigest()
```

- En la base de datos **nunca está la clave en claro**:
  - `clave_hash`: sha256 hex de la clave normalizada. Es lo que se compara.
  - `clave_cifrada`: AES-256-GCM (`CLAVE_CIFRADO_KEY`), formato
    `v1.<iv b64url>.<cifrado b64url>`. Solo existe para que `/v1/compras`
    pueda devolver la misma clave en un reintento.

---

## El token de licencia

Formato (contrato fijo con el paquete Python):

```text
v1.<payloadB64url>.<firmaB64url>
```

- base64url **sin relleno** `=`.
- La firma Ed25519 se calcula sobre los **bytes ASCII del payloadB64url**, no sobre el JSON.
- Payload JSON exacto, claves **en este orden**, sin espacios:

```json
{"v":2,"kid":"k1","lic":"<licencia_id>","pi":"<punto_id>","h":"<huella>","c":"<cliente>","os":"<so>","m":3,"i":<epoch_s>,"x":0}
```

- `v`: versión del payload (2). `kid`: id de clave ("k1").
- `lic`: id de la licencia; `pi`: id del punto; `h`: huella.
- `c` y `os`: cliente de IA y sistema operativo (pueden ir vacíos).
- `m`: `max_puntos` de esa licencia. `i`: cuándo se emitió (epoch s).
- `x = 0` significa **PERMANENTE**: sin caducidad.
- `x > 0` es el epoch en que caduca una **licencia de prueba**:
  `trial_inicio + dias_vigencia * 86400`.

Verificación en Python (sin red):

1. Parte el token por puntos → 3 partes; la primera debe ser `v1`.
2. Decodifica `payloadB64url` y `firmaB64url` en base64url.
3. Verifica la firma Ed25519 con `PUBLIC_KEY_B64` (32 bytes) sobre los bytes ASCII
   del payloadB64url.
4. Parsea el JSON y comprueba `v == 2`, `kid == "k1"`, `x == 0`.
5. Comprueba que `h` coincide con la huella calculada **en esa máquina** (si no,
   el token es de otro ordenador).
6. Comprueba `lic` si el paquete guarda el id de licencia.

No hay nada más que comprobar: no hay endpoint de validación, ni heartbeat, ni caducidad.

---

## Seguridad: qué se guarda y qué no

- **Nunca** se guardan claves de licencia en claro ni tokens en la base de datos.
- **Nunca** se registra el cuerpo de una petición: podría llevar la clave.
- La IP solo se guarda como `sha256(ip + COMPRAS_HMAC_SECRET)`, y solo en eventos de
  activación/compra. Si no hay cabecera `CF-Connecting-IP`, no se guarda nada.
- `/v1/compras`: HMAC-SHA256 hex del cuerpo crudo, ventana ±300 s, comparación en
  tiempo constante.
- `/v1/admin/*`: Bearer `ADMIN_TOKEN`, comparación en tiempo constante.
- Todas las rutas que tocan una licencia comprueban `activa = 1`.
- Secretos solo en `wrangler secret put`. En `wrangler.toml` no hay secretos.
- No hay CORS ni rate limiting. Si expones el Worker a Internet abierto, considera poner
  delante Cloudflare WAF o una regla de rate limiting (sobre todo en `/v1/activar` y
  `/v1/compras`).

---

## LIMITACIONES CONOCIDAS (sin adornos)

Esto es lo que el modelo **no** resuelve. No es una lista de tareas: es cómo funciona.

1. **Liberar o revocar no apaga una instalación desconectada.** El token se verifica sin
   conexión. Si una licencia se revoca o un punto se libera, la instalación que ya tiene su
   token **sigue funcionando** (si es permanente) o **hasta su fecha** (si es de prueba),
   aunque no vuelva a hablar con el servidor. El servidor solo impide **nuevas**
   activaciones (y devuelve 403 en estado/liberar online). No hay validación periódica por
   diseño.
2. **Un token copiado sigue valiendo.** El token no está atado al disco ni a la huella
   después de emitido: la huella solo decide a qué punto se asignó. Un token permanente no
   caduca nunca; uno de prueba caduca en su fecha.
3. **No hay telemetría.** El servidor no sabe si una instalación se usa, cuándo ni desde
   dónde. Solo cuenta activaciones y liberaciones.
4. **Liberar un asiento puede dejar más instalaciones vivas que puntos.** Al liberar, el
   asiento se reutiliza al instante, pero el token del que se va sigue siendo válido
   offline. Durante un tiempo pueden convivir, por ejemplo, 4 instalaciones con 3 puntos.
   Solo se corrige cuando el cliente borra el token / desinstala / se le pide reactivar.
5. **Revocar no libera puntos.** `/v1/admin/revocar` pone `activa = 0`; los
   puntos activos siguen contando en `usados` y en las estadísticas. Si quieres
   dejar la ficha limpia, libera los puntos antes o después con
   `/v1/admin/liberar`.
6. **Rotar `SIGNING_KEY_HEX` invalida todos los tokens existentes** (y la clave
   pública que tenga el paquete Python). Los clientes tendrían que reactivar **con
   conexión** para recibir un token nuevo. No lo hagas sin plan.
7. **Cambiar `CLAVE_CIFRADO_KEY` rompe la idempotencia de `/v1/compras`**: los
   reintentos de una compra ya emitida responderán 500 porque no se puede descifrar
   `clave_cifrada`. No hay re-cifrado automático.
8. **`max_puntos` es por licencia y no se reduce solo.** Cambiar
   `MAX_PUNTOS_DEFECTO` solo afecta a licencias **nuevas**. Para una existente:
   `UPDATE licencias SET max_puntos = 5 WHERE id = '…';` (con cuidado: si hay más
   puntos activos que el nuevo máximo, no se borra ninguno; seguirán activos hasta
   liberarlos).
9. **D1 del plan gratuito tiene límites** (lecturas/escrituras diarias y tamaño). Para este
   uso sobran: cada activación hace 2-4 escrituras. Si el producto crece mucho, revisa el
   plan antes de que los límites corten.
10. **No hay endpoint para recuperar la clave de una licencia emitida por admin.** La
    `clave_cifrada` solo se descifra por `compra_id`. Si se pierde una clave
    emitida a mano, emite otra y revoca la anterior.

---

## Operación: consultas útiles

Con `wrangler d1 execute`:

```bash
# Ver licencias (sin claves, solo hashes)
wrangler d1 execute licencias --remote --command "SELECT id, email, max_puntos, activa, creada FROM licencias ORDER BY creada DESC LIMIT 20;"

# Puntos activos de una licencia
wrangler d1 execute licencias --remote --command "SELECT id, cliente, so, creada, visto FROM puntos WHERE licencia_id = 'UUID' AND liberado = 0;"

# Últimos eventos
wrangler d1 execute licencias --remote --command "SELECT tipo, ts, detalle FROM eventos ORDER BY ts DESC LIMIT 20;"
```

CLI de administración:

```bash
node scripts/admin.mjs listar
node scripts/admin.mjs buscar --email cliente@ejemplo.com
node scripts/admin.mjs liberar --id UUID
node scripts/admin.mjs liberar --clave LIC-XXXX-XXXX-XXXX-XXXX --huella <huella>
node scripts/admin.mjs revocar --id UUID
node scripts/admin.mjs estadisticas
```

---

## Verificación local (sin red, sin cuenta de Cloudflare)

```bash
cd worker
npm install
node node_modules/typescript/bin/tsc --noEmit
node scripts/selftest.mjs
node scripts/selftest-trial.mjs
```

- `npm install` instala `@noble/ed25519` y TypeScript (la única dependencia de
  ejecución es `@noble/ed25519`).
- `node node_modules/typescript/bin/tsc --noEmit` revisa los tipos de `src/` (el shim
  `npx` de algunos equipos no devuelve nada; el binario directo sí).
- `node scripts/selftest.mjs` importa el `firma.ts` y `vigencia.ts` reales, construye
  tokens permanente y de prueba, comprueba firma, huella, `x = 0` permanente, `x > 0`
  caducable y el cálculo de días restantes.
- `node scripts/selftest-trial.mjs` arranca `manejarPeticion` con una D1 en memoria:
  comprueba que `trial_inicio` se fija una sola vez, que reactivar no reinicia el plazo,
  que dos IA comparten la caducidad, que una prueba vencida responde 403 y que una
  permanente emite `x = 0`.

`node scripts/selftest.mjs` necesita Node **23.6 o superior** (o Node 22.6 con
`--experimental-strip-types`) porque importa el `.ts` real sin compilar. El Worker
desplegado lo compila wrangler; Node solo se usa para las pruebas locales.

---

## Lo que queda pendiente y necesita la cuenta de Cloudflare

Esto no se puede hacer desde el repositorio:

1. Crear la base D1 (`wrangler d1 create licencias`) y pegar el
   `database_id` real en `wrangler.toml`.
2. Aplicar `schema.sql` (base nueva) o `migraciones/001-prueba.sql` (base existente).
3. Generar el par Ed25519 y cargar los **cuatro** secretos con
   `wrangler secret put`.
4. `wrangler deploy` y anotar la URL.
5. Emitir la primera licencia con `scripts/admin.mjs`.
6. Pegar `PUBLIC_KEY_B64` en `paquete/src/plantilla/licencia.py` y
   publicar el paquete Python.
7. Probar con una instalación real: activar, comprobar el token sin conexión, liberar y
   volver a activar.

---

## Mantenimiento rápido

- **Subir la versión**: `version` en `package.json` y `version` de
  `/v1/salud` (hoy "1") solo si cambia el contrato.
- **Cambiar el contrato**: cualquier cambio en el payload o en las rutas rompe el paquete
  Python. El payload está congelado en `firma.ts` con comentarios; no reordenar
  claves.
- **Borrar una base de pruebas**: `wrangler d1 delete licencias` (borra también
  todas las licencias emitidas).
