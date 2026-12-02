param(
  [string]$WorkerUrl,
  [string]$RutaPaquete = "paquete",
  [string]$NombrePaquete
)

# Comprobacion no destructiva para los pasos del PLAN-DE-INSTALACION.md.
# No lee ni imprime secretos.
$ErrorActionPreference = "Continue"
$fallos = 0

function Revisar {
  param([string]$Nombre, [scriptblock]$Prueba, [string]$Arreglo)
  try {
    $ok = & $Prueba
  } catch {
    $ok = $false
  }
  if ($ok) {
    Write-Host "[OK] $Nombre" -ForegroundColor Green
  } else {
    $script:fallos++
    Write-Host "[FALTA] $Nombre" -ForegroundColor Yellow
    Write-Host "        $Arreglo" -ForegroundColor DarkYellow
  }
}

Write-Host "Comprobacion de progreso (sin secretos)" -ForegroundColor Cyan
Write-Host "Consulta PLAN-DE-INSTALACION.md para completar cada punto." -ForegroundColor Cyan

Revisar "uv instalado" { $null -ne (Get-Command uv -ErrorAction SilentlyContinue) } "Instala uv y vuelve a abrir PowerShell."
Revisar "Node instalado" {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if ($null -eq $node) { return $false }
  return ([int]((node --version).Trim().TrimStart('v').Split('.')[0]) -ge 20)
} "Instala Node 20 o posterior."
Revisar "Python 3.10 o posterior" {
  $python = Get-Command python -ErrorAction SilentlyContinue
  if ($null -eq $python) { return $false }
  $version = python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
  return ([version]$version -ge [version]"3.10")
} "Instala Python 3.10 o posterior."
Revisar "Wrangler disponible" { $null -ne (Get-Command npx -ErrorAction SilentlyContinue) } "Instala Node y ejecuta npm install dentro de worker/."

$toml = Join-Path "worker" "wrangler.toml"
Revisar "worker/wrangler.toml tiene database_id real" {
  if (-not (Test-Path $toml)) { return $false }
  $contenido = Get-Content -Raw $toml
  return $contenido -match 'database_id\s*=\s*"(?!00000000-0000-0000-0000-000000000000)[^"]+"'
} "Crea la D1 y pega el database_id devuelto por Wrangler."

$configLicencia = Join-Path $RutaPaquete "src\plantilla\licencia.py"
Revisar "paquete configurado sin URL de ejemplo" {
  if (-not (Test-Path $configLicencia)) { return $false }
  return (Get-Content -Raw $configLicencia) -notmatch 'https://TU-WORKER\.workers\.dev'
} "Configura API_POR_DEFECTO con la URL de tu Worker."
Revisar "paquete tiene clave publica" {
  if (-not (Test-Path $configLicencia)) { return $false }
  return (Get-Content -Raw $configLicencia) -match 'CLAVE_PUBLICA_HEX\s*=\s*"[0-9a-fA-F]{64}"'
} "Genera las claves y pega la publica hexadecimal en el paquete de plantilla."

if ($WorkerUrl) {
  Revisar "Worker responde /v1/salud" {
    $salud = Invoke-RestMethod -Uri ($WorkerUrl.TrimEnd('/') + '/v1/salud') -TimeoutSec 15
    return $salud.ok -eq $true
  } "Revisa deploy, database_id y los cuatro secretos de Cloudflare."
}

if ($NombrePaquete) {
  Revisar "paquete publicado en PyPI" {
    $resultado = Invoke-RestMethod -Uri ("https://pypi.org/pypi/{0}/json" -f $NombrePaquete) -TimeoutSec 15
    return $null -ne $resultado.info.version
  } "Publica una version nueva con uv build y uv publish."
}

if ($fallos -gt 0) {
  Write-Host "`nProgreso incompleto: $fallos comprobacion(es) requieren accion." -ForegroundColor Yellow
  exit 1
}

Write-Host "`nPreparacion tecnica completa para las comprobaciones incluidas." -ForegroundColor Green
