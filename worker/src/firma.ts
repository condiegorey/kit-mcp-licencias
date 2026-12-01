// Firma Ed25519 de los tokens de licencia.
//
// Formato del token (contrato fijo con el paquete Python):
//
//   v1.<payloadB64url>.<firmaB64url>
//
// - base64url SIN relleno "=".
// - La firma se calcula sobre los BYTES ASCII del payloadB64url, no sobre el JSON.
// - Payload JSON exacto, con las claves EN ESTE ORDEN y sin espacios:
//
//   {"v":2,"kid":"k1","lic":"<licencia_id>","pi":"<punto_id>","h":"<huella>",
//    "c":"<cliente>","os":"<so>","m":<max>,"i":<epoch_s>,"x":0}
//
// - x = 0 significa PERMANENTE: sin caducidad. x > 0 es el epoch en que caduca
//   una licencia de prueba (3 días, o los que se hayan emitido).

import * as ed from "@noble/ed25519";
import { b64urlABytes, bytesAB64url, bytesATexto, textoABytes } from "./utiles.ts";

export const KID = "k1";
export const VERSION_PAYLOAD = 2;
export const VERSION_TOKEN = "v1";
export const LARGO_FIRMA = 64;
export const LARGO_MAX_PAYLOAD = 4096;

export interface DatosPayload {
  lic: string;
  pi: string;
  h: string;
  c: string;
  os: string;
  m: number;
  i: number;
  // 0 = permanente; > 0 = epoch de caducidad (licencia de prueba).
  x?: number;
}

export interface PayloadToken extends DatosPayload {
  v: number;
  kid: string;
  x: number;
}

export function construirPayload(datos: DatosPayload): string {
  // JSON.stringify respeta el orden de inserción: no reordenar estas claves.
  return JSON.stringify({
    v: VERSION_PAYLOAD,
    kid: KID,
    lic: datos.lic,
    pi: datos.pi,
    h: datos.h,
    c: datos.c,
    os: datos.os,
    m: datos.m,
    i: datos.i,
    x: datos.x ?? 0,
  });
}

export async function firmarToken(semilla: Uint8Array, datos: DatosPayload): Promise<string> {
  if (semilla.length !== 32) throw new Error("la semilla Ed25519 debe ser de 32 bytes");
  const payload = construirPayload(datos);
  const payloadB64 = bytesAB64url(textoABytes(payload));
  const firma = await ed.signAsync(textoABytes(payloadB64), semilla);
  return VERSION_TOKEN + "." + payloadB64 + "." + bytesAB64url(firma);
}

export interface OpcionesVerificacion {
  huella?: string;
  licencia?: string;
}

// Devuelve el payload si la firma es válida; null en cualquier otro caso.
// Es la misma comprobación que hace el paquete Python, por si hay que depurar.
export async function verificarToken(
  clavePublica: Uint8Array,
  token: string,
  opciones: OpcionesVerificacion = {},
): Promise<PayloadToken | null> {
  try {
    if (typeof token !== "string") return null;
    if (token.length > LARGO_MAX_PAYLOAD * 2) return null;
    const partes = token.split(".");
    if (partes.length !== 3) return null;
    const version = partes[0];
    const payloadB64 = partes[1] ?? "";
    const firmaB64 = partes[2] ?? "";
    if (version !== VERSION_TOKEN || payloadB64 === "" || firmaB64 === "") return null;
    if (payloadB64.includes("=") || firmaB64.includes("=")) return null;

    const firma = b64urlABytes(firmaB64);
    if (firma.length !== LARGO_FIRMA) return null;

    const bytesPayload = b64urlABytes(payloadB64);
    if (bytesPayload.length === 0 || bytesPayload.length > LARGO_MAX_PAYLOAD) return null;

    const valida = await ed.verifyAsync(firma, textoABytes(payloadB64), clavePublica);
    if (!valida) return null;

    const payload: unknown = JSON.parse(bytesATexto(bytesPayload));
    if (!esPayloadToken(payload)) return null;
    if (opciones.huella !== undefined && payload.h !== opciones.huella) return null;
    if (opciones.licencia !== undefined && payload.lic !== opciones.licencia) return null;
    return payload;
  } catch {
    return null;
  }
}

export function esPermanente(payload: PayloadToken): boolean {
  return payload.x === 0;
}

function esPayloadToken(valor: unknown): valor is PayloadToken {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) return false;
  const p = valor as Record<string, unknown>;
  return (
    p.v === VERSION_PAYLOAD &&
    p.kid === KID &&
    typeof p.lic === "string" &&
    p.lic.length > 0 &&
    p.lic.length <= 200 &&
    typeof p.pi === "string" &&
    p.pi.length > 0 &&
    p.pi.length <= 200 &&
    typeof p.h === "string" &&
    p.h.length > 0 &&
    p.h.length <= 200 &&
    typeof p.c === "string" &&
    p.c.length <= 200 &&
    typeof p.os === "string" &&
    p.os.length <= 100 &&
    Number.isSafeInteger(p.m) &&
    (p.m as number) >= 1 &&
    Number.isSafeInteger(p.i) &&
    (p.i as number) > 0 &&
    Number.isSafeInteger(p.x) &&
    (p.x as number) >= 0
  );
}
