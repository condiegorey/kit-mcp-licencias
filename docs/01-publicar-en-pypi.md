# 01 · Publicar el paquete en PyPI

Objetivo: que `uvx --refresh <tu-paquete>@latest` instale tu MCP en cualquier ordenador.

## Antes

- Cuenta en https://pypi.org y un token de API (Account, API tokens, Add API token) con scope del proyecto.
- `uv` instalado: `winget install astral-sh.uv` o el instalador de astral.sh.

## 1. Cambia el nombre y la version

En `paquete/pyproject.toml`:

```toml
name = "mi-mcp"
version = "0.1.0"
```

Y en `paquete/src/plantilla/licencia.py`:

```python
APP = "mi-mcp"
```

PyPI no deja reemplazar una version: si te equivocas, publica otra mas alta.

## 2. Construye

```powershell
cd paquete
Remove-Item dist -Recurse -Force -ErrorAction SilentlyContinue
uv build
Get-ChildItem dist
```

Salen `.whl` y `.tar.gz`. Borra `dist` siempre: `uv build` puede reutilizar un wheel viejo.

## 3. Publica

```powershell
$env:UV_PUBLISH_TOKEN="pypi-..."
uv publish
```

Sin `uv publish`, el clasico: `uv pip install twine` y `uv run twine upload dist/*`.

## 4. Verifica

```powershell
(Invoke-RestMethod "https://pypi.org/pypi/mi-mcp/json").info.version
uvx --refresh mi-mcp@latest --help
```

Debe devolver la version nueva y arrancar. `--refresh` es obligatorio: `uvx` cachea.

## Errores

| Error | Causa | Arreglo |
|---|---|---|
| `File already exists` | Version repetida | Subir `version` |
| `403 Invalid authentication` | Token sin scope | Token nuevo del proyecto |
| Wheel viejo | `dist` no se borro | Borrar `dist` y reconstruir |

