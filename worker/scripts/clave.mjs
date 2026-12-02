#!/usr/bin/env node
// Genera el par Ed25519 del servidor de licencias. NO escribe nada a disco.
//
// Uso:
//   node scripts/clave.mjs
//
// Salida:
//   SIGNING_KEY_HEX  -> se pega en "wrangler secret put SIGNING_KEY_HEX"
//   PUBLIC_KEY_B64   -> se pega en la constante del paquete Python
//
// La semilla privada NO se guarda en el repositorio ni en ningún archivo: se pega
// directamente en el prompt de "wrangler secret put", que no la deja en el historial.

import { randomBytes } from "node:crypto";
import * as ed from "@noble/ed25519";

const semilla = new Uint8Array(randomBytes(32));
const publica = await ed.getPublicKeyAsync(semilla);

const mensaje = new TextEncoder().encode("licencias:sanity");
const firma = await ed.signAsync(mensaje, semilla);
if (!(await ed.verifyAsync(firma, mensaje, publica))) {
  console.error("ERROR: el par generado no firma/verifica. NO lo uses.");
  process.exit(1);
}

const semillaHex = Buffer.from(semilla).toString("hex");
const publicaBase64 = Buffer.from(publica).toString("base64");
const publicaBase64url = Buffer.from(publica).toString("base64url");
const publicaHex = Buffer.from(publica).toString("hex");

console.log("");
console.log("Par Ed25519 generado. No se ha escrito nada a disco.");
console.log("");
console.log("1) SEMILLA PRIVADA (secreto). Cárgala así:");
console.log("     wrangler secret put SIGNING_KEY_HEX");
console.log("   y pega esta línea cuando la pida:");
console.log("");
console.log("SIGNING_KEY_HEX=" + semillaHex);
console.log("");
console.log("2) CLAVE PÚBLICA. Usa el formato que pida tu paquete Python:");
console.log("");
console.log('CLAVE_PUBLICA_HEX = "' + publicaHex + '"  (plantilla paquete/)');
console.log('PUBLIC_KEY_B64 = "' + publicaBase64 + '"  (MCP completo entregado)');
console.log("");
console.log("   La misma clave en base64url, por si el paquete Python la usa así:");
console.log('PUBLIC_KEY_B64URL = "' + publicaBase64url + '"');
console.log('PUBLIC_KEY_HEX = "' + publicaHex + '"');
console.log("");
console.log("3) Comprobación interna: firma y verificación de prueba -> OK");
console.log("");
console.log("Guarda la semilla en un gestor de contraseñas y no la subas al repositorio.");
console.log("Si se pierde, no se pueden volver a emitir tokens con la misma clave pública.");
