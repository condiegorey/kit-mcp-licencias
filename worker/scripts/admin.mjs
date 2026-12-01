#!/usr/bin/env node
// CLI de administración del servidor de licencias (GHL Pro MCP).
//
// La URL y el token van SIEMPRE por variables de entorno, nunca por argumento:
// un argumento acaba en el historial del shell.
//
//   LICEN_URL     https://ghlpro-licen.TU-SUBDOMINIO.workers.dev
//   ADMIN_TOKEN   el mismo valor de "wrangler secret put ADMIN_TOKEN"
//
// Uso:
//   node scripts/admin.mjs emitir --email cliente@ejemplo.com [--nombre Ana] [--notas "..." ] [--max 3] [--dias 3 | --prueba]
//   node scripts/admin.mjs listar
//   node scripts/admin.mjs buscar --email cliente@ejemplo.com
//   node scripts/admin.mjs liberar --id <licencia_id> [--huella <huella>]
//   node scripts/admin.mjs liberar --clave GHLP-XXXX-XXXX-XXXX-XXXX [--huella <huella>]
//   node scripts/admin.mjs revocar --id <licencia_id>
//   node scripts/admin.mjs estadisticas
//
// Sale con código 1 si el servidor responde error y con 2 si falta un argumento.

const AYUDA = [
  "Uso:",
  "  node scripts/admin.mjs emitir --email cliente@ejemplo.com [--nombre Ana] [--notas \"...\"] [--max 3] [--dias 3 | --prueba]",
  "  node scripts/admin.mjs listar",
  "  node scripts/admin.mjs buscar --email cliente@ejemplo.com",
  "  node scripts/admin.mjs liberar --id <licencia_id> [--huella <huella>]",
  "  node scripts/admin.mjs liberar --clave GHLP-XXXX-XXXX-XXXX-XXXX [--huella <huella>]",
  "  node scripts/admin.mjs revocar --id <licencia_id>",
  "  node scripts/admin.mjs estadisticas",
  "",
  "--dias N     licencia de prueba de N días (0 = permanente, por defecto)",
  "--prueba     atajo de --dias 3",
  "",
  "Variables de entorno obligatorias:",
  "  LICEN_URL     URL del Worker, sin barra final",
  "  ADMIN_TOKEN   token de administración",
].join("\n");

function leerOpciones(argv) {
  const opciones = {};
  for (let i = 0; i < argv.length; i += 1) {
    const actual = argv[i];
    if (typeof actual !== "string" || !actual.startsWith("--")) continue;
    const nombre = actual.slice(2);
    const siguiente = argv[i + 1];
    if (siguiente === undefined || (typeof siguiente === "string" && siguiente.startsWith("--"))) {
      opciones[nombre] = true;
    } else {
      opciones[nombre] = siguiente;
      i += 1;
    }
  }
  return opciones;
}

function texto(opciones, nombre) {
  const valor = opciones[nombre];
  if (valor === undefined) return undefined;
  if (typeof valor !== "string" || valor.trim() === "") {
    console.error("--" + nombre + " necesita un valor.");
    process.exit(2);
  }
  return valor.trim();
}

function exigirTexto(opciones, nombre) {
  const valor = texto(opciones, nombre);
  if (valor === undefined) {
    console.error("Falta --" + nombre + ".");
    console.error(AYUDA);
    process.exit(2);
  }
  return valor;
}

function maximo(valor) {
  if (valor === undefined) return undefined;
  const numero = Number(valor);
  if (!Number.isSafeInteger(numero) || numero < 1 || numero > 100) {
    console.error("--max debe ser un entero entre 1 y 100.");
    process.exit(2);
  }
  return numero;
}

function diasDePrueba(opciones) {
  const crudo = texto(opciones, "dias");
  if (crudo !== undefined) {
    const numero = Number(crudo);
    if (!Number.isSafeInteger(numero) || numero < 0 || numero > 365) {
      console.error("--dias debe ser un entero entre 0 y 365 (0 = permanente).");
      process.exit(2);
    }
    return numero;
  }
  if (opciones.prueba) return 3;
  return undefined;
}

const urlBase = (process.env.LICEN_URL || "").replace(/\/+$/, "");
const tokenAdmin = process.env.ADMIN_TOKEN || "";
const [comando, ...resto] = process.argv.slice(2);

if (!comando || comando === "ayuda" || comando === "--help" || comando === "-h") {
  console.log(AYUDA);
  process.exit(0);
}

if (!urlBase || !tokenAdmin) {
  console.error("Faltan LICEN_URL o ADMIN_TOKEN en el entorno.");
  console.error("Ejemplo (PowerShell):");
  console.error('  $env:LICEN_URL="https://ghlpro-licen.TU-SUBDOMINIO.workers.dev"');
  console.error('  $env:ADMIN_TOKEN="..."');
  process.exit(2);
}

const opciones = leerOpciones(resto);
let metodo = "POST";
let ruta = "";
let cuerpo;

switch (comando) {
  case "emitir": {
    ruta = "/v1/admin/emitir";
    cuerpo = {};
    const email = texto(opciones, "email");
    const nombre = texto(opciones, "nombre");
    const notas = texto(opciones, "notas");
    const limite = maximo(texto(opciones, "max"));
    const dias = diasDePrueba(opciones);
    if (email !== undefined) cuerpo.email = email;
    if (nombre !== undefined) cuerpo.nombre = nombre;
    if (notas !== undefined) cuerpo.notas = notas;
    if (limite !== undefined) cuerpo.max = limite;
    if (dias !== undefined) cuerpo.dias = dias;
    break;
  }
  case "listar": {
    metodo = "GET";
    ruta = "/v1/admin/licencias";
    break;
  }
  case "buscar": {
    ruta = "/v1/admin/buscar";
    cuerpo = { email: exigirTexto(opciones, "email") };
    break;
  }
  case "liberar": {
    ruta = "/v1/admin/liberar";
    const referencia = texto(opciones, "id") ?? texto(opciones, "clave");
    if (referencia === undefined) {
      console.error("Falta --id o --clave.");
      console.error(AYUDA);
      process.exit(2);
    }
    cuerpo = { id_o_clave: referencia };
    const huella = texto(opciones, "huella");
    if (huella !== undefined) cuerpo.huella = huella;
    break;
  }
  case "revocar": {
    ruta = "/v1/admin/revocar";
    const referencia = texto(opciones, "id") ?? texto(opciones, "clave");
    if (referencia === undefined) {
      console.error("Falta --id o --clave.");
      console.error(AYUDA);
      process.exit(2);
    }
    cuerpo = { id_o_clave: referencia };
    break;
  }
  case "estadisticas": {
    ruta = "/v1/admin/estadisticas";
    cuerpo = {};
    break;
  }
  default: {
    console.error("Comando desconocido: " + comando);
    console.error(AYUDA);
    process.exit(2);
  }
}

const peticion = {
  method: metodo,
  headers: { authorization: "Bearer " + tokenAdmin },
};
if (cuerpo !== undefined) {
  peticion.headers["content-type"] = "application/json";
  peticion.body = JSON.stringify(cuerpo);
}

let respuesta;
try {
  respuesta = await fetch(urlBase + ruta, peticion);
} catch (error) {
  const motivo = error instanceof Error ? error.message : String(error);
  console.error("No se pudo conectar con " + urlBase + ": " + motivo);
  process.exit(1);
}

const textoRespuesta = await respuesta.text();
let datos = textoRespuesta;
try {
  datos = JSON.parse(textoRespuesta);
} catch {
  // Se imprime tal cual si no es JSON.
}
console.log(JSON.stringify(datos, null, 2));
if (!respuesta.ok) process.exit(1);
