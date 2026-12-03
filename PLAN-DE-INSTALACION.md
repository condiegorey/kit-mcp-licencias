# Plan de instalacion: de codigo fuente a MCP independiente

Este es el documento maestro para el cliente y para la IA que lo acompane. El
objetivo final es que el cliente tenga un MCP publicado, conectado a sus propias
cuentas y capaz de emitir y administrar sus propias licencias.

## Como usar este plan

### Los cinco módulos del curso

1. Preparar el equipo: paso 0.
2. Crear cuentas propias: paso 1.
3. Montar licencias en Cloudflare: pasos 2 y 3.
4. Personalizar el código fuente real: paso 4.
5. Probar, publicar y operar: pasos 5 a 8.

Identifica primero el ZIP entregado. Su MCP completo no es `paquete/`: esa carpeta
es solo una plantilla de ejemplo. Examina el README y el CLI del ZIP antes de ejecutar.
Para instrucciones detalladas y diferencias entre ambos, consulta `GUIA-CODIGO-FUENTE.md`.

- No avances si el criterio de salida del paso actual no se cumple.
- La IA ejecuta comprobaciones, explica los errores y propone la reparacion.
- El cliente solo interviene cuando hay inicio de sesion, MFA, permisos, pagos o
  secretos que no se deben compartir.
- Los secretos se introducen directamente en la terminal o en el panel del dueño;
  nunca en el chat ni en archivos versionados.

## Windows y macOS

El plan contempla ambos sistemas. La ruta de macOS requiere una prueba real antes de
darla por validada. En Windows usa PowerShell y `python`; en macOS usa
Terminal y `python3`. Los comandos `uv`, `node`, `npm`, `npx` y `wrangler` son iguales.
Los archivos `.ps1` son exclusivos de PowerShell: en macOS utiliza los comandos de
Node que documenta el Worker, por ejemplo `node worker/scripts/admin.mjs`.

## Tablero de progreso

Marca cada paso cuando su verificacion sea satisfactoria.

| Paso | Estado | Resultado necesario |
|---|---|---|
| 0. Preparacion | [ ] | Herramientas locales disponibles |
| 1. Cuentas | [ ] | Cuentas propias listas |
| 2. Claves | [ ] | Par Ed25519 guardado de forma segura |
| 3. Worker y D1 | [ ] | Worker propio sano y base creada |
| 4. MCP | [ ] | Codigo personalizado con Worker y clave correctos |
| 5. Publicacion | [ ] | Paquete propio disponible en PyPI |
| 6. Licencia | [ ] | Primera licencia emitida y activada |
| 7. Conexion IA | [ ] | MCP responde una herramienta real |
| 8. Entrega | [ ] | Cliente sabe operar y recuperar el sistema |

---

## Paso 0 · Preparar el equipo

**La IA hace:** comprueba versiones y detiene el proceso si falta una dependencia.

```powershell
uv --version
node --version
python --version
npx wrangler --version
```

En macOS, en Terminal:

```bash
uv --version
node --version
python3 --version
npx wrangler --version
```

**Criterio de salida:** `uv`, Node 20+, Python 3.10+ y Wrangler responden sin error.

Puedes revisar este y los pasos tecnicos posteriores sin cambiar nada con:

Estos verificadores revisan la **plantilla de este kit**, no el MCP completo del ZIP.
Para el MCP completo, usa su comando `licencia doctor` y sus pruebas incluidas.

```powershell
.\scripts\comprobar-progreso.ps1
```

En macOS:

```bash
bash scripts/comprobar-progreso.sh
```

**Si falla:** instala la herramienta que indique el error, reinicia la terminal y
repite este paso. No crees recursos en Cloudflare ni publiques paquetes todavia.

## Paso 1 · Crear cuentas propias

**El cliente hace:** crea y verifica sus cuentas de Cloudflare, PyPI y GoHighLevel.
Puede crear un repositorio privado de GitHub para guardar su copia, aunque no es
obligatorio para ejecutar el MCP.

**La IA hace:** indica la cuenta requerida para cada pantalla y espera a que el
cliente confirme que ha terminado. No pide contrasenas, codigos MFA ni tokens.

**Criterio de salida:** el cliente puede iniciar sesion en Cloudflare y PyPI; tiene
acceso autorizado a la cuenta o subcuenta de GoHighLevel que usara el MCP.

## Paso 2 · Generar y custodiar las claves

**El cliente hace:** ejecuta desde la raiz del repositorio en su propia terminal
(el script muestra la semilla privada; no compartas su salida con la IA):

```powershell
python scripts/generar-claves-licencia.py
```

Este comando no guarda las claves: hay que copiar ambas de la misma ejecución.
Para guardarlas sin imprimirlas, usa `--directorio` como se explica en
`GUIA-CODIGO-FUENTE.md`; no sobrescribe archivos existentes.

En macOS usa `python3` en lugar de `python`.

**El cliente hace:** guarda la `SEMILLA` en un gestor de contrasenas. La clave publica
puede ir en el codigo; la semilla nunca.

**Criterio de salida:** existen una semilla privada y una clave publica de 64 caracteres
hexadecimales, ambas de la misma ejecucion.

**Si falla:** no reutilices una salida parcial; ejecuta el script otra vez antes de
tener clientes activos. Si ya hay clientes activos, no rotes claves sin un plan de
migracion.

## Paso 3 · Desplegar Worker y base D1

**La IA hace:** guia estos comandos dentro de `worker/`, verifica cada resultado y
registra la URL final del Worker:

Antes de crear recursos, verifica la cuenta y los nombres existentes. Si ya existe
la base o el Worker, no los reemplaces ni vuelvas a crearlos sin autorización.

```powershell
npm install
npx wrangler login
npx wrangler d1 create licencias
```

**El cliente hace:** inicia sesion en Cloudflare, copia el `database_id` a
`worker/wrangler.toml` e introduce personalmente estos cuatro secretos con
`npx wrangler secret put`:

- `SIGNING_KEY_HEX`
- `ADMIN_TOKEN`
- `COMPRAS_HMAC_SECRET`
- `CLAVE_CIFRADO_KEY`

Despues de copiar el ID y antes de desplegar, ejecuta:

```bash
npx wrangler d1 execute licencias --remote --file schema.sql
npx wrangler deploy
```

**Criterio de salida:** `Invoke-RestMethod "https://TU-WORKER.workers.dev/v1/salud"`
devuelve `ok: true`.

En macOS: `curl -fsS https://TU-WORKER.workers.dev/v1/salud`. Esta ruta solo
confirma que el proceso responde; no valida la base ni los secretos.
Comprueba también una lectura administrativa autenticada y la conexión a D1, sin
exponer el token. Revisa el Worker incluido en el producto para la prueba adecuada.

Despues del despliegue:

```powershell
.\scripts\comprobar-progreso.ps1 -WorkerUrl "https://TU-WORKER.workers.dev"
```

**Si falla:** revisa primero `database_id`, despues los cuatro secretos y finalmente
la salida exacta de `wrangler deploy`. La IA debe trabajar con ese mensaje de error,
no adivinar ni volver a crear la base.

## Paso 4 · Personalizar el MCP entregado

Este repositorio trae una plantilla; el ZIP entregado contiene el MCP funcional.

**La IA hace:** identifica los archivos de configuracion, comprueba que no queden
marcadores `TU-WORKER` y ejecuta las pruebas incluidas.

En el ZIP entregado, configura `src/ghlpro_licen_mcp/licencia/cliente.py`
con la URL propia, `src/ghlpro_licen_mcp/licencia/firma.py` con
`PUBLIC_KEY_B64` y el nombre, version y comando de `pyproject.toml`. Revisa las
instrucciones del ZIP antes de cambiar nombres internos o empaquetado.

**El cliente hace:** decide su nombre de paquete, version inicial y configuracion de
GoHighLevel. Introduce sus credenciales de GHL solamente donde el MCP las solicite.

**Criterio de salida:** el MCP usa la URL del Worker propio y la clave publica que
corresponde a la semilla cargada en Cloudflare.

> El ZIP completo usa `PUBLIC_KEY_B64`; este kit de plantilla usa
> `CLAVE_PUBLICA_HEX`. La IA debe respetar el formato que pida el archivo real y no
> intercambiarlos. Para convertir hex a Base64:

```powershell
python -c "import base64; print(base64.b64encode(bytes.fromhex('PUBLIC_KEY_HEX')).decode())"
```

## Paso 5 · Publicar el paquete

**El cliente hace:** crea un token de PyPI limitado al proyecto e introduce el valor
en su propia terminal como `UV_PUBLISH_TOKEN`.

**La IA hace:** ejecuta la compilacion y publicacion, y verifica que la version servida
por PyPI coincide con la configurada.

Antes de publicar, prueba el paquete construido con una licencia temporal y datos
aislados. Esto crea un registro de prueba en D1; identifícalo. Confirma nombre,
versión y cuenta. Para un proyecto nuevo puede hacer falta un token de cuenta en la
primera publicación; después crea uno limitado al proyecto y revoca el amplio.

```powershell
uv build
uv publish
uvx --refresh NOMBRE-PAQUETE@latest --help
```

**Criterio de salida:** `uvx` descarga y arranca el paquete publicado desde un entorno
limpio.

Para comprobar Worker y PyPI juntos:

```powershell
.\scripts\comprobar-progreso.ps1 -WorkerUrl "https://TU-WORKER.workers.dev" -NombrePaquete "NOMBRE-PAQUETE"
```

**Si falla:** si PyPI informa que el archivo ya existe, sube la version y vuelve a
compilar; nunca intentes sobrescribir una version publicada.

## Paso 6 · Emitir y activar la primera licencia

**El cliente hace:** guarda la licencia mostrada al emitirla. Esa clave no se puede
recuperar despues de una emision manual.

**La IA hace:** usa las herramientas de administracion con variables de entorno locales,
verifica el listado sin mostrar secretos y activa la licencia en una carpeta limpia.

**Criterio de salida:** el MCP completo guarda la clave y confirma un punto tras el
primer uso de una IA o al activar con `--cliente`. Guardar la clave sola no reclama
un punto. Usa `licencia doctor`, `licencia puntos` y `licencia estado` para diagnosticar.

**Si falla:** `401 admin` significa que el `ADMIN_TOKEN` no coincide; `409 limite`
significa que el administrador debe liberar un punto con
`scripts/emitir-licencia.ps1 -Accion liberar -IdOClave "LIC-..."`.

## Paso 7 · Conectar el MCP a una IA

**La IA hace:** configura el comando stdio correcto y ejecuta una herramienta real.

**El cliente hace:** autoriza el acceso a GoHighLevel cuando corresponda.

La plantilla de este repositorio utiliza `LICENCIA_CLIENTE`. El MCP completo tiene
su propio mecanismo de deteccion y opcion `--cliente`; no presupongas que admite
esa variable. Para la plantilla, un ejemplo para Codex es:

```powershell
$env:LICENCIA_CLIENTE="codex"
uvx --refresh NOMBRE-PAQUETE@latest licencia activar
```

**Criterio de salida:** la IA ve las herramientas del MCP y una accion real responde
con la licencia activa.

## Paso 8 · Entregar operacion y recuperacion

La IA deja un resumen con:

1. URL del Worker, nombre y version de PyPI.
2. Ubicacion segura de la semilla y el `ADMIN_TOKEN` (sin copiar sus valores).
3. Comandos para listar, emitir, revocar y liberar licencias.
4. El resultado de la comprobacion de salud y la prueba MCP.
5. La tabla de progreso completa.

**Mision cumplida:** el cliente controla sus cuentas, su infraestructura, su paquete,
sus licencias y sus clientes. Ningun servicio del proveedor original es necesario.
