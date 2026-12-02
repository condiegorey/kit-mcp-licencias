# 03 · Instalar en el equipo del cliente

Objetivo: MCP funcionando en la IA del cliente en 5 minutos.

## 1. `uv`

Windows: `winget install astral-sh.uv`. macOS/Linux: `curl -LsSf https://astral.sh/uv/install.sh | sh`. Comprobar: `uv --version`.

## 2. Activar la licencia

```powershell
uvx --refresh mi-mcp@latest licencia activar
```

Pide la clave (`LIC-...`). Al terminar dice puntos usados, libres y dias restantes.

Para usar el MCP desde Codex, Cursor u otra IA, define el cliente antes de activar y
usa el mismo valor al arrancar el servidor. Por ejemplo, en Codex:

```powershell
$env:LICENCIA_CLIENTE="codex"
uvx --refresh mi-mcp@latest licencia activar
```

## 3. Anadir el MCP a su IA

Claude Code:

```powershell
claude mcp add mi-mcp -- uvx mi-mcp@latest
```

Claude Desktop (`claude_desktop_config.json`) y equivalentes:

```json
{
  "mcpServers": {
    "mi-mcp": {
      "command": "uvx",
      "args": ["mi-mcp@latest"],
      "env": { "LICENCIA_CLIENTE": "codex" }
    }
  }
}
```

Cerrar y abrir la app.

## 4. Comprobar

1. En la IA: pedir algo que use una herramienta del MCP.
2. En la terminal: `uvx --refresh mi-mcp@latest licencia estado`.

## Los 3 puntos

- Se gastan por instalacion de IA (Claude y Codex en el mismo PC son 2).
- Mover un punto: el administrador ejecuta `scripts/emitir-licencia.ps1 -Accion liberar -IdOClave "LIC-..."`; luego se activa en el equipo nuevo.
- Permanente no caduca; prueba bloquea al vencer.

