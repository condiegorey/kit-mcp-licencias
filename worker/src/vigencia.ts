// Cálculo de la vigencia de una licencia.
//
// Una licencia es PERMANENTE (`dias_vigencia = 0`, token `x = 0`) o de PRUEBA
// (`dias_vigencia > 0`, token `x = trial_inicio + dias * 86400`). Las funciones
// son puras para poder probarlas sin D1 ni red.

export interface LicenciaVigencia {
  dias_vigencia: number;
  trial_inicio: number | null;
}

export function tipoDe(dias: number): "permanente" | "prueba" {
  return dias > 0 ? "prueba" : "permanente";
}

// Epoch de caducidad, o null si es permanente o si la prueba aún no se ha activado.
export function venceDe(licencia: LicenciaVigencia): number | null {
  if (!Number.isSafeInteger(licencia.dias_vigencia) || licencia.dias_vigencia <= 0) {
    return null;
  }
  if (!Number.isSafeInteger(licencia.trial_inicio) || licencia.trial_inicio === null || licencia.trial_inicio <= 0) {
    return null;
  }
  return licencia.trial_inicio + licencia.dias_vigencia * 86400;
}

// Días completos que quedan. En el mismo instante de caducidad devuelve 0.
export function restantes(vence: number | null, ahora: number): number | null {
  if (vence === null) return null;
  return Math.max(0, Math.ceil((vence - ahora) / 86400));
}
