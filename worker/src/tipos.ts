// Tipos del entorno del Worker.
//
// No se usa @cloudflare/workers-types para no añadir dependencias: la única
// dependencia del proyecto es @noble/ed25519. Aquí solo se declara lo que se usa.

export interface D1Resultado {
  success: boolean;
  meta?: { changes?: number; [clave: string]: unknown };
}

export interface D1Sentencia {
  bind(...valores: unknown[]): D1Sentencia;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Resultado & { results?: T[] }>;
  run(): Promise<D1Resultado>;
}

export interface D1BaseDatos {
  prepare(sql: string): D1Sentencia;
}

export interface Env {
  DB: D1BaseDatos;
  MAX_PUNTOS_DEFECTO?: string;
  SIGNING_KEY_HEX?: string;
  ADMIN_TOKEN?: string;
  COMPRAS_HMAC_SECRET?: string;
  CLAVE_CIFRADO_KEY?: string;
}

export interface LicenciaFila {
  id: string;
  clave_hash: string;
  clave_cifrada: string;
  max_puntos: number;
  dias_vigencia: number;
  trial_inicio: number | null;
  activa: number;
  compra_id: string | null;
  email: string | null;
  nombre: string | null;
  origen: string | null;
  notas: string | null;
  creada: number;
}

export interface PuntoFila {
  id: string;
  licencia_id: string;
  huella: string;
  cliente: string | null;
  so: string | null;
  creada: number;
  visto: number;
  liberado: number;
  liberado_ts: number | null;
}
