// Servidor de licencias de GHL Pro MCP.
//
// Modelo: licencia de PAGO ÚNICO, permanente o de PRUEBA de 3 días. Da derecho a 3 PUNTOS.
// 1 punto = 1 instalación de IA (una app de IA en un ordenador), no un ordenador:
// Claude Code en el PC A, Codex en el PC B y DSH en el PC C son 3 puntos; las
// mismas tres IA en el mismo PC también son 3 puntos.
//
// El token es un Ed25519 firmado por este Worker y se verifica SIN CONEXIÓN en el
// paquete Python. Permanente: x = 0. Prueba: x = trial_inicio + dias*86400.
//
// Contrato HTTP: ver README.md. El paquete Python se escribe contra él.
//
// ATOMICIDAD: el alta de un punto es UNA sola sentencia INSERT ... SELECT con la
// comprobación del límite dentro, y el índice único parcial puntos_activos cierra
// la carrera de la misma huella. Dos activaciones simultáneas nunca superan max_puntos.

import { firmarToken } from "./firma.ts";
import { cifrarClave, descifrarClave } from "./cifrado.ts";
import {
  ahoraSeg,
  comparacionConstante,
  emailValido,
  entero,
  errorJson,
  generarClave,
  hashClave,
  hexABytes,
  hmacSha256Hex,
  ipHashDe,
  json,
  leerJson,
  recortar,
  textoABytes,
} from "./utiles.ts";
import type { Env, LicenciaFila, PuntoFila } from "./tipos.ts";
import { restantes, tipoDe, venceDe } from "./vigencia.ts";

const VENTANA_HMAC_SEG = 300;
const MAX_CUERPO_COMPRAS = 16384;

const COLUMNAS_LICENCIA =
  "id, clave_hash, clave_cifrada, max_puntos, dias_vigencia, trial_inicio, activa, compra_id, email, nombre, origen, notas, creada";
const COLUMNAS_PUNTO =
  "id, licencia_id, huella, cliente, so, creada, visto, liberado, liberado_ts";

const SQL_LISTADO_BASE =
  "SELECT l.id, l.email, l.nombre, l.notas, l.max_puntos, l.dias_vigencia, l.trial_inicio, l.activa, " +
  "(SELECT COUNT(*) FROM puntos p WHERE p.licencia_id = l.id AND p.liberado = 0) AS usados, " +
  "(SELECT COUNT(*) FROM puntos p WHERE p.licencia_id = l.id) AS creadas " +
  "FROM licencias l";

interface FilaListado {
  id: string;
  email: string | null;
  nombre: string | null;
  notas: string | null;
  max_puntos: number;
  dias_vigencia: number;
  trial_inicio: number | null;
  activa: number;
  usados: number;
  creadas: number;
}

interface DatosLicenciaNueva {
  max: number;
  dias: number;
  compraId: string | null;
  email: string | null;
  nombre: string | null;
  origen: string;
  notas: string | null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return manejarPeticion(request, env);
  },
};

export async function manejarPeticion(request: Request, env: Env): Promise<Response> {
  try {
    return await enrutar(request, env);
  } catch (error) {
    // Nunca se registra el cuerpo: podría llevar la clave de licencia.
    console.error("peticion fallida", error instanceof Error ? error.name : "desconocido");
    return errorJson("interno", 500);
  }
}

async function enrutar(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const ruta = normalizarRuta(url.pathname);
  const metodo = request.method.toUpperCase();

  if (ruta === "/v1/salud") {
    if (metodo === "GET" || metodo === "HEAD") return json({ ok: true, version: "2" });
    return errorJson("metodo", 405);
  }

  const manejadores: Record<string, (peticion: Request, entorno: Env) => Promise<Response>> = {
    "/v1/activar": activar,
    "/v1/liberar": liberar,
    "/v1/estado": estado,
    "/v1/compras": compras,
    "/v1/admin/emitir": adminEmitir,
    "/v1/admin/licencias": adminLicencias,
    "/v1/admin/buscar": adminBuscar,
    "/v1/admin/liberar": adminLiberar,
    "/v1/admin/revocar": adminRevocar,
    "/v1/admin/estadisticas": adminEstadisticas,
  };

  const manejador = manejadores[ruta];
  if (!manejador) return errorJson("ruta", 404);

  // /v1/admin/*: Bearer ADMIN_TOKEN, comparación en tiempo constante, siempre.
  if (ruta.startsWith("/v1/admin/")) {
    const denegado = autorizarAdmin(request, env);
    if (denegado) return denegado;
  }

  // El contrato solo expone una lectura: GET /v1/admin/licencias.
  const esLectura = ruta === "/v1/admin/licencias";
  if (esLectura) {
    if (metodo !== "GET" && metodo !== "HEAD") return errorJson("metodo", 405);
  } else if (metodo !== "POST") {
    return errorJson("metodo", 405);
  }
  return manejador(request, env);
}

function normalizarRuta(ruta: string): string {
  const limpia = ruta.replace(/\/+$/, "");
  return limpia === "" ? "/" : limpia;
}

function configurado(valor: string | undefined): valor is string {
  return typeof valor === "string" && valor.trim() !== "";
}

function autorizarAdmin(request: Request, env: Env): Response | null {
  const tokenAdmin = env.ADMIN_TOKEN;
  if (!configurado(tokenAdmin)) return errorJson("config", 500);
  const cabecera = (request.headers.get("authorization") ?? "").trim();
  const coincidencia = /^Bearer\s+(.+)$/i.exec(cabecera);
  if (!coincidencia) return errorJson("admin", 401);
  const recibido = (coincidencia[1] ?? "").trim();
  if (!comparacionConstante(recibido, tokenAdmin)) return errorJson("admin", 401);
  return null;
}

function maximoDefecto(env: Env): number {
  return entero(env.MAX_PUNTOS_DEFECTO, 3) ?? 3;
}

async function buscarLicenciaPorId(db: Env["DB"], id: string): Promise<LicenciaFila | null> {
  return db
    .prepare("SELECT " + COLUMNAS_LICENCIA + " FROM licencias WHERE id = ?")
    .bind(id)
    .first<LicenciaFila>();
}

async function buscarLicenciaPorHash(
  db: Env["DB"],
  hash: string,
): Promise<LicenciaFila | null> {
  return db
    .prepare("SELECT " + COLUMNAS_LICENCIA + " FROM licencias WHERE clave_hash = ?")
    .bind(hash)
    .first<LicenciaFila>();
}

async function buscarLicenciaPorCompra(
  db: Env["DB"],
  compraId: string,
): Promise<LicenciaFila | null> {
  return db
    .prepare("SELECT " + COLUMNAS_LICENCIA + " FROM licencias WHERE compra_id = ?")
    .bind(compraId)
    .first<LicenciaFila>();
}

async function buscarPuntoActivo(
  db: Env["DB"],
  licenciaId: string,
  huella: string,
): Promise<PuntoFila | null> {
  return db
    .prepare(
      "SELECT " + COLUMNAS_PUNTO +
        " FROM puntos WHERE licencia_id = ? AND huella = ? AND liberado = 0",
    )
    .bind(licenciaId, huella)
    .first<PuntoFila>();
}

async function listarPuntosActivos(
  db: Env["DB"],
  licenciaId: string,
): Promise<PuntoFila[]> {
  const resultado = await db
    .prepare(
      "SELECT " + COLUMNAS_PUNTO +
        " FROM puntos WHERE licencia_id = ? AND liberado = 0 ORDER BY creada ASC",
    )
    .bind(licenciaId)
    .all<PuntoFila>();
  return resultado.results ?? [];
}

function vistaPunto(punto: PuntoFila) {
  return {
    id: punto.id,
    cliente: punto.cliente ?? "",
    so: punto.so ?? "",
    creada: punto.creada,
  };
}

function vistaPuntoEstado(punto: PuntoFila) {
  return {
    id: punto.id,
    cliente: punto.cliente ?? "",
    so: punto.so ?? "",
    creada: punto.creada,
    visto: punto.visto,
  };
}

async function registrarEvento(
  db: Env["DB"],
  evento: {
    licencia_id?: string | null;
    punto_id?: string | null;
    tipo: string;
    ip_hash?: string | null;
    detalle?: Record<string, unknown> | null;
  },
): Promise<void> {
  try {
    await db
      .prepare(
        "INSERT INTO eventos (id, licencia_id, punto_id, tipo, ip_hash, ts, detalle) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        crypto.randomUUID(),
        evento.licencia_id ?? null,
        evento.punto_id ?? null,
        evento.tipo,
        evento.ip_hash ?? null,
        ahoraSeg(),
        evento.detalle == null ? null : JSON.stringify(evento.detalle),
      )
      .run();
  } catch {
    // La auditoría no puede tumbar la operación principal.
  }
}

// ---------------------------------------------------------------------------
// POST /v1/activar
// ---------------------------------------------------------------------------

// Fija el inicio de una licencia de prueba en su PRIMER uso. La sentencia es
// idempotente: si dos activaciones simultáneas llegan, solo una escribe y las
// dos leen el mismo valor. Así el plazo no se reinicia reactivando la clave.
async function asegurarInicioPrueba(
  env: Env,
  licencia: LicenciaFila,
  ahora: number,
): Promise<LicenciaFila> {
  if (licencia.dias_vigencia <= 0 || licencia.trial_inicio !== null) return licencia;
  await env.DB
    .prepare("UPDATE licencias SET trial_inicio = ? WHERE id = ? AND trial_inicio IS NULL")
    .bind(ahora, licencia.id)
    .run();
  return (await buscarLicenciaPorId(env.DB, licencia.id)) ?? licencia;
}

async function activar(request: Request, env: Env): Promise<Response> {
  const semillaHex = env.SIGNING_KEY_HEX;
  if (!configurado(semillaHex)) return errorJson("config", 500);
  let semilla: Uint8Array;
  try {
    semilla = hexABytes(semillaHex);
  } catch {
    return errorJson("config", 500);
  }
  if (semilla.length !== 32) return errorJson("config", 500);

  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return errorJson("datos", 400);
  const clave = recortar(cuerpo.valor.clave, 200);
  const huella = recortar(cuerpo.valor.huella, 200);
  if (!clave || !huella) return errorJson("datos", 400);
  const cliente = recortar(cuerpo.valor.cliente, 120) ?? "";
  const so = recortar(cuerpo.valor.so, 60) ?? "";

  const licencia = await buscarLicenciaPorHash(env.DB, await hashClave(clave));
  if (!licencia) return errorJson("clave", 401);
  if (licencia.activa !== 1) return errorJson("revocada", 403);

  const ahora = ahoraSeg();
  const conVigencia = await asegurarInicioPrueba(env, licencia, ahora);
  const vence = venceDe(conVigencia);
  if (vence !== null && ahora >= vence) {
    return errorJson("vencida", 403, { vence, tipo: "prueba" });
  }
  const ipHash = await ipHashDe(request, env.COMPRAS_HMAC_SECRET);

  // Idempotente: la MISMA huella con punto vivo NO gasta otro asiento.
  const existente = await buscarPuntoActivo(env.DB, conVigencia.id, huella);
  if (existente) return respuestaPuntoExistente(env, conVigencia, existente, huella, ahora, semilla, vence);

  const puntoId = crypto.randomUUID();

  // UNA sola sentencia: comprobación del límite y alta juntas. El índice único
  // parcial cierra la carrera de la misma huella; esta cierra la del límite.
  let cambios = 0;
  try {
    const resultado = await env.DB
      .prepare(
        "INSERT INTO puntos (id, licencia_id, huella, cliente, so, creada, visto, liberado) " +
          "SELECT ?, ?, ?, ?, ?, ?, ?, 0 " +
          "WHERE (SELECT COUNT(*) FROM puntos WHERE licencia_id = ? AND liberado = 0) < ?",
      )
      .bind(puntoId, licencia.id, huella, cliente, so, ahora, ahora, licencia.id, licencia.max_puntos)
      .run();
    cambios = Number(resultado.meta?.changes ?? 0);
  } catch {
    // Carrera con otra activación de la MISMA huella: el índice único la rechaza.
    const carrera = await buscarPuntoActivo(env.DB, conVigencia.id, huella);
    if (carrera) return respuestaPuntoExistente(env, conVigencia, carrera, huella, ahora, semilla, vence);
    return errorJson("interno", 500);
  }

  if (cambios === 0) {
    const carrera = await buscarPuntoActivo(env.DB, conVigencia.id, huella);
    if (carrera) return respuestaPuntoExistente(env, conVigencia, carrera, huella, ahora, semilla, vence);
    const activos = await listarPuntosActivos(env.DB, conVigencia.id);
    return errorJson("limite", 409, {
      usados: activos.length,
      max: conVigencia.max_puntos,
      puntos: activos.map(vistaPunto),
    });
  }

  const punto: PuntoFila = {
    id: puntoId,
    licencia_id: licencia.id,
    huella,
    cliente,
    so,
    creada: ahora,
    visto: ahora,
    liberado: 0,
    liberado_ts: null,
  };
  await registrarEvento(env.DB, {
    licencia_id: licencia.id,
    punto_id: puntoId,
    tipo: "activar",
    ip_hash: ipHash,
  });

  const token = await firmarToken(semilla, {
    lic: conVigencia.id,
    pi: puntoId,
    h: huella,
    c: cliente,
    os: so,
    m: conVigencia.max_puntos,
    i: ahora,
    x: vence ?? 0,
  });
  const activos = await listarPuntosActivos(env.DB, conVigencia.id);
  return json({
    ok: true,
    token,
    punto: vistaPunto(punto),
    usados: activos.length,
    max: conVigencia.max_puntos,
    libres: Math.max(0, conVigencia.max_puntos - activos.length),
    tipo: tipoDe(conVigencia.dias_vigencia),
    dias: conVigencia.dias_vigencia,
    vence: vence ?? 0,
    dias_restantes: restantes(vence, ahora),
  });
}

async function respuestaPuntoExistente(
  env: Env,
  licencia: LicenciaFila,
  punto: PuntoFila,
  huella: string,
  ahora: number,
  semilla: Uint8Array,
  vence: number | null,
): Promise<Response> {
  await env.DB.prepare("UPDATE puntos SET visto = ? WHERE id = ?").bind(ahora, punto.id).run();
  const token = await firmarToken(semilla, {
    lic: licencia.id,
    pi: punto.id,
    h: huella,
    c: punto.cliente ?? "",
    os: punto.so ?? "",
    m: licencia.max_puntos,
    i: ahora,
    x: vence ?? 0,
  });
  const activos = await listarPuntosActivos(env.DB, licencia.id);
  return json({
    ok: true,
    token,
    punto: vistaPunto({ ...punto, visto: ahora }),
    usados: activos.length,
    max: licencia.max_puntos,
    libres: Math.max(0, licencia.max_puntos - activos.length),
    tipo: tipoDe(licencia.dias_vigencia),
    dias: licencia.dias_vigencia,
    vence: vence ?? 0,
    dias_restantes: restantes(vence, ahora),
  });
}

// ---------------------------------------------------------------------------
// POST /v1/liberar
// ---------------------------------------------------------------------------

async function liberar(request: Request, env: Env): Promise<Response> {
  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return errorJson("datos", 400);
  const clave = recortar(cuerpo.valor.clave, 200);
  const referencia = recortar(cuerpo.valor.punto, 200);
  if (!clave || !referencia) return errorJson("datos", 400);

  const licencia = await buscarLicenciaPorHash(env.DB, await hashClave(clave));
  if (!licencia) return errorJson("clave", 401);
  if (licencia.activa !== 1) return errorJson("revocada", 403);

  const punto = await env.DB
    .prepare(
      "SELECT " + COLUMNAS_PUNTO +
        " FROM puntos WHERE licencia_id = ? AND liberado = 0 AND (id = ? OR huella = ?)",
    )
    .bind(licencia.id, referencia, referencia)
    .first<PuntoFila>();
  if (!punto) return errorJson("punto", 404);

  const ahora = ahoraSeg();
  const resultado = await env.DB
    .prepare(
      "UPDATE puntos SET liberado = 1, liberado_ts = ? " +
        "WHERE id = ? AND licencia_id = ? AND liberado = 0",
    )
    .bind(ahora, punto.id, licencia.id)
    .run();
  if (Number(resultado.meta?.changes ?? 0) === 0) return errorJson("punto", 404);

  await registrarEvento(env.DB, {
    licencia_id: licencia.id,
    punto_id: punto.id,
    tipo: "liberar",
    ip_hash: await ipHashDe(request, env.COMPRAS_HMAC_SECRET),
  });
  return json({ ok: true, liberados: 1 });
}

// ---------------------------------------------------------------------------
// POST /v1/estado
// ---------------------------------------------------------------------------

async function estado(request: Request, env: Env): Promise<Response> {
  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return errorJson("datos", 400);
  const clave = recortar(cuerpo.valor.clave, 200);
  if (!clave) return errorJson("datos", 400);

  const licencia = await buscarLicenciaPorHash(env.DB, await hashClave(clave));
  if (!licencia) return errorJson("clave", 401);
  if (licencia.activa !== 1) return errorJson("revocada", 403);

  const ahora = ahoraSeg();
  const vence = venceDe(licencia);
  const activos = await listarPuntosActivos(env.DB, licencia.id);
  return json({
    ok: true,
    max: licencia.max_puntos,
    usados: activos.length,
    libres: Math.max(0, licencia.max_puntos - activos.length),
    activa: true,
    tipo: tipoDe(licencia.dias_vigencia),
    dias: licencia.dias_vigencia,
    trial_inicio: licencia.trial_inicio,
    vence: vence ?? 0,
    vencida: vence !== null && ahora >= vence,
    dias_restantes: restantes(vence, ahora),
    puntos: activos.map(vistaPuntoEstado),
  });
}

// ---------------------------------------------------------------------------
// POST /v1/compras  (firma HMAC del cuerpo crudo)
// ---------------------------------------------------------------------------

async function compras(request: Request, env: Env): Promise<Response> {
  const secreto = env.COMPRAS_HMAC_SECRET;
  const claveCifrado = env.CLAVE_CIFRADO_KEY;
  if (!configurado(secreto) || !configurado(claveCifrado)) return errorJson("config", 500);

  const firma = (request.headers.get("x-firma") ?? "").trim().toLowerCase();
  const marca = (request.headers.get("x-timestamp") ?? "").trim();
  if (!/^[0-9a-f]{64}$/.test(firma) || marca === "") return errorJson("hmac", 401);

  let crudo: string;
  try {
    crudo = await request.text();
  } catch {
    return errorJson("datos", 400);
  }
  if (crudo.length > MAX_CUERPO_COMPRAS) return errorJson("datos", 400);

  const marcaSeg = Number(marca);
  if (!Number.isSafeInteger(marcaSeg)) return errorJson("hmac", 401);
  if (Math.abs(ahoraSeg() - marcaSeg) > VENTANA_HMAC_SEG) return errorJson("hmac", 401);

  const esperada = await hmacSha256Hex(secreto, textoABytes(crudo));
  if (!comparacionConstante(esperada, firma)) return errorJson("hmac", 401);

  let cuerpo: Record<string, unknown>;
  try {
    const valor: unknown = JSON.parse(crudo);
    if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
      return errorJson("datos", 400);
    }
    cuerpo = valor as Record<string, unknown>;
  } catch {
    return errorJson("datos", 400);
  }

  const compraId = recortar(cuerpo.compra_id, 120);
  const email = recortar(cuerpo.email, 200);
  if (!compraId || !email || !emailValido(email)) return errorJson("datos", 400);
  const nombre = recortar(cuerpo.nombre, 120);
  const maximo = entero(cuerpo.max, maximoDefecto(env));
  if (maximo === null) return errorJson("datos", 400);
  const dias = entero(cuerpo.dias, 0, 0, 365);
  if (dias === null) return errorJson("datos", 400);

  // Idempotente por compra_id: si ya existe, se devuelve LA MISMA clave.
  const existente = await buscarLicenciaPorCompra(env.DB, compraId);
  if (existente) {
    const clave = await claveDeLicencia(claveCifrado, existente);
    if (!clave) return errorJson("interno", 500);
    return json({
      ok: true,
      clave,
      tipo: tipoDe(existente.dias_vigencia),
      dias: existente.dias_vigencia,
    });
  }

  const creada = await crearLicencia(env, claveCifrado, {
    max: maximo,
    dias,
    compraId,
    email,
    nombre,
    origen: "compra",
    notas: null,
  });

  if (creada) {
    await registrarEvento(env.DB, {
      licencia_id: creada.licencia.id,
      tipo: "compra",
      ip_hash: await ipHashDe(request, secreto),
      detalle: { max: maximo },
    });
    return json({ ok: true, clave: creada.clave, tipo: tipoDe(dias), dias });
  }

  // Carrera con el reintento de la misma compra: la otra petición ya la creó.
  const otra = await buscarLicenciaPorCompra(env.DB, compraId);
  if (otra) {
    const clave = await claveDeLicencia(claveCifrado, otra);
    if (clave) return json({ ok: true, clave, tipo: tipoDe(otra.dias_vigencia), dias: otra.dias_vigencia });
  }
  return errorJson("interno", 500);
}

async function claveDeLicencia(claveCifrado: string, licencia: LicenciaFila): Promise<string | null> {
  try {
    return await descifrarClave(claveCifrado, licencia.clave_cifrada);
  } catch {
    return null;
  }
}

async function crearLicencia(
  env: Env,
  claveCifrado: string,
  datos: DatosLicenciaNueva,
): Promise<{ clave: string; licencia: LicenciaFila } | null> {
  for (let intento = 0; intento < 3; intento += 1) {
    const clave = generarClave();
    const id = crypto.randomUUID();
    const cifrada = await cifrarClave(claveCifrado, clave);
    try {
      await env.DB
        .prepare(
          "INSERT INTO licencias " +
            "(id, clave_hash, clave_cifrada, max_puntos, dias_vigencia, activa, compra_id, email, nombre, origen, notas, creada) " +
            "VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          id,
          await hashClave(clave),
          cifrada,
          datos.max,
          datos.dias,
          datos.compraId,
          datos.email,
          datos.nombre,
          datos.origen,
          datos.notas,
          ahoraSeg(),
        )
        .run();
    } catch {
      if (datos.compraId !== null) {
        const existente = await buscarLicenciaPorCompra(env.DB, datos.compraId);
        if (existente) return null;
      }
      continue;
    }
    const licencia = await buscarLicenciaPorId(env.DB, id);
    if (licencia) return { clave, licencia };
    return null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// /v1/admin/*
// ---------------------------------------------------------------------------

async function adminEmitir(request: Request, env: Env): Promise<Response> {
  const claveCifrado = env.CLAVE_CIFRADO_KEY;
  if (!configurado(claveCifrado)) return errorJson("config", 500);

  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return errorJson("datos", 400);

  const email = recortar(cuerpo.valor.email, 200);
  if (email !== null && !emailValido(email)) return errorJson("datos", 400);
  const nombre = recortar(cuerpo.valor.nombre, 120);
  const notas = recortar(cuerpo.valor.notas, 500);
  const maximo = entero(cuerpo.valor.max, maximoDefecto(env));
  if (maximo === null) return errorJson("datos", 400);
  const dias = entero(cuerpo.valor.dias, 0, 0, 365);
  if (dias === null) return errorJson("datos", 400);

  const creada = await crearLicencia(env, claveCifrado, {
    max: maximo,
    dias,
    compraId: null,
    email,
    nombre,
    origen: "admin",
    notas,
  });
  if (!creada) return errorJson("interno", 500);

  await registrarEvento(env.DB, {
    licencia_id: creada.licencia.id,
    tipo: "emitir",
    detalle: { max: maximo },
  });
  return json({ ok: true, clave: creada.clave, tipo: tipoDe(dias), dias, max: maximo });
}

async function filasListado(
  db: Env["DB"],
  sql: string,
  parametros: unknown[],
): Promise<FilaListado[]> {
  const resultado = await db
    .prepare(sql)
    .bind(...parametros)
    .all<FilaListado>();
  return resultado.results ?? [];
}

function mapearLicencia(fila: FilaListado) {
  const vence = venceDe(fila);
  return {
    id: fila.id,
    email: fila.email,
    nombre: fila.nombre,
    notas: fila.notas,
    max: fila.max_puntos,
    tipo: tipoDe(fila.dias_vigencia),
    dias: fila.dias_vigencia,
    trial_inicio: fila.trial_inicio,
    vence: vence ?? 0,
    activa: fila.activa === 1,
    usados: Number(fila.usados ?? 0),
    creadas: Number(fila.creadas ?? 0),
  };
}

async function adminLicencias(_request: Request, env: Env): Promise<Response> {
  const filas = await filasListado(
    env.DB,
    SQL_LISTADO_BASE + " ORDER BY l.creada DESC LIMIT 500",
    [],
  );
  return json({ ok: true, licencias: filas.map(mapearLicencia) });
}

async function adminBuscar(request: Request, env: Env): Promise<Response> {
  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return errorJson("datos", 400);
  const email = recortar(cuerpo.valor.email, 200);
  if (!email) return errorJson("datos", 400);

  let filas = await filasListado(
    env.DB,
    SQL_LISTADO_BASE + " WHERE lower(l.email) = lower(?) ORDER BY l.creada DESC LIMIT 200",
    [email],
  );
  if (filas.length === 0) {
    filas = await filasListado(
      env.DB,
      SQL_LISTADO_BASE +
        " WHERE lower(l.email) LIKE '%' || lower(?) || '%' ORDER BY l.creada DESC LIMIT 200",
      [email],
    );
  }
  return json({ ok: true, licencias: filas.map(mapearLicencia) });
}

async function resolverLicencia(db: Env["DB"], referencia: string): Promise<LicenciaFila | null> {
  const porId = await buscarLicenciaPorId(db, referencia);
  if (porId) return porId;
  return buscarLicenciaPorHash(db, await hashClave(referencia));
}

async function adminLiberar(request: Request, env: Env): Promise<Response> {
  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return errorJson("datos", 400);
  const referencia = recortar(cuerpo.valor.id_o_clave, 200);
  if (!referencia) return errorJson("datos", 400);
  const huella = recortar(cuerpo.valor.huella, 200);

  const licencia = await resolverLicencia(env.DB, referencia);
  if (!licencia) return errorJson("licencia", 404);

  const ahora = ahoraSeg();
  const resultado = huella
    ? await env.DB
        .prepare(
          "UPDATE puntos SET liberado = 1, liberado_ts = ? " +
            "WHERE licencia_id = ? AND huella = ? AND liberado = 0",
        )
        .bind(ahora, licencia.id, huella)
        .run()
    : await env.DB
        .prepare(
          "UPDATE puntos SET liberado = 1, liberado_ts = ? " +
            "WHERE licencia_id = ? AND liberado = 0",
        )
        .bind(ahora, licencia.id)
        .run();

  const liberados = Number(resultado.meta?.changes ?? 0);
  await registrarEvento(env.DB, {
    licencia_id: licencia.id,
    tipo: "admin_liberar",
    detalle: { huella: huella, liberados },
  });
  return json({ ok: true, liberados });
}

async function adminRevocar(request: Request, env: Env): Promise<Response> {
  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return errorJson("datos", 400);
  const referencia = recortar(cuerpo.valor.id_o_clave, 200);
  if (!referencia) return errorJson("datos", 400);

  const licencia = await resolverLicencia(env.DB, referencia);
  if (!licencia) return errorJson("licencia", 404);

  await env.DB.prepare("UPDATE licencias SET activa = 0 WHERE id = ?").bind(licencia.id).run();
  await registrarEvento(env.DB, { licencia_id: licencia.id, tipo: "revocar" });
  return json({ ok: true });
}

async function adminEstadisticas(_request: Request, env: Env): Promise<Response> {
  const ahora = ahoraSeg();
  const licencias = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM licencias")
    .first<{ n: number }>();
  const puntosActivos = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM puntos WHERE liberado = 0")
    .first<{ n: number }>();
  const activaciones7d = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM puntos WHERE creada >= ?")
    .bind(ahora - 7 * 24 * 3600)
    .first<{ n: number }>();
  const ventas30d = await env.DB
    .prepare(
      "SELECT COUNT(*) AS n FROM licencias WHERE compra_id IS NOT NULL AND creada >= ?",
    )
    .bind(ahora - 30 * 24 * 3600)
    .first<{ n: number }>();

  return json({
    ok: true,
    licencias: Number(licencias?.n ?? 0),
    puntos_activos: Number(puntosActivos?.n ?? 0),
    activaciones_7d: Number(activaciones7d?.n ?? 0),
    ventas_30d: Number(ventas30d?.n ?? 0),
  });
}
