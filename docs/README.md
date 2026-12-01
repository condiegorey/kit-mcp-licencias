# Curso: publicar el MCP y emitir licencias

Mini curso para llevar `ghlpro-licen-mcp` a PyPI, emitir licencias desde el servidor y dejar que un cliente lo instale con un comando. Esta hecho para que **una IA lo ejecute** (los pasos son comandos) y para que una persona lo entienda (cada paso dice que se hace y como comprobarlo).

## Las tres piezas

| Pieza | Donde vive | Para que |
|---|---|---|
| **El paquete** | PyPI (`ghlpro-licen-mcp`) | Lo que instala el cliente con `uvx`. |
| **El servidor de licencias** | Cloudflare Worker + D1 | Emite claves, cuenta los 3 puntos y firma el token. |
| **El cliente** | Su ordenador | Pega la clave, activa y usa el MCP en Claude, Codex o Cursor. |

## Ruta recomendada (la que sigue una IA)

1. Lee [`INSTALAR.md`](./INSTALAR.md): esta escrito como instrucciones para un agente (comprobar, hacer, verificar).
2. Si prefieres hacerlo a mano, los pasos estan separados:
   - [`01-publicar-en-pypi.md`](./01-publicar-en-pypi.md)
   - [`02-emitir-licencias.md`](./02-emitir-licencias.md)
   - [`03-instalar-cliente.md`](./03-instalar-cliente.md)
   - [`04-errores-y-checklist.md`](./04-errores-y-checklist.md)
3. La presentacion para ensenarlo: `curso.pptx` (13 diapositivas).

## Lo que necesitas tener

- Cuenta de **PyPI** con un token de API (scope: proyecto `ghlpro-licen-mcp`).
- Cuenta de **Cloudflare** con el Worker `ghlpro-licen` desplegado (si ya lo tienes, solo los secretos).
- **uv** instalado (`winget install astral-sh.uv` o el instalador de astral.sh).
- Node 20+ para el Worker (`wrangler`).

## El modelo de negocio en una tabla

| Tipo | Duracion | Puntos | Como se emite |
|---|---|---|---|
| Permanente | No caduca | 3 | `dias: 0` |
| Prueba | 3 dias desde el primer uso | 3 | `dias: 3` |

**1 punto = 1 instalacion de IA** (Claude en un PC, Codex en otro), no un ordenador. Se puede liberar un punto y reutilizarlo.

## Regla de oro

La clave **solo se devuelve una vez**: al emitirla. Si se pierde, no se puede releer: hay que revocarla y emitir otra. Guardala en el mismo sitio donde guardas las credenciales de clientes.

