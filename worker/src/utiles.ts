// Utilidades compartidas: codificación, hashes, respuestas y claves de licencia.
//
// Solo WebCrypto (crypto.subtle, getRandomValues, atob/btoa): está en Cloudflare
// Workers y en Node 20+. El paquete Python repite el mismo contrato; ver README.

const ALFABETO_CLAVE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 símbolos, sin 0, 1, I ni O
const LARGO_CLAVE = 16; // 16 x 5 bits = 80 bits de entropía

// WebCrypto exige ArrayBuffer (no ArrayBufferLike): los helpers devuelven ese tipo.
export type Bytes = Uint8Array<ArrayBuffer>;

export function textoABytes(texto: string): Bytes {
  return new TextEncoder().encode(texto);
}

export function bytesATexto(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

export function bytesAHex(bytes: Uint8Array): string {
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

export function hexABytes(hex: string): Bytes {
  const limpio = hex.trim().toLowerCase();
  if (limpio.length % 2 !== 0 || !/^[0-9a-f]*$/.test(limpio)) {
    throw new Error("hex invalido");
  }
  const bytes = new Uint8Array(limpio.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(limpio.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function bytesAB64url(bytes: Uint8Array): string {
  let binario = "";
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlABytes(texto: string): Bytes {
  if (!/^[A-Za-z0-9_-]*$/.test(texto)) throw new Error("base64url invalido");
  if (texto.length % 4 === 1) throw new Error("base64url invalido");
  const base64 = texto.replace(/-/g, "+").replace(/_/g, "/");
  const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
  const binario = atob(base64 + relleno);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

export async function sha256Hex(texto: string): Promise<string> {
  const resumen = await crypto.subtle.digest("SHA-256", textoABytes(texto));
  return bytesAHex(new Uint8Array(resumen));
}

export async function hmacSha256Hex(secreto: string, mensaje: Bytes): Promise<string> {
  const clave = await crypto.subtle.importKey(
    "raw",
    textoABytes(secreto),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const firma = await crypto.subtle.sign("HMAC", clave, mensaje);
  return bytesAHex(new Uint8Array(firma));
}

// Comparación en tiempo constante (no corta al primer byte distinto).
export function comparacionConstante(a: string, b: string): boolean {
  const bytesA = textoABytes(a);
  const bytesB = textoABytes(b);
  const largo = Math.max(bytesA.length, bytesB.length);
  let diferencia = bytesA.length ^ bytesB.length;
  for (let i = 0; i < largo; i += 1) {
    diferencia |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diferencia === 0;
}

// Normaliza la clave para compararla: minúsculas y fuera todo lo que no sea [a-z0-9].
// OJO: el prefijo "ghlp" SE QUEDA dentro del hash. Python tiene que hacer lo mismo.
export function normalizarClave(clave: string): string {
  return clave.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export async function hashClave(clave: string): Promise<string> {
  return sha256Hex(normalizarClave(clave));
}

export function generarClave(): string {
  const bytes = new Uint8Array(LARGO_CLAVE);
  crypto.getRandomValues(bytes);
  let cuerpo = "";
  for (const byte of bytes) cuerpo += ALFABETO_CLAVE[byte & 31];
  const grupos: string[] = [];
  for (let i = 0; i < LARGO_CLAVE; i += 4) grupos.push(cuerpo.slice(i, i + 4));
  return "GHLP-" + grupos.join("-");
}

export function json(datos: unknown, estado = 200): Response {
  return new Response(JSON.stringify(datos), {
    status: estado,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export function errorJson(error: string, estado: number, extra?: Record<string, unknown>): Response {
  return json({ ok: false, error, ...(extra ?? {}) }, estado);
}

export function ahoraSeg(): number {
  return Math.floor(Date.now() / 1000);
}

// String limpio y recortado; null si no es string o queda vacío.
export function recortar(valor: unknown, maximo: number): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim().slice(0, maximo);
  return limpio === "" ? null : limpio;
}

// Entero dentro de rango; null si no es válido. Si viene vacío, devuelve el defecto.
export function entero(
  valor: unknown,
  defecto: number,
  minimo = 1,
  maximo = 100,
): number | null {
  if (valor === undefined || valor === null || valor === "") return defecto;
  let numero: number;
  if (typeof valor === "number") numero = valor;
  else if (typeof valor === "string") numero = Number(valor.trim());
  else return null;
  if (!Number.isSafeInteger(numero) || numero < minimo || numero > maximo) return null;
  return numero;
}

export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export type LecturaCuerpo =
  | { ok: true; valor: Record<string, unknown> }
  | { ok: false };

export async function leerJson(request: Request, maxBytes = 8192): Promise<LecturaCuerpo> {
  const declarado = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declarado) && declarado > maxBytes) return { ok: false };
  let crudo: string;
  try {
    crudo = await request.text();
  } catch {
    return { ok: false };
  }
  if (crudo.length > maxBytes) return { ok: false };
  if (crudo.trim() === "") return { ok: true, valor: {} };
  try {
    const valor: unknown = JSON.parse(crudo);
    if (typeof valor !== "object" || valor === null || Array.isArray(valor)) return { ok: false };
    return { ok: true, valor: valor as Record<string, unknown> };
  } catch {
    return { ok: false };
  }
}

// La IP NUNCA se guarda en claro: solo sha256(ip + COMPRAS_HMAC_SECRET).
export async function ipHashDe(
  request: Request,
  secreto: string | undefined,
): Promise<string | null> {
  if (!secreto) return null;
  const cabecera =
    request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for");
  if (!cabecera) return null;
  const ip = (cabecera.split(",")[0] ?? "").trim();
  if (!ip) return null;
  return sha256Hex(ip + secreto);
}
