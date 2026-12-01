"""Genera el par de claves Ed25519 del servidor de licencias.

Uso:  python scripts/generar-claves-licencia.py

Salida:
  SEMILLA (privada) -> se guarda en el Worker:  wrangler secret put SIGNING_KEY_HEX
  PUBLICA (64 hex)  -> se pega en paquete/src/plantilla/licencia.py (CLAVE_PUBLICA_HEX)
"""

import secrets

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat


semilla = secrets.token_bytes(32)
clave = Ed25519PrivateKey.from_private_bytes(semilla)
publica = clave.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)

print("SEMILLA (privada, al Worker): " + semilla.hex())
print("PUBLICA (candado del paquete): " + publica.hex())
print("")
print("1) En worker/:  npx wrangler secret put SIGNING_KEY_HEX")
print("2) En paquete/src/plantilla/licencia.py: CLAVE_PUBLICA_HEX = \"" + publica.hex() + "\"")
