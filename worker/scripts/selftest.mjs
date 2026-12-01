#!/usr/bin/env node
// Prueba sin red del contrato de los tokens de licencia.
//
// Importa el firma.ts REAL del Worker (Node 22+ ejecuta TypeScript directamente),
// así que verifica el mismo código que se despliega: formato, firma, huella y x=0.
//
// Uso: node scripts/selftest.mjs

import * as ed from "@noble/ed25519";
import {
  construirPayload,
  esPermanente,
  firmarToken,
  verificarToken,
} from "../src/firma.ts";
import { b64urlABytes, bytesATexto, textoABytes } from "../src/utiles.ts";
import { restantes, tipoDe, venceDe } from "../src/vigencia.ts";

let comprobaciones = 0;
const fallos = [];

function comprobar(condicion, descripcion) {
  comprobaciones += 1;
  if (condicion) {
    console.log("ok " + String(comprobaciones).padStart(2, "0") + " - " + descripcion);
  } else {
    fallos.push(descripcion);
    console.error("FALLO " + comprobaciones + " - " + descripcion);
  }
}

const { secretKey, publicKey } = await ed.keygenAsync();

const huellaA = "a".repeat(64);
const huellaB = "b".repeat(64);
const datos = {
  lic: "lic-0001",
  pi: "punto-0001",
  h: huellaA,
  c: "claude",
  os: "win32",
  m: 3,
  i: 1700000000,
};

const payloadEsperado =
  '{"v":2,"kid":"k1","lic":"lic-0001","pi":"punto-0001","h":"' +
  huellaA +
  '","c":"claude","os":"win32","m":3,"i":1700000000,"x":0}';

comprobar(
  construirPayload(datos) === payloadEsperado,
  "payload JSON exacto: claves en orden, sin espacios y x=0",
);

const token = await firmarToken(secretKey, datos);
const partes = token.split(".");

comprobar(partes.length === 3 && partes[0] === "v1", 'formato "v1.payload.firma"');
comprobar(!token.includes("="), "base64url sin relleno '='");
comprobar(b64urlABytes(partes[1]).length > 0, "el payload decodifica");
comprobar(
  bytesATexto(b64urlABytes(partes[1])) === payloadEsperado,
  "el payload del token es el JSON esperado",
);
comprobar(b64urlABytes(partes[2]).length === 64, "la firma son 64 bytes");

const verificado = await verificarToken(publicKey, token);
comprobar(
  verificado !== null && verificado.lic === "lic-0001" && verificado.pi === "punto-0001",
  "token válido verificado",
);
comprobar(verificado !== null && verificado.h === huellaA, "la huella viaja en el token");
comprobar(
  (await verificarToken(publicKey, token, { huella: huellaB })) === null,
  "otra huella invalida el token",
);
comprobar(
  (await verificarToken(publicKey, token, { huella: huellaA })) !== null,
  "la huella correcta lo valida",
);
comprobar(
  (await verificarToken(publicKey, token, { licencia: "otra" })) === null,
  "otra licencia invalida el token",
);
comprobar(
  verificado !== null && verificado.x === 0 && esPermanente(verificado),
  "x=0 se lee como PERMANENTE",
);

// --- Licencia de prueba: mismo formato, x > 0 ---
const vencePrueba = 1700000000 + 3 * 86400;
const datosPrueba = { ...datos, x: vencePrueba };
const payloadPrueba = construirPayload(datosPrueba);
comprobar(
  payloadPrueba.endsWith('"i":1700000000,"x":' + vencePrueba + "}"),
  "el payload de prueba lleva x con la fecha de caducidad",
);
const tokenPrueba = await firmarToken(secretKey, datosPrueba);
const verificadoPrueba = await verificarToken(publicKey, tokenPrueba);
comprobar(
  verificadoPrueba !== null && verificadoPrueba.x === vencePrueba,
  "el token de prueba viaja con su caducidad",
);
comprobar(
  verificadoPrueba !== null && !esPermanente(verificadoPrueba),
  "x>0 NO se lee como permanente",
);
comprobar(tipoDe(0) === "permanente" && tipoDe(3) === "prueba", "tipoDe distingue permanente y prueba");
comprobar(
  venceDe({ dias_vigencia: 3, trial_inicio: 1000 }) === 1000 + 3 * 86400,
  "venceDe suma los días al primer uso",
);
comprobar(venceDe({ dias_vigencia: 0, trial_inicio: null }) === null, "permanente no tiene vencimiento");
comprobar(venceDe({ dias_vigencia: 3, trial_inicio: null }) === null, "prueba sin activar aún no vence");
comprobar(
  restantes(vencePrueba, 1700000000) === 3 && restantes(vencePrueba, vencePrueba) === 0,
  "restantes cuenta 3 días al inicio y 0 al caducar",
);

const tokenRepetido = await firmarToken(secretKey, datos);
comprobar(tokenRepetido === token, "la firma Ed25519 es determinista");

const otraClave = await ed.keygenAsync();
comprobar(
  (await verificarToken(otraClave.publicKey, token)) === null,
  "otra clave pública no valida el token",
);

const firmaAlterada = (partes[2].charAt(0) === "A" ? "B" : "A") + partes[2].slice(1);
comprobar(
  (await verificarToken(publicKey, "v1." + partes[1] + "." + firmaAlterada)) === null,
  "firma alterada rechazada",
);

const payloadAlterado = (partes[1].charAt(0) === "A" ? "B" : "A") + partes[1].slice(1);
comprobar(
  (await verificarToken(publicKey, "v1." + payloadAlterado + "." + partes[2])) === null,
  "payload alterado rechazado",
);

comprobar((await verificarToken(publicKey, "")) === null, "token vacío rechazado");
comprobar((await verificarToken(publicKey, "v1.")) === null, "token truncado rechazado");
comprobar((await verificarToken(publicKey, token + "=")) === null, "relleno '=' rechazado");
comprobar(
  (await verificarToken(publicKey, token.replace("v1.", "v2."))) === null,
  "versión de token desconocida rechazada",
);
comprobar(
  (await verificarToken(publicKey, token + ".extra")) === null,
  "partes de más rechazadas",
);
comprobar(
  textoABytes(construirPayload(datos)).length > 0,
  "el payload se puede codificar a bytes",
);

console.log("");
if (fallos.length > 0) {
  console.error("SELFTEST FALLIDO: " + fallos.length + " de " + comprobaciones + " comprobaciones.");
  process.exit(1);
}
console.log("SELFTEST OK (" + comprobaciones + " comprobaciones)");
