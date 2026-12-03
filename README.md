# Kit: tu MCP con licencias

Repo para que cada cliente monte **su propio MCP** con **su propio servidor de licencias**, sin depender de nadie. Trae el candado hecho, el servidor, los scripts y el curso.

## Que hay aqui

```
kit-mcp-licencias/
  paquete/     El MCP de ejemplo, con el candado de licencia (Ed25519, 3 puntos).
  worker/      Servidor de licencias: Cloudflare Worker + D1 (emite, cuenta puntos, revoca).
  scripts/     Generar claves, desplegar el Worker, emitir licencias, publicar en PyPI.
  docs/        El curso: 5 documentos en pasos.
  INSTALAR.md  Lo mismo, escrito para que lo ejecute una IA.
```

## Las tres piezas

| Pieza | Donde vive | Para que |
|---|---|---|
| Paquete | PyPI (tu nombre) | Lo que instala el cliente con `uvx`. |
| Servidor | Cloudflare Worker + D1 | Emite claves y cuenta los 3 puntos. |
| Cliente | Su ordenador | Pega la clave y usa el MCP en su IA. |

## Lo que ya viene hecho

- **Candado sin red**: el token se verifica con Ed25519; no hay heartbeat ni validacion periodica.
- **3 puntos por licencia**: un punto es una instalacion de IA (Claude, Codex, Cursor...).
- **Permanente o prueba**: `dias = 0` no caduca; `dias > 0` cuenta desde el primer uso.
- **Comandos de licencia**: `licencia activar`, `estado` y `puntos`.
- **Servidor de licencias**: emitir, listar, buscar, revocar, liberar y estadisticas.
- **Pruebas del candado**: firma valida, manipulacion rechazada, caducidad.

## Paso a paso ordenado (el documento maestro)

Todo el proceso, **en orden y con una verificacion en cada paso**: [PLAN-DE-INSTALACION.md](./PLAN-DE-INSTALACION.md). Es el documento maestro para el cliente y para la IA instaladora. `PASOS.md` conserva el detalle de la plantilla.

Si recibiste un ZIP con el producto completo, empieza por [GUIA-CODIGO-FUENTE.md](./GUIA-CODIGO-FUENTE.md): `paquete/` es un ejemplo, no el producto del ZIP.

## Empezar en 10 minutos

1. `python scripts/generar-claves-licencia.py` (te da la semilla y la clave publica).
2. Despliega el Worker: `scripts/desplegar-worker.ps1 -PrimeraVez` (o mira `worker/README.md`).
3. Pega la clave publica y el nombre de tu paquete en `paquete/src/plantilla/licencia.py`.
4. Publica: `scripts/publicar-pypi.ps1` (con `UV_PUBLISH_TOKEN` puesto).
5. Emite la primera licencia: `scripts/emitir-licencia.ps1 -Api "https://tu-worker..." -Email "tu@correo" -Dias 0`.
6. Instala en un equipo limpio: `uvx --refresh tu-paquete@latest licencia activar`.

## Documentacion

- [01 · Publicar en PyPI](./docs/01-publicar-en-pypi.md)
- [02 · Emitir licencias](./docs/02-emitir-licencias.md)
- [03 · Instalar en el cliente](./docs/03-instalar-cliente.md)
- [04 · Errores y checklist](./docs/04-errores-y-checklist.md)
- [Licencia de uso](./LICENCIA.md)
- [Plan de instalacion y recuperacion](./PLAN-DE-INSTALACION.md)
- [Mini curso: crea tu MCP propio](./MINI-CURSO-MCP-PROPIO.md)

## Lo que NO trae

El catalogo de herramientas de GHL (workflows, embudos, landings, playbooks) **no viaja**: eso es el producto del autor del kit. Aqui viene la infraestructura para que tu construyas el tuyo.

