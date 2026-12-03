# Instalar un MCP entregado como código fuente

Esta guía complementa `PLAN-DE-INSTALACION.md`. El ZIP del producto es la fuente del MCP; `paquete/` y `worker/` del kit son ejemplos. Usa el Worker incluido en el ZIP cuando el producto lo traiga y verifica sus instrucciones y contratos. No copies credenciales de otra instalación.

## 1. Preparar el equipo y las cuentas

Abre PowerShell en Windows o Terminal en macOS. Comprueba `python --version` (en Mac, `python3 --version`), `node --version`, `uv --version` y `npx wrangler --version`. El plan pide Python 3.10+ y Node 20+. Si alguna herramienta falla, resuelve el error antes de continuar. `npx` puede descargar Wrangler si no está disponible.

Inicia sesión en tus propias cuentas de Cloudflare y PyPI y comprueba que tienes acceso autorizado a GoHighLevel. Elige el nombre y la versión del paquete con su propietario. La disponibilidad de un nombre en PyPI solo se confirma al publicar.

Extrae el ZIP en una carpeta nueva. Identifica su `pyproject.toml`, `src/`, `worker/` y guía de entrega. En los comandos siguientes, entra primero en la carpeta indicada. La ruta Mac se presenta como orientación y requiere una prueba real en macOS.

## 2. Generar las claves

La **semilla privada** permite firmar licencias; la **clave pública** permite verificarlas. Deben proceder de la misma generación. El comando sin opciones imprime las dos y **no las guarda automáticamente**: no compartas ni grabes la semilla.

Para guardar ambas sin mostrarlas, desde la raíz del kit, crea primero una carpeta privada y existente fuera del repositorio y ejecuta:

```powershell
python scripts/generar-claves-licencia.py --directorio "C:\ruta\privada\licencias"
```

En Mac: `python3 scripts/generar-claves-licencia.py --directorio /ruta/privada/licencias`. Sustituye la ruta por una real. El programa no sobrescribe archivos. El directorio debe protegerse con los permisos del sistema; en Windows, la privacidad depende de sus permisos de acceso. Los archivos son texto visible para quien pueda leerlos y pueden sincronizarse si están en OneDrive u otra nube. Guarda un respaldo seguro de la semilla. La clave pública no es secreta.

Si el producto usa `PUBLIC_KEY_B64`, convierte la **pública**, no la semilla, de hexadecimal a base64. La plantilla usa `CLAVE_PUBLICA_HEX`. No regeneres la semilla cuando haya clientes activos sin un plan de migración: la clave pública distribuida y los tokens ya emitidos dependen de ella.

## 3. Configurar Cloudflare

Desde `worker/` del producto: `npm install`, `npx wrangler login`, y comprueba la cuenta con `npx wrangler whoami`. Revisa `npx wrangler d1 list` y el nombre del Worker configurado antes de crear o desplegar. **No reutilices ni sobrescribas recursos existentes sin autorización.**

Para una base nueva y un nombre libre, ejecuta una sola vez `npx wrangler d1 create NOMBRE`, copia el `database_id` devuelto y actualiza `database_name` y `database_id` en `wrangler.toml`, conservando el `binding` que espera el código. Luego aplica el esquema de ese producto:

```powershell
npx wrangler d1 execute NOMBRE --remote --file schema.sql
```

Si la base ya existe, inspecciona primero sus tablas y migraciones; no vuelvas a crearla ni a aplicar migraciones a ciegas. Comprueba que el nombre del Worker no pertenezca a otro despliegue. Configura `SIGNING_KEY_HEX`, `ADMIN_TOKEN`, `COMPRAS_HMAC_SECRET` y `CLAVE_CIFRADO_KEY` como secretos de Cloudflare siguiendo el README del Worker; nunca los pegues en el chat o en `wrangler.toml`. Conserva copias seguras: cambiar la semilla invalida la confianza en tokens existentes y cambiar la clave de cifrado puede impedir recuperar compras previas.

Despliega con `npx wrangler deploy` y guarda la URL. Comprueba `URL/v1/salud`; `ok: true` solo demuestra que responde, no que D1 o los secretos funcionen. Verifica además, sin exponer el token, una lectura administrativa autenticada y la conexión a D1.

## 4. Personalizar y probar el producto

Configura en el producto real la URL del Worker, la clave pública en el formato requerido y el nombre, versión y comando elegidos. Revisa también metadatos de versión, comandos visibles, configuraciones para IA y rutas de datos, para que la nueva instalación no lea datos de otro producto. No sustituyas textos ciegamente en constantes criptográficas o rutas existentes sin evaluar compatibilidad y migración.

Ejecuta las pruebas incluidas, construye el paquete localmente e instálalo en un entorno aislado. Emite una licencia temporal de prueba, activa un cliente aislado y verifica que el token se valida y se reclama un punto. Es una operación real: crea una licencia de prueba en tu D1; identifícala como tal y no muestres su clave. La activación sin `--cliente` puede limitarse a guardar la clave; sigue la CLI del producto. No presupongas que ambas variantes del kit funcionan igual.

## 5. Publicar y verificar

Antes de publicar, confirma nombre, versión y cuenta PyPI. La primera publicación de un proyecto nuevo puede necesitar un token de cuenta, pues aún no existe un proyecto al que limitarlo. Tras crear el proyecto, usa un token restringido al proyecto y revoca el de alcance amplio cuando ya no se necesite. Introduce el token localmente sin mostrarlo en grabaciones, chat ni historial.

Ejecuta `uv build` y `uv publish` desde la raíz del producto. Una versión publicada no se puede sobrescribir: si hay que corregirla, usa una versión nueva. Verifica desde un entorno limpio `uvx --refresh NOMBRE@VERSION --version` y, si existe, `--help`.

## 6. Entregar y operar

Emite la licencia real con las herramientas de administración del Worker. Entrega la clave al cliente por un canal seguro; las licencias emitidas manualmente pueden no ser recuperables. El cliente activa su licencia, configura GoHighLevel, añade el comando MCP a su IA y ejecuta una herramienta real. Registra URL, nombre y versión del paquete, ubicación segura de secretos y resultado de la prueba, sin registrar valores secretos.

**Límite del diseño:** la comprobación es offline. Revocar una licencia o liberar un punto impide nuevas activaciones, pero no apaga de inmediato tokens permanentes ya emitidos; liberar un punto puede permitir más instalaciones activas que puntos registrados. Valora este comportamiento antes de vender el producto.
