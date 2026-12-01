"""Licencia del producto: verificacion Ed25519 sin red + activacion contra el servidor.

Este modulo es el candado. Se importa desde el servidor MCP y se usa asi:

    from .licencia import exigir, SinLicencia

    try:
        estado = exigir("claude")
    except SinLicencia as e:
        return str(e)

El token lo firma el Worker con Ed25519. El paquete SOLO verifica: no hay endpoint
de validacion ni heartbeat. Un token valido vale siempre, incluso sin internet,
hasta su caducidad (x > 0) o para siempre (x = 0).

Contrato del token, copiado del Worker y NO se cambia por un lado solo:

    v1.<payloadB64url>.<firmaB64url>

- base64url SIN relleno.
- La firma se calcula sobre los BYTES ASCII del payloadB64url, no sobre el JSON.
- Payload con estas claves en este orden y sin espacios:
  {"v":2,"kid":"k1","lic":...,"pi":...,"h":...,"c":...,"os":...,"m":3,"i":...,"x":0}
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import platform
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path

VERSION_TOKEN = "v1"
VERSION_PAYLOAD = 2
KID = "k1"
LARGO_FIRMA = 64

# URL del Worker de licencias. Se puede cambiar sin recompilar con LICENCIA_API.
API_POR_DEFECTO = "https://TU-WORKER.workers.dev"

# Clave publica Ed25519 (64 hex), pareja de SIGNING_KEY_HEX del Worker.
# La genera scripts/generar-claves-licencia.py. Se puede sobrescribir con
# LICENCIA_PUBLICA_HEX para probar.
CLAVE_PUBLICA_HEX = ""

APP = "mi-mcp"


class SinLicencia(Exception):
    """No hay licencia valida en este equipo. El mensaje se le ensena al usuario."""


def _api() -> str:
    return (os.environ.get("LICENCIA_API") or API_POR_DEFECTO).rstrip("/")


def _publica_hex() -> str:
    valor = (os.environ.get("LICENCIA_PUBLICA_HEX") or CLAVE_PUBLICA_HEX).strip().lower()
    if not valor:
        raise SinLicencia("Falta la clave publica de licencias en el paquete (CLAVE_PUBLICA_HEX).")
    return valor


def _b64url_a_bytes(texto: str) -> bytes:
    relleno = "=" * (-len(texto) % 4)
    return base64.urlsafe_b64decode(texto + relleno)


def _bytes_a_b64url(datos: bytes) -> str:
    return base64.urlsafe_b64encode(datos).rstrip(b"=").decode("ascii")


def _ruta_datos() -> Path:
    base = Path(os.environ.get("LICENCIA_DIR") or (Path.home() / ("." + APP)))
    base.mkdir(parents=True, exist_ok=True)
    return base / "licencia.json"


def verificar_token(token: str, clave_publica_hex: str | None = None) -> dict | None:
    """Devuelve el payload si la firma es valida; None si no. Sin red."""
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    try:
        partes = (token or "").split(".")
        if len(partes) != 3 or partes[0] != VERSION_TOKEN:
            return None
        _, payload_b64, firma_b64 = partes
        firma = _b64url_a_bytes(firma_b64)
        if len(firma) != LARGO_FIRMA:
            return None
        clave = Ed25519PublicKey.from_public_bytes(bytes.fromhex(clave_publica_hex or _publica_hex()))
        clave.verify(firma, payload_b64.encode("ascii"))
        datos = json.loads(_b64url_a_bytes(payload_b64))
        if datos.get("v") != VERSION_PAYLOAD or datos.get("kid") != KID:
            return None
        return datos
    except (InvalidSignature, ValueError, KeyError, json.JSONDecodeError):
        return None
    except Exception:
        return None


def caducada(payload: dict) -> bool:
    """x = 0 es permanente; x > 0 es el epoch en que caduca (prueba)."""
    vence = int(payload.get("x") or 0)
    return vence > 0 and time.time() >= vence


def huella(cliente: str) -> str:
    """Identificador estable de ESTA instalacion de IA en ESTE equipo (opaco para el Worker)."""
    equipo = platform.node() or "equipo"
    crudo = "|".join(["kit:v1", equipo, cliente.lower(), sys.platform])
    return hashlib.sha256(crudo.encode("utf-8")).hexdigest()


def _guardar(token: str, cliente: str, payload: dict) -> None:
    ruta = _ruta_datos()
    datos = {}
    if ruta.exists():
        try:
            datos = json.loads(ruta.read_text("utf-8"))
        except json.JSONDecodeError:
            datos = {}
    datos.setdefault("puntos", {})[cliente.lower()] = {
        "token": token,
        "punto": payload.get("pi"),
        "max": payload.get("m"),
        "activado": int(time.time()),
    }
    ruta.write_text(json.dumps(datos, ensure_ascii=False, indent=2), "utf-8")
    try:
        ruta.chmod(0o600)
    except OSError:
        pass


def _leer(cliente: str) -> str | None:
    ruta = _ruta_datos()
    if not ruta.exists():
        return None
    try:
        datos = json.loads(ruta.read_text("utf-8"))
    except json.JSONDecodeError:
        return None
    return ((datos.get("puntos") or {}).get(cliente.lower()) or {}).get("token")


def _post(ruta: str, cuerpo: dict) -> dict:
    peticion = urllib.request.Request(
        _api() + ruta,
        data=json.dumps(cuerpo).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(peticion, timeout=20) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode("utf-8"))
        except Exception:
            return {"ok": False, "error": "red"}
    except urllib.error.URLError as e:
        return {"ok": False, "error": "red", "detalle": str(e.reason)}


@dataclass
class EstadoLicencia:
    token: str
    payload: dict
    usados: int
    max: int
    tipo: str
    vence: int
    dias_restantes: int


def activar(clave: str, cliente: str, nombre_equipo: str = "") -> EstadoLicencia:
    """Pide un punto al servidor y guarda el token. La clave NO se guarda."""
    clave = (clave or "").strip()
    if not clave:
        raise SinLicencia("Falta la clave de licencia.")
    respuesta = _post("/v1/activar", {
        "clave": clave,
        "huella": huella(cliente),
        "cliente": nombre_equipo or (platform.node() + " (" + cliente + ")"),
        "so": platform.system() + " " + platform.release(),
    })
    if not respuesta.get("ok"):
        raise SinLicencia(_mensaje_error(respuesta))
    token = respuesta.get("token") or ""
    payload = verificar_token(token)
    if not payload:
        raise SinLicencia("El servidor devolvio una licencia que no se puede verificar. Revisa la clave publica del paquete.")
    _guardar(token, cliente, payload)
    return estado(cliente)


def estado(cliente: str = "claude") -> EstadoLicencia:
    token = _leer(cliente)
    if not token:
        raise SinLicencia("Este equipo no tiene licencia activada. Activala con: uvx --refresh " + APP + "@latest licencia activar")
    payload = verificar_token(token)
    if not payload:
        raise SinLicencia("La licencia guardada no es valida. Vuelve a activarla.")
    if caducada(payload):
        raise SinLicencia("La licencia de prueba ha caducado. Pide una permanente o una prueba nueva.")
    vence = int(payload.get("x") or 0)
    dias = 0 if vence == 0 else max(0, int((vence - time.time()) // 86400))
    return EstadoLicencia(
        token=token,
        payload=payload,
        usados=1,
        max=int(payload.get("m") or 3),
        tipo="permanente" if vence == 0 else "prueba",
        vence=vence,
        dias_restantes=dias,
    )


def exigir(cliente: str) -> EstadoLicencia:
    """El candado de verdad: lo llama cada herramienta antes de trabajar."""
    return estado(cliente)


def _mensaje_error(respuesta: dict) -> str:
    codigo = respuesta.get("error")
    if codigo == "clave":
        return "La clave de licencia no existe. Revisa que la copiaste entera."
    if codigo == "revocada":
        return "Esta licencia esta desactivada."
    if codigo == "vencida":
        return "La licencia de prueba ha caducado."
    if codigo == "limite":
        puntos = respuesta.get("puntos") or []
        detalle = ", ".join(str(p.get("cliente") or p.get("id")) for p in puntos)
        maximo = respuesta.get("max", 3)
        return "Los " + str(maximo) + " puntos estan ocupados (" + detalle + "). Libera uno antes de activar otro equipo."
    if codigo == "red":
        return "No se pudo hablar con el servidor de licencias. Comprueba la conexion y la URL del Worker."
    return "No se pudo activar la licencia (" + str(codigo or "desconocido") + ")."
