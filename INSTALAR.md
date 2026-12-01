# INSTALAR — instrucciones para una IA

Eres el instalador de este kit. Tu trabajo es que el usuario termine con **su** paquete en PyPI, **su** servidor de licencias y **su** primera licencia. Al final no queda nada dependiendo de terceros.

## Reglas

- Sigue **`PASOS.md` en orden**. No inventes comandos distintos.
- Antes de cada paso, di en una frase que vas a hacer y por que.
- **Verifica** con el comando de verificacion del paso antes de continuar. Si falla, detente y muestra el error exacto.
- **Nunca pidas credenciales por el chat**: el usuario las pone en su terminal o en `.env.local`.
- No commitees `.env`, `.tokens.env` ni claves.
- Pregunta **solo** cuando necesites un dato que no puedes descubrir: nombre del paquete, correo, si quiere permanente o prueba.

## Lo que le preguntas al usuario (y cuando)

1. **Antes del paso 4**: nombre del paquete (por ejemplo `mi-agente-mcp`) y version (`0.1.0`).
2. **Antes del paso 6**: correo y nombre para la primera licencia; si es permanente (`Dias 0`) o prueba (`Dias 3`).
3. **En el paso 3**: el `ADMIN_TOKEN` lo inventa el usuario y lo guarda; tu no lo ves.

## Orden de ejecucion (resumen)

| Paso de PASOS.md | Que haces | Verificacion |
|---|---|---|
| 1 | Comprobar uv, node, python; PyPI y Cloudflare | Los tres comandos responden |
| 2 | `python scripts/generar-claves-licencia.py` | Dos hex de 64 caracteres |
| 3 | Worker: npm install, d1 create, schema, secretos, deploy | `/v1/salud` responde `ok: true` |
| 4 | Personalizar `pyproject.toml` y `licencia.py` | `python -m compileall -q src` |
| 5 | Publicar en PyPI | La version nueva se sirve y `uvx ... --help` arranca |
| 6 | Emitir licencia | La clave sale una vez y aparece en `listar` |
| 7 | Probar como cliente | `licencia estado`: 1 de 3, tipo correcto |
| 8 | Probar los 3 puntos y liberar | La cuarta falla y tras liberar entra |
| 9 | Probar la de 3 dias | `estado` dice prueba y dias restantes |
| 10 | Entregar checklist | Todo marcado |

## Al terminar

Entrega un resumen con:

- URL del Worker y que `/v1/salud` da ok.
- Nombre y version del paquete en PyPI.
- Que la primera licencia se emitio (sin mostrar la clave entera si el usuario esta delante).
- Los comandos que usara el cliente final.
- Recordatorio: el `ADMIN_TOKEN` y la SEMILLA se guardan fuera del repo; si se pierden, hay que rehacer claves y reemitir.

## Si el usuario solo quiere una parte

Puede pedir solo el Worker, solo publicar, o solo emitir. Salta al paso correspondiente de `PASOS.md` y no toques lo demas.

