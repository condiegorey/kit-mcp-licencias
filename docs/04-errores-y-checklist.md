# 04 · Errores y checklist

| Donde | Mensaje | Significa | Arreglo |
|---|---|---|---|
| PyPI | `File already exists` | Version repetida | Subir version |
| Worker | `error: admin` (401) | Falta o no coincide `ADMIN_TOKEN` | Revisar secreto |
| Worker | `error: config` (500) | Falta un secreto del Worker | `wrangler secret put` |
| Cliente | `401 clave` | Clave mal copiada | Copiarla entera |
| Cliente | `403 revocada` | Licencia revocada | Emitir otra |
| Cliente | `403 vencida` | Prueba caducada | Permanente o prueba nueva |
| Cliente | `409 limite` | 3 puntos ocupados | El administrador ejecuta `emitir-licencia.ps1 -Accion liberar -IdOClave "LIC-..."` |
| Cliente | No arranca | `uvx` o config mal | `uvx --version`, revisar bloque |
| Cliente | Version vieja | Cache de `uvx` | `--refresh` |

## Checklist antes de entregar

- [ ] Version publicada y servida por PyPI.
- [ ] `uvx --refresh mi-mcp@latest --help` arranca en limpio.
- [ ] `/v1/salud` del Worker responde `ok: true`.
- [ ] Licencia emitida y clave guardada.
- [ ] Cliente activo: `licencia estado` muestra 1 punto.
- [ ] Una herramienta respondio en su IA.
- [ ] Tokens que no se usan, revocados.

El error mas caro: emitir y no guardar la clave. No hay endpoint para releerla.

