"""Genera el par de claves Ed25519 del servidor de licencias.

Uso:  python scripts/generar-claves-licencia.py

Salida:
  SEMILLA (privada) -> se guarda en el Worker:  wrangler secret put SIGNING_KEY_HEX
  PUBLICA (64 hex)  -> se pega en paquete/src/plantilla/licencia.py (CLAVE_PUBLICA_HEX)
"""

import argparse
import os
from pathlib import Path
import secrets

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat


def main():
    parser = argparse.ArgumentParser(description="Genera un par Ed25519 para licencias.")
    parser.add_argument("--directorio", type=Path, help="Carpeta existente donde guardar las claves sin mostrarlas.")
    args = parser.parse_args()
    semilla = secrets.token_bytes(32)
    clave = Ed25519PrivateKey.from_private_bytes(semilla)
    publica = clave.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)
    if args.directorio:
        carpeta = args.directorio.expanduser().resolve()
        if not carpeta.is_dir():
            parser.error("El directorio debe existir antes de generar las claves.")
        privada = carpeta / "semilla-licencias.env"
        publica_path = carpeta / "clave-publica-licencias.env"
        if privada.exists() or publica_path.exists():
            parser.error("Ya existe un archivo de claves; no se sobrescribirá ninguno.")
        try:
            fd = os.open(privada, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as archivo:
                archivo.write("SIGNING_KEY_HEX=" + semilla.hex() + "\n")
            with publica_path.open("x", encoding="utf-8") as archivo:
                archivo.write("PUBLIC_KEY_HEX=" + publica.hex() + "\n")
        except OSError as exc:
            raise SystemExit(f"No se guardó el par completo: {exc}. Revisa los archivos antes de continuar.") from exc
        print("Claves guardadas sin mostrar sus valores:")
        print("  Semilla privada: " + str(privada))
        print("  Clave pública:   " + str(publica_path))
        print("Conserva ambas; no compartas la semilla ni la incluyas en Git.")
        return
    print("AVISO: se mostrará la semilla privada. No grabes ni compartas esta pantalla.")
    print("SEMILLA (privada, al Worker): " + semilla.hex())
    print("PUBLICA (64 hex): " + publica.hex())
    print("Estas claves no se guardan automáticamente. Guarda las dos de esta ejecución.")


if __name__ == "__main__":
    main()
