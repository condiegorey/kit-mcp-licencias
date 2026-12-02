#!/usr/bin/env bash
# Comprobacion no destructiva para macOS y Linux.
# No lee ni imprime secretos.
set -u

worker_url=""
nombre_paquete=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --worker-url) worker_url="${2:-}"; shift 2 ;;
    --package) nombre_paquete="${2:-}"; shift 2 ;;
    *) echo "Uso: bash scripts/comprobar-progreso.sh [--worker-url URL] [--package NOMBRE]"; exit 2 ;;
  esac
done

fallos=0

revisar() {
  local nombre="$1"
  local arreglo="$2"
  shift 2
  if "$@"; then
    printf '[OK] %s\n' "$nombre"
  else
    printf '[FALTA] %s\n        %s\n' "$nombre" "$arreglo"
    fallos=$((fallos + 1))
  fi
}

node_20_o_mas() {
  command -v node >/dev/null 2>&1 || return 1
  local mayor
  mayor="$(node --version | sed 's/^v//' | cut -d. -f1)"
  [[ "$mayor" =~ ^[0-9]+$ ]] && (( mayor >= 20 ))
}

python_310_o_mas() {
  command -v python3 >/dev/null 2>&1 || return 1
  python3 -c 'import sys; raise SystemExit(not (sys.version_info >= (3, 10)))'
}

database_configurada() {
  [[ -f worker/wrangler.toml ]] || return 1
  grep -Eq 'database_id[[:space:]]*=[[:space:]]*"[^"]+"' worker/wrangler.toml || return 1
  ! grep -Eq 'database_id[[:space:]]*=[[:space:]]*"00000000-0000-0000-0000-000000000000"' worker/wrangler.toml
}

paquete_con_url() {
  [[ -f paquete/src/plantilla/licencia.py ]] && ! grep -q 'https://TU-WORKER\.workers\.dev' paquete/src/plantilla/licencia.py
}

paquete_con_clave() {
  [[ -f paquete/src/plantilla/licencia.py ]] && grep -Eq 'CLAVE_PUBLICA_HEX[[:space:]]*=[[:space:]]*"[0-9a-fA-F]{64}"' paquete/src/plantilla/licencia.py
}

echo 'Comprobacion de progreso (sin secretos)'
revisar 'uv instalado' 'Instala uv, por ejemplo: brew install uv.' command -v uv
revisar 'Node 20 o posterior' 'Instala Node: brew install node.' node_20_o_mas
revisar 'Python 3.10 o posterior' 'Instala Python: brew install python.' python_310_o_mas
revisar 'npx disponible' 'Instala Node: brew install node.' command -v npx
revisar 'database_id real en worker/wrangler.toml' 'Crea D1 y pega el identificador que devuelve Wrangler.' database_configurada
revisar 'URL real del Worker en la plantilla' 'Configura API_POR_DEFECTO.' paquete_con_url
revisar 'clave publica en la plantilla' 'Pega CLAVE_PUBLICA_HEX de 64 caracteres.' paquete_con_clave

if [[ -n "$worker_url" ]]; then
  revisar 'Worker responde /v1/salud' 'Revisa deploy, database_id y secretos.' curl -fsS "${worker_url%/}/v1/salud"
fi

if [[ -n "$nombre_paquete" ]]; then
  revisar 'paquete publicado en PyPI' 'Publica una version nueva con uv build y uv publish.' curl -fsS "https://pypi.org/pypi/${nombre_paquete}/json"
fi

if (( fallos > 0 )); then
  printf '\nProgreso incompleto: %s comprobacion(es) requieren accion.\n' "$fallos"
  exit 1
fi

echo 'Preparacion tecnica completa para las comprobaciones incluidas.'
