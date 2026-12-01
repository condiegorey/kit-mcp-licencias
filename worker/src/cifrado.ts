// Cifrado de la clave de licencia (AES-256-GCM) para la idempotencia de /v1/compras.
//
// La clave en claro NO se guarda nunca: en la base solo está su sha256 (para
// comparar) y esta versión cifrada (para poder devolver la MISMA clave cuando la
// tienda reintente una compra). Formato guardado: "v1.<iv b64url>.<cifrado b64url>".

import { b64urlABytes, bytesAB64url, bytesATexto, hexABytes, textoABytes } from "./utiles.ts";

const DATOS_ADICIONALES = textoABytes("ghlpro-licen:v1");

async function importarClave(claveHex32: string, usos: KeyUsage[]): Promise<CryptoKey> {
  const bytes = hexABytes(claveHex32);
  if (bytes.length !== 32) {
    throw new Error("CLAVE_CIFRADO_KEY debe ser de 32 bytes (64 caracteres hex)");
  }
  return crypto.subtle.importKey("raw", bytes, { name: "AES-GCM" }, false, usos);
}

export async function cifrarClave(claveHex32: string, texto: string): Promise<string> {
  const clave = await importarClave(claveHex32, ["encrypt"]);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const cifrado = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: DATOS_ADICIONALES },
    clave,
    textoABytes(texto),
  );
  return "v1." + bytesAB64url(iv) + "." + bytesAB64url(new Uint8Array(cifrado));
}

export async function descifrarClave(claveHex32: string, sobre: string): Promise<string> {
  const partes = sobre.split(".");
  if (partes.length !== 3 || partes[0] !== "v1") {
    throw new Error("formato de clave cifrada desconocido");
  }
  const iv = b64urlABytes(partes[1] ?? "");
  const datos = b64urlABytes(partes[2] ?? "");
  if (iv.length !== 12 || datos.length === 0) {
    throw new Error("clave cifrada corrupta");
  }
  const clave = await importarClave(claveHex32, ["decrypt"]);
  const claro = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: DATOS_ADICIONALES },
    clave,
    datos,
  );
  return bytesATexto(new Uint8Array(claro));
}
