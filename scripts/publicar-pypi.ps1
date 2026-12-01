param([string]$Paquete = "paquete")

# Publica el paquete en PyPI. Necesita UV_PUBLISH_TOKEN en el entorno.
$ErrorActionPreference = "Stop"
Set-Location $Paquete

if (-not $env:UV_PUBLISH_TOKEN) { Write-Error "Falta UV_PUBLISH_TOKEN (token de PyPI)." ; exit 1 }

$version = (Select-String -Path "pyproject.toml" -Pattern '^version = "(.*)"').Matches[0].Groups[1].Value
Write-Host ("Publicando version " + $version) -ForegroundColor Cyan

if (Test-Path "dist") { Remove-Item "dist" -Recurse -Force }
uv build
if ($LASTEXITCODE -ne 0) { Write-Error "Fallo uv build" ; exit 1 }
Get-ChildItem dist | ForEach-Object { Write-Host ("  " + $_.Name) }

uv publish
if ($LASTEXITCODE -ne 0) { Write-Error "Fallo uv publish" ; exit 1 }

Write-Host ("Publicado. Comprueba: https://pypi.org/project/" + ((Select-String -Path "pyproject.toml" -Pattern '^name = "(.*)"').Matches[0].Groups[1].Value) + "/" + $version + "/") -ForegroundColor Green
