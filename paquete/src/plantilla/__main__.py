"""Servidor MCP de ejemplo, con el candado de licencia delante de cada herramienta.

Dos usos:

    python -m plantilla licencia activar
    python -m plantilla licencia estado

    python -m plantilla            # arranca el servidor MCP por stdio

Para tu producto: cambia el nombre de la herramienta y su cuerpo. El candado
(exigir) y los comandos de licencia no hay que tocarlos.
"""

from __future__ import annotations

import os
import sys

from .licencia import APP, SinLicencia, activar, estado, exigir


def _cliente() -> str:
    """Identifica la IA de esta instalacion; Claude conserva compatibilidad."""
    return (os.environ.get("LICENCIA_CLIENTE") or "claude").strip().lower() or "claude"


def _cli_licencia(argumentos: list[str]) -> int:
    orden = argumentos[0] if argumentos else "estado"
    if orden == "activar":
        clave = argumentos[1] if len(argumentos) > 1 else input("Clave de licencia: ").strip()
        try:
            lic = activar(clave, cliente=_cliente())
        except SinLicencia as e:
            print("No se pudo activar: " + str(e))
            return 1
        print("Licencia activada. Puntos: 1 de " + str(lic.max) + " (" + lic.tipo + ")")
        return 0
    if orden in ("estado", "puntos"):
        try:
            lic = estado(_cliente())
        except SinLicencia as e:
            print(str(e))
            return 1
        print("Tipo: " + lic.tipo)
        print("Puntos: 1 de " + str(lic.max))
        if lic.vence:
            print("Caduca en " + str(lic.dias_restantes) + " dias")
        else:
            print("Permanente: no caduca")
        return 0
    print("Uso: " + APP + " licencia [activar|estado|puntos]")
    return 2


def _servidor() -> None:
    from mcp.server.fastmcp import FastMCP

    mcp = FastMCP("Plantilla MCP con licencia")

    @mcp.tool()
    def saludar(nombre: str = "mundo") -> str:
        """Herramienta de ejemplo. Sustituyela por la tuya."""
        try:
            lic = exigir(_cliente())
        except SinLicencia as e:
            return str(e)
        return "Hola " + nombre + ". Licencia " + lic.tipo + ", puntos 1 de " + str(lic.max) + "."

    mcp.run()


def main() -> None:
    if sys.stdout.encoding and sys.stdout.encoding.lower() != "utf-8":
        sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) > 1 and sys.argv[1] == "licencia":
        raise SystemExit(_cli_licencia(sys.argv[2:]))
    _servidor()


if __name__ == "__main__":
    main()
