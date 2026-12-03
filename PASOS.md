# Paso a paso: montar tu ecosistema de licencias

Guía histórica de la plantilla. Para una instalación actual, sigue **`PLAN-DE-INSTALACION.md`** y, si recibiste un ZIP con un producto completo, **`GUIA-CODIGO-FUENTE.md`**. Las carpetas y comandos de esta guía se refieren a la plantilla y pueden no coincidir con el producto entregado.

## Lo que vas a crear

| # | Pieza | Donde vive | De quien es |
|---|---|---|---|
| 1 | Paquete MCP | Tu PyPI | Tuya |
| 2 | Servidor de licencias | Tu Cloudflare | Tuya |
| 3 | Claves de firma | Tu Worker + tu paquete | Tuyas |
| 4 | Licencias de clientes | Tu base D1 | Tuyas |

## Criterio de terminado

El ecosistema esta montado cuando, en un equipo limpio, `uvx --refresh TU-PAQUETE@latest licencia activar` pide la clave, gasta un punto y una herramienta responde en la IA. Nada mas.

---

## Paso 1 · Cuentas (10 minutos)

1. **PyPI**: https://pypi.org, crear cuenta y verificar el correo. Para un proyecto nuevo puede hacer falta un token de cuenta para la primera publicación; después crea uno limitado al proyecto y revoca el de cuenta si ya no lo necesitas. Nunca muestres el token.
2. **Cloudflare**: https://dash.cloudflare.com, crear cuenta. No hace falta dominio.
3. **Node 20+** y **uv** en tu equipo: `winget install OpenJS.NodeJS.LTS` y `winget install astral-sh.uv`. Python 3.10+ (el del sistema suele valer).

**Verificacion:** `uv --version`, `node --version`, `python --version` responden.

---

## Paso 2 · Claves de firma (2 minutos)

```powershell
cd kit-mcp-licencias
python scripts/generar-claves-licencia.py
```

Te da dos valores:

- **SEMILLA**: se la queda el Worker (secreto `SIGNING_KEY_HEX`). No se escribe en ningun archivo del repo.
- **PUBLICA**: va en el paquete (`CLAVE_PUBLICA_HEX`). Se puede publicar: no sirve para firmar.

**Verificacion:** tienes dos cadenas hex de 64 caracteres. Guarda la SEMILLA en tu gestor de secretos.

---

## Paso 3 · Servidor de licencias (15 minutos)

```powershell
cd worker
npm install
npx wrangler login
npx wrangler d1 create licencias
```

El ultimo comando devuelve un `database_id`. Copialo en `worker/wrangler.toml`:

```toml
database_id = "el-id-que-devolvio"
```

Aplica el esquema y carga los secretos:

```powershell
npx wrangler d1 execute licencias --remote --file schema.sql
npx wrangler secret put ADMIN_TOKEN
npx wrangler secret put SIGNING_KEY_HEX
npx wrangler secret put COMPRAS_HMAC_SECRET
npx wrangler secret put CLAVE_CIFRADO_KEY
```

- `ADMIN_TOKEN`: una cadena larga aleatoria que te inventes (solo la usas tu para emitir).
- `SIGNING_KEY_HEX`: la SEMILLA del paso 2.
- `COMPRAS_HMAC_SECRET`: una cadena larga aleatoria para firmar compras automaticas.
- `CLAVE_CIFRADO_KEY`: otra cadena de 64 hex (`python -c "import secrets;print(secrets.token_hex(32))"`).

Despliega:

```powershell
npx wrangler deploy
```

**Verificacion:** `Invoke-RestMethod "https://TU-WORKER.workers.dev/v1/salud"` responde `ok: true`.

---

## Paso 4 · Personalizar el paquete (5 minutos)

En `paquete/pyproject.toml`: pon tu `name` y `version` (por ejemplo `mi-agente-mcp`, `0.1.0`).

En `paquete/src/plantilla/licencia.py`:

```python
APP = "mi-agente-mcp"
API_POR_DEFECTO = "https://TU-WORKER.workers.dev"
CLAVE_PUBLICA_HEX = "la-publica-del-paso-2"
```

Opcional: renombrar la carpeta `src/plantilla` y el `[project.scripts]` si quieres otro nombre interno.

**Verificacion:** `cd paquete` y `python -m compileall -q src` sin errores.

---

## Paso 5 · Publicar en PyPI (5 minutos)

```powershell
cd paquete
$env:UV_PUBLISH_TOKEN="pypi-..."
Remove-Item dist -Recurse -Force -ErrorAction SilentlyContinue
uv build
uv publish
```

**Verificacion:**

```powershell
(Invoke-RestMethod "https://pypi.org/pypi/mi-agente-mcp/json").info.version
uvx --refresh mi-agente-mcp@latest --help
```

Debe devolver tu version y arrancar. Si dice que no existe, espera un minuto y repite.

---

## Paso 6 · Emitir la primera licencia (2 minutos)

```powershell
$env:ADMIN_TOKEN="el-token-de-administracion"
.\scripts\emitir-licencia.ps1 -Api "https://TU-WORKER.workers.dev" -Email "tu@correo.com" -Nombre "Tu nombre" -Dias 0
```

Devuelve una clave `LIC-XXXX-XXXX-XXXX-XXXX`. **Guardala en ese momento**: no se puede releer.

**Verificacion:** `.\scripts\emitir-licencia.ps1 -Api "https://..." -Accion listar` muestra la licencia.

---

## Paso 7 · Probar como si fueras el cliente (5 minutos)

En un equipo limpio (o con `LICENCIA_DIR` apuntando a una carpeta vacia):

```powershell
$env:LICENCIA_DIR="$env:TEMP\prueba-licencia"
uvx --refresh mi-agente-mcp@latest licencia activar
uvx --refresh mi-agente-mcp@latest licencia estado
```

Pega la clave del paso 6. Debe decir: tipo permanente, puntos 1 de 3.

Conectalo a una IA:

```powershell
claude mcp add mi-agente-mcp -- uvx mi-agente-mcp@latest
```

**Verificacion:** en la IA, pide algo que use la herramienta de ejemplo. Responde usando la licencia.

---

## Paso 8 · Probar los 3 puntos (5 minutos)

1. En otra carpeta vacia: `$env:LICENCIA_DIR="$env:TEMP\prueba-2"` y `licencia activar` con la misma clave. Debe dar 2 de 3.
2. Repite con `prueba-3`: 3 de 3.
3. Una cuarta: debe fallar con `limite` y decir que los 3 puntos estan ocupados.
4. Como administrador, libera los puntos con `scripts/emitir-licencia.ps1 -Api "https://..." -Accion liberar -IdOClave "LIC-..."`; despues vuelve a intentar la cuarta activacion.

**Verificacion:** la cuarta activacion falla y tras liberar vuelve a funcionar.

---

## Paso 9 · Probar la prueba de 3 dias (2 minutos)

```powershell
.\scripts\emitir-licencia.ps1 -Api "https://..." -Email "prueba@correo.com" -Dias 3
```

Activa esa clave en una carpeta limpia y comprueba que `licencia estado` dice prueba y 3 dias. Al vencer, la herramienta deja de responder.

---

## Paso 10 · Entregar a tu cliente final

Le das tres cosas:

1. **La clave** (`LIC-...`).
2. **El comando**: `uvx --refresh mi-agente-mcp@latest licencia activar`.
3. **El bloque MCP** para su IA (esta en `docs/03-instalar-cliente.md`).

Y tu te quedas con: la base D1 (para revocar y liberar) y el `ADMIN_TOKEN`. Nada mas.

**Checklist de entrega:**

- [ ] Licencia emitida y guardada.
- [ ] Cliente activo 1 punto en su equipo.
- [ ] Su IA ve y usa la herramienta.
- [ ] Sabes revocar (`-Accion revocar -IdOClave`) y liberar.

---

## Cuando saques una version nueva

1. Sube `version` en `pyproject.toml`.
2. `uv build` y `uv publish` (paso 5).
3. El cliente ejecuta `uvx --refresh mi-agente-mcp@latest --help` y reinicia su IA. Los tokens siguen valiendo: la clave de firma no cambia.

> Si cambias la SEMILLA, todas las licencias emitidas dejan de verificar. **No la toques** salvo que quieras invalidar todo.

---

## Errores frecuentes en cada paso

| Paso | Sintoma | Arreglo |
|---|---|---|
| 3 | `/v1/salud` da error 500 | Falta un secreto o el `database_id` no es el tuyo |
| 4 | `licencia activar` dice que no puede verificar | La `CLAVE_PUBLICA_HEX` no es la del paso 2 |
| 5 | `403` al publicar | Token sin scope del proyecto |
| 6 | `401 admin` | `ADMIN_TOKEN` no coincide con el secreto del Worker |
| 7 | El MCP no aparece en la IA | Cerrar y abrir la app; revisar el bloque JSON |

