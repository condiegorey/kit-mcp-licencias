// Genera el ADMIN_TOKEN del servidor de licencias.
//
// POR QUÉ EXISTE
// ==============
// El token de administración lo inventamos nosotros, no lo da Cloudflare. Y un secreto de
// Cloudflare NO se puede leer de vuelta: si no se guarda al crearlo, se pierde. Este script
// lo genera, lo deja en un archivo fuera del repositorio y **no lo imprime**, para que no
// acabe en la pantalla ni en el historial de la conversación.
//
// Uso:  node scripts/token-admin.mjs
//       Get-Content "<la ruta que imprime>" | wrangler secret put ADMIN_TOKEN

import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const candidatos = [
  join(homedir(), "OneDrive", "Escritorio"),
  join(homedir(), "Desktop"),
];

const carpeta = candidatos.find((ruta) => existsSync(ruta)) ?? homedir();
mkdirSync(carpeta, { recursive: true });

const destino = join(carpeta, "token-admin-licencias.txt");
const token = randomBytes(32).toString("base64url");
writeFileSync(destino, token, { encoding: "utf8" });

console.log("");
console.log("ADMIN_TOKEN nuevo generado y guardado en:");
console.log("  " + destino);
console.log("");
console.log("El valor NO se imprime a propósito. Para subirlo a Cloudflare:");
console.log('  Get-Content "' + destino + '" | wrangler secret put ADMIN_TOKEN');
console.log("");
console.log("Y para usarlo al emitir licencias, en la misma terminal:");
console.log('  $env:ADMIN_TOKEN = (Get-Content "' + destino + '" -Raw).Trim()');
console.log("");
