"""Pruebas del candado, sin red y sin MCP: solo firma, verificacion y caducidad."""

import base64
import json
import time

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from plantilla.licencia import KID, VERSION_PAYLOAD, caducada, verificar_token


def _b64url(datos: bytes) -> str:
    return base64.urlsafe_b64encode(datos).rstrip(b"=").decode("ascii")


def _token(clave: Ed25519PrivateKey, x: int = 0) -> str:
    payload = json.dumps({
        "v": VERSION_PAYLOAD,
        "kid": KID,
        "lic": "lic_1",
        "pi": "punto_1",
        "h": "huella",
        "c": "MacBook de Ana",
        "os": "macOS",
        "m": 3,
        "i": int(time.time()),
        "x": x,
    }, separators=(",", ":"))
    payload_b64 = _b64url(payload.encode("utf-8"))
    firma = clave.sign(payload_b64.encode("ascii"))
    return "v1." + payload_b64 + "." + _b64url(firma)


def _par() -> tuple[Ed25519PrivateKey, str]:
    clave = Ed25519PrivateKey.generate()
    publica = clave.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw).hex()
    return clave, publica


def test_token_valido():
    clave, publica = _par()
    payload = verificar_token(_token(clave), publica)
    assert payload is not None
    assert payload["lic"] == "lic_1"
    assert payload["m"] == 3


def test_token_manipulado():
    clave, publica = _par()
    token = _token(clave)
    partes = token.split(".")
    otro = json.loads(base64.urlsafe_b64decode(partes[1] + "=="))
    otro["m"] = 99
    partes[1] = _b64url(json.dumps(otro, separators=(",", ":")).encode())
    assert verificar_token(".".join(partes), publica) is None


def test_clave_publica_equivocada():
    clave, _ = _par()
    _, otra = _par()
    assert verificar_token(_token(clave), otra) is None


def test_caducidad():
    payload_vencido = {"x": int(time.time()) - 10}
    payload_permanente = {"x": 0}
    payload_futuro = {"x": int(time.time()) + 3600}
    assert caducada(payload_vencido) is True
    assert caducada(payload_permanente) is False
    assert caducada(payload_futuro) is False

