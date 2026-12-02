# Mini curso · Crea tu MCP propio con licencias

## Meta del curso

Al terminar, tendras un MCP con tu nombre, publicado en tu cuenta de PyPI, conectado
a tu propio Worker de Cloudflare y con un sistema de licencias que controlas tu.

Tu recibes el codigo fuente y el kit. El resultado final no depende de las cuentas,
claves ni infraestructura de quien te lo entrego.

## Como trabajar en el curso

- La IA guia, revisa, configura el codigo y diagnostica errores.
- Tu creas tus cuentas, inicias sesion, apruebas permisos y guardas tus secretos.
- No avances de modulo hasta completar su comprobacion final.

---

## Modulo 1 · Prepara tu base

**Objetivo:** dejar listo tu equipo y definir la identidad de tu producto.

### Que haces

1. Guarda el codigo fuente y este kit en una carpeta propia.
2. Identifica si usas Windows o macOS.
3. Comprueba si tienes `uv`, Node.js, Python y Wrangler.
4. Instala solamente lo que falte.
5. Elige el nombre comercial de tu MCP y su nombre tecnico para PyPI.

### Comprobacion

### Windows · PowerShell

```powershell
uv --version
node --version
python --version
npx wrangler --version
```

Si falta algo:

```powershell
winget install Python.Python.3.12
winget install OpenJS.NodeJS.LTS
winget install astral-sh.uv
```

### macOS · Terminal

```bash
uv --version
node --version
python3 --version
npx wrangler --version
```

Si falta algo y ya tienes Homebrew:

```bash
brew install python node uv
```

En macOS usa `python3` en lugar de `python`. Los comandos `node`, `uv`, `npm` y
`npx` son iguales en los dos sistemas.

**Resultado:** el equipo esta listo y ya sabes como se llamara tu MCP.

---

## Modulo 2 · Crea tus cuentas e infraestructura

**Objetivo:** que la infraestructura pertenezca al cliente desde el primer dia.

### Cuentas que creas

1. **Cloudflare:** alojara el Worker y la base de datos D1 de licencias.
2. **PyPI:** publicara el paquete instalable de tu MCP.
3. **GoHighLevel:** aportara las credenciales y datos que usaran las herramientas.

GitHub es recomendado para guardar tu copia privada del codigo, pero no es necesario
para que el MCP funcione.

### Que hace la IA y que haces tu

| La IA | Tu |
|---|---|
| Indica cada paso y valida resultados | Creas las cuentas, inicias sesion y completas MFA |
| Nunca pide secretos | Guardas contrasenas y tokens en un gestor seguro |

**Resultado:** tienes las tres cuentas propias y acceso a ellas.

---

## Modulo 3 · Monta el sistema de licencias en Cloudflare

**Objetivo:** crear el Worker y D1 antes de publicar el MCP.

### Que construyes

- Un **Worker**: el servidor que emite, revoca y administra licencias.
- Una **base D1**: guarda licencias y activaciones.
- Un par de claves: la privada firma licencias y la publica permite verificarlas.

### Orden de trabajo

1. Abrir PowerShell en Windows o Terminal en macOS.
2. Crear la base D1.
3. Guardar su identificador en la configuracion del Worker.
4. Aplicar el esquema de base de datos.
5. Generar las claves Ed25519.
6. Cargar los cuatro secretos del Worker personalmente.
7. Desplegar el Worker.
8. Probar su ruta de salud.

Los comandos de Worker (`npm`, `npx wrangler` y `node`) se usan igual en Windows y
macOS. Los scripts con extension `.ps1` son para PowerShell; en macOS usa el comando
equivalente `node worker/scripts/admin.mjs` para administrar licencias.

**Resultado:** tienes una URL propia del Worker y responde correctamente.

> La clave privada y los secretos los introduces tu directamente en Cloudflare. Nunca
> van al chat, al repositorio ni al codigo del MCP.

---

## Modulo 4 · Haz tuyo el codigo fuente

**Objetivo:** conectar el MCP entregado a tu infraestructura.

### La IA configura

1. El nombre y version del paquete.
2. La URL de tu Worker.
3. La clave publica correspondiente a tu Worker.
4. La identificacion de la IA que usara el MCP, por ejemplo Codex.
5. Las comprobaciones y pruebas del proyecto.

### Tu configuras

1. Las credenciales autorizadas de GoHighLevel.
2. La marca, el nombre comercial y las decisiones de producto.

**Resultado:** el codigo solo reconoce tu Worker, tus licencias y tus cuentas.

---

## Modulo 5 · Prueba, publica y opera

**Objetivo:** confirmar que un cliente puede instalar y usar el MCP.

### Orden de trabajo

1. Ejecutar las pruebas del MCP y del Worker.
2. Publicar una primera version en PyPI.
3. Emitir una licencia de prueba o permanente.
4. Instalar el paquete en un entorno limpio.
5. Activar la licencia.
6. Conectarlo a Codex, Claude o Cursor.
7. Ejecutar una herramienta real de GoHighLevel.

**Resultado final:** tu MCP esta publicado, tiene licencias propias y funciona con tus
cuentas. Puedes emitir, revocar y liberar licencias sin depender de terceros.

### Comprobacion de progreso por sistema operativo

| Windows | macOS |
|---|---|
| `./scripts/comprobar-progreso.ps1` | `bash scripts/comprobar-progreso.sh` |

---

## Cierre: que debes conservar

- La URL de tu Worker.
- El nombre y version publicada en PyPI.
- La semilla privada y el token de administracion, guardados fuera del repositorio.
- El procedimiento para emitir, revocar y liberar licencias.
- Una copia privada de tu codigo fuente.

Para el paso a paso tecnico y las verificaciones, continua con
[`PLAN-DE-INSTALACION.md`](./PLAN-DE-INSTALACION.md).
