# Entrega del código fuente del MCP

Este ZIP contiene el código fuente del MCP, su Worker de licencias, pruebas y documentación. Antes de distribuirlo, el proveedor debe comprobar la ausencia de credenciales, datos personales y configuraciones de producción. El destinatario administra sus propias cuentas, claves, base de datos y publicación.

## Qué recibes

- `src/ghlpro_licen_mcp/`: código del MCP.
- `worker/`: servidor de licencias y esquema de base de datos.
- `tests/`: pruebas del producto.
- `docs/`, `README.md`, `pyproject.toml`: documentación y configuración del paquete.

## Cómo comenzar

1. Extrae el ZIP en una carpeta nueva. Prepara tus cuentas de Cloudflare, PyPI y GoHighLevel.
2. Sigue el [kit de instalación](https://github.com/condiegorey/kit-mcp-licencias), en especial `PLAN-DE-INSTALACION.md` y `GUIA-CODIGO-FUENTE.md`. El directorio `paquete/` del kit es una plantilla; usa el código y el Worker del ZIP para este producto.
3. Genera y guarda juntos tu semilla privada y tu clave pública. No compartas ni grabes la semilla. El MCP del ZIP usa la clave pública en base64 (`PUBLIC_KEY_B64`); el generador del kit entrega la pública en hexadecimal. Consulta la guía del kit para convertirla.
4. Crea una D1 nueva y configura su nombre e identificador en `worker/wrangler.toml`, comprobando antes que no se sobrescriban recursos existentes. Aplica `worker/schema.sql` y configura los secretos `SIGNING_KEY_HEX`, `ADMIN_TOKEN`, `COMPRAS_HMAC_SECRET` y `CLAVE_CIFRADO_KEY` en Cloudflare.
5. Despliega el Worker, verifica su salud y comprueba también la conexión autenticada a D1. Configura su URL en `src/ghlpro_licen_mcp/licencia/cliente.py` y la clave pública en `licencia/firma.py`.
6. Elige nombre, versión y comando del paquete. Revisa `pyproject.toml`, metadatos, comandos mostrados y rutas de datos; cambiar solo `name` no actualiza necesariamente todos los comandos. Construye y prueba la activación antes de publicar en PyPI.
7. Emite la licencia real, instálala en una IA y verifica una herramienta del MCP. La activación de prueba puede crear registros en tu base; identifica esos registros.

## Protección y recuperación

Guarda los secretos fuera de Git y haz una copia segura. Archivos `.env` son texto visible para quien pueda acceder a ellos y pueden sincronizarse en carpetas de nube. La semilla del Worker y la clave pública del paquete deben corresponder al mismo par. No generes una semilla nueva para corregir un error de verificación sin revisar las consecuencias para clientes existentes.

El MCP verifica sus tokens sin conexión. Revocar una licencia o liberar un punto no desactiva inmediatamente un token permanente ya emitido. La ruta `/v1/salud` confirma que el Worker responde, pero no prueba por sí sola D1 ni los secretos.

## Condiciones de uso

El proveedor debe adjuntar aquí las condiciones de licencia y soporte efectivamente acordadas con el cliente. Este modelo no sustituye esas condiciones ni verifica los derechos sobre el código.
