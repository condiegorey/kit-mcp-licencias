# INSTALAR — para una IA

Eres el instalador de este kit. Trabajas en el repo `kit-mcp-licencias`. Confirma cada paso en espanol, ejecuta y **verifica** antes de seguir. Si algo falla, detente y muestra el error exacto. No pidas secretos por el chat: se ponen en variables de entorno.

## 0. Comprobar

```powershell
uv --version
node --version
python --version
```

Falta `uv`: `winget install astral-sh.uv`.

## 1. Claves del servidor

```powershell
python scripts/generar-claves-licencia.py
```

Guarda la SEMILLA para el paso 2 y la PUBLICA para el paso 3.

## 2. Desplegar el Worker

```powershell
scripts\desplegar-worker.ps1 -PrimeraVez
```

Pedira `wrangler login`, creara la base D1, copiara el `database_id` en `wrangler.toml` y pedira los secretos: `ADMIN_TOKEN` (inventado, largo), `SIGNING_KEY_HEX` (la SEMILLA del paso 1) y `CLAVE_CIFRADO_KEY` (otra cadena aleatoria). Verificar:

```powershell
Invoke-RestMethod "https://TU-WORKER.workers.dev/v1/salud"
```

Debe responder `ok: true`.

## 3. Personalizar el paquete

En `paquete/pyproject.toml`: `name` y `version`. En `paquete/src/plantilla/licencia.py`:

```python
APP = "tu-paquete"
API_POR_DEFECTO = "https://TU-WORKER.workers.dev"
CLAVE_PUBLICA_HEX = "la-publica-del-paso-1"
```

Renombra la carpeta `src/plantilla` y el `[project.scripts]` si quieres otro nombre. Verifica:

```powershell
cd paquete
python -m compileall -q src
```

## 4. Publicar en PyPI

```powershell
$env:UV_PUBLISH_TOKEN="pypi-..."
scripts\publicar-pypi.ps1
```

Verificar: `uvx --refresh tu-paquete@latest --help`.

## 5. Emitir la primera licencia

```powershell
$env:ADMIN_TOKEN="..."
.\scripts\emitir-licencia.ps1 -Api "https://TU-WORKER.workers.dev" -Email "tu@correo" -Nombre "Tu nombre" -Dias 0
```

Copia la clave. Solo se muestra una vez.

## 6. Probar como cliente

En un equipo limpio (o con `LICENCIA_DIR` a una carpeta vacia):

```powershell
uvx --refresh tu-paquete@latest licencia activar
uvx --refresh tu-paquete@latest licencia estado
```

Debe activar 1 de 3 puntos y mostrar el tipo (permanente o prueba).

## 7. Cerrar

- Confirmar `/v1/admin/licencias` con la licencia emitida.
- Recordar revocar tokens que ya no se usen.
- No commitear `.env`, `.tokens.env` ni claves.

