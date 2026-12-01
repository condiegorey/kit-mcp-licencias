// Genera el par de firma Ed25519 del servidor de licencias y deja la SEMILLA en un archivo
// fuera del repositorio. Solo imprime la clave PÚBLICA, que no es secreta.
//
// Uso:  node scripts/clave-firma.mjs
//       Get-Content "<la ruta que imprime>" | wrangler secret put SIGNING_KEY_HEX

import * as ed from "@noble/ed25519";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const carpeta = [join(homedir(), "OneDrive", "Documents"), join(homedir(), "Documents"), homedir()]
  .find((ruta) => existsSync(ruta)) ?? homedir();
mkdirSync(carpeta, { recursive: true });

const semilla = randomBytes(32);
const derivar = ed.getPublicKeyAsync ?? ed.getPublicKey;
const publica = await derivar(semilla);

const destino = join(carpeta, "clave-firma-licencias.txt");
writeFileSync(destino, Buffer.from(semilla).toString("hex"), { encoding: "utf8" });

console.log("");
console.log("Semilla privada guardada en: " + destino);
console.log("Clave pública (esta SÍ se puede pegar):");
console.log("PUBLIC_KEY_B64=" + Buffer.from(publica).toString("base64"));
console.log("");
console.log("Para subir la privada a Cloudflare:");
console.log('  Get-Content "' + destino + '" | wrangler secret put SIGNING_KEY_HEX');
console.log("");
