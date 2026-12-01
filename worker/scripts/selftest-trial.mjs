#!/usr/bin/env node
// Prueba del flujo de activación de una licencia de PRUEBA, sin Cloudflare y sin red.
//
// Usa el `manejarPeticion` real del Worker y una D1 en memoria que entiende solo las
// sentencias que toca /v1/activar y /v1/estado. No sustituye a probar contra la D1 real,
// pero sí comprueba lo que más duele: que `trial_inicio` se fije una vez, que el token
// lleve la fecha correcta y que una prueba caducada responda 403 sin reiniciarse.
//
// Uso: node scripts/selftest-trial.mjs

import { randomBytes } from "node:crypto";
import { manejarPeticion } from "../src/index.ts";
import { hashClave } from "../src/utiles.ts";

const semilla = randomBytes(32).toString("hex");
const clave = "GHLP-ABCD-EFGH-JKLM-NPQR";
const huellaA = "a".repeat(64);
const huellaB = "b".repeat(64);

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

function licenciaDe(claveHash, { dias = 3, trialInicio = null, max = 3 } = {}) {
  return {
    id: "lic-0001",
    clave_hash: claveHash,
    clave_cifrada: "",
    max_puntos: max,
    dias_vigencia: dias,
    trial_inicio: trialInicio,
    activa: 1,
    compra_id: null,
    email: "prueba@ejemplo.com",
    nombre: "Prueba",
    origen: "admin",
    notas: null,
    creada: Math.floor(Date.now() / 1000),
  };
}

function crearDB(licencia) {
  const puntos = [];
  const db = {
    prepare(sql) {
      const sentencia = {
        sql,
        params: [],
        bind(...params) {
          this.params = params;
          return this;
        },
        async first() {
          if (sql.includes("FROM licencias WHERE clave_hash = ?")) {
            return licencia.clave_hash === this.params[0] ? { ...licencia } : null;
          }
          if (sql.includes("FROM licencias WHERE id = ?")) {
            return licencia.id === this.params[0] ? { ...licencia } : null;
          }
          if (sql.includes("FROM puntos WHERE licencia_id = ? AND huella = ? AND liberado = 0")) {
            return (
              puntos.find(
                (p) => p.licencia_id === this.params[0] && p.huella === this.params[1] && p.liberado === 0,
              ) ?? null
            );
          }
          return null;
        },
        async all() {
          if (sql.includes("FROM puntos WHERE licencia_id = ? AND liberado = 0 ORDER BY creada ASC")) {
            return {
              results: puntos.filter((p) => p.licencia_id === this.params[0] && p.liberado === 0),
            };
          }
          return { results: [] };
        },
        async run() {
          if (sql.includes("UPDATE licencias SET trial_inicio = ?")) {
            if (licencia.trial_inicio === null) licencia.trial_inicio = this.params[0];
            return { success: true, meta: { changes: licencia.trial_inicio === this.params[0] ? 1 : 0 } };
          }
          if (sql.includes("UPDATE puntos SET visto = ?")) {
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes("INSERT INTO puntos")) {
            const activos = puntos.filter((p) => p.licencia_id === this.params[1] && p.liberado === 0);
            if (activos.length >= licencia.max_puntos) {
              return { success: true, meta: { changes: 0 } };
            }
            puntos.push({
              id: this.params[0],
              licencia_id: this.params[1],
              huella: this.params[2],
              cliente: this.params[3],
              so: this.params[4],
              creada: this.params[5],
              visto: this.params[6],
              liberado: 0,
              liberado_ts: null,
            });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes("INSERT INTO eventos")) {
            return { success: true, meta: { changes: 1 } };
          }
          return { success: true, meta: { changes: 0 } };
        },
      };
      return sentencia;
    },
  };
  return db;
}

async function activar(env, huella, cliente = "claude") {
  const peticion = new Request("https://worker.test/v1/activar", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ clave, huella, cliente, so: "win32", version: "0.3.0" }),
  });
  const respuesta = await manejarPeticion(peticion, env);
  return { status: respuesta.status, datos: await respuesta.json() };
}

async function estado(env) {
  const peticion = new Request("https://worker.test/v1/estado", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ clave }),
  });
  const respuesta = await manejarPeticion(peticion, env);
  return { status: respuesta.status, datos: await respuesta.json() };
}

function payloadDe(token) {
  const parte = token.split(".")[1];
  const texto = Buffer.from(parte.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  return JSON.parse(texto);
}

const claveHash = await hashClave(clave);

// --- Prueba de 3 días ---
const licenciaPrueba = licenciaDe(claveHash, { dias: 3 });
const envPrueba = { DB: crearDB(licenciaPrueba), SIGNING_KEY_HEX: semilla };

const primera = await activar(envPrueba, huellaA);
comprobar(primera.status === 200 && primera.datos.ok === true, "la primera activación responde 200");
comprobar(primera.datos.tipo === "prueba", "la licencia se identifica como prueba");
comprobar(licenciaPrueba.trial_inicio !== null, "el primer uso fija trial_inicio");
const vence = primera.datos.vence;
comprobar(
  vence === licenciaPrueba.trial_inicio + 3 * 86400,
  "el vencimiento son 3 días desde el primer uso",
);
const payload = payloadDe(primera.datos.token);
comprobar(payload.x === vence, "el token lleva x con la fecha de caducidad");
comprobar(primera.datos.dias_restantes === 3, "la respuesta dice que quedan 3 días");

const segunda = await activar(envPrueba, huellaA);
comprobar(segunda.datos.usados === 1, "reactivar la misma huella NO gasta otro punto");
comprobar(segunda.datos.vence === vence, "reactivar la misma huella NO reinicia los días");

const otra = await activar(envPrueba, huellaB, "codex");
comprobar(otra.datos.usados === 2 && otra.datos.vence === vence, "otra IA comparte la misma caducidad");

const est = await estado(envPrueba);
comprobar(est.datos.tipo === "prueba" && est.datos.vencida === false, "el estado dice prueba vigente");

// --- Prueba caducada: no se reinicia ---
licenciaPrueba.trial_inicio = Math.floor(Date.now() / 1000) - 4 * 86400;
const vencida = await activar(envPrueba, huellaA);
comprobar(vencida.status === 403 && vencida.datos.error === "vencida", "una prueba caducada responde 403 vencida");
comprobar(vencida.datos.vence < Math.floor(Date.now() / 1000), "la fecha devuelta es la original, no una nueva");

// --- Permanente ---
const licenciaPermanente = licenciaDe(claveHash, { dias: 0 });
const envPermanente = { DB: crearDB(licenciaPermanente), SIGNING_KEY_HEX: semilla };
const permanente = await activar(envPermanente, huellaA);
comprobar(permanente.datos.tipo === "permanente", "dias=0 se identifica como permanente");
comprobar(payloadDe(permanente.datos.token).x === 0, "el token permanente lleva x=0");
comprobar(permanente.datos.vence === 0, "la permanente no tiene vencimiento");

console.log("");
if (fallos.length > 0) {
  console.error("SELFTEST DE PRUEBA FALLIDO: " + fallos.length + " de " + comprobaciones + " comprobaciones.");
  process.exit(1);
}
console.log("SELFTEST DE PRUEBA OK (" + comprobaciones + " comprobaciones)");
