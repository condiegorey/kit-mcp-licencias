param(
  [string]$NombreD1 = "licencias",
  [switch]$PrimeraVez,
  [switch]$SoloDeploy
)

# Despliega el Worker de licencias y, la primera vez, crea la base D1 y los secretos.
$ErrorActionPreference = "Stop"
Set-Location worker

if (-not $SoloDeploy) {
  npm install
  if ($LASTEXITCODE -ne 0) { Write-Error "Fallo npm install" ; exit 1 }
}

if ($PrimeraVez) {
  npx wrangler login
  npx wrangler d1 create $NombreD1
  Write-Host "Copia el database_id que devuelve y ponlo en worker/wrangler.toml" -ForegroundColor Yellow
  Read-Host "Pulsa Enter cuando este puesto"
  npx wrangler d1 execute $NombreD1 --remote --file schema.sql
  Write-Host "Ahora los cuatro secretos (se escriben a mano, no por parametro):" -ForegroundColor Cyan
  npx wrangler secret put ADMIN_TOKEN
  npx wrangler secret put SIGNING_KEY_HEX
  npx wrangler secret put COMPRAS_HMAC_SECRET
  npx wrangler secret put CLAVE_CIFRADO_KEY
}

npx wrangler deploy
if ($LASTEXITCODE -ne 0) { Write-Error "Fallo el deploy" ; exit 1 }

Write-Host "Worker desplegado. Comprueba: /v1/salud" -ForegroundColor Green
