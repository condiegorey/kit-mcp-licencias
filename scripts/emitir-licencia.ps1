param(
  [Parameter(Mandatory = $true)][string]$Api,
  [ValidateSet("emitir", "listar", "buscar", "revocar", "liberar", "estadisticas")][string]$Accion = "emitir",
  [string]$Email = "",
  [string]$Nombre = "",
  [int]$Dias = 0,
  [int]$Max = 3,
  [string]$IdOClave = ""
)

# Habla con el Worker de licencias. El token de administracion va en $env:ADMIN_TOKEN.
$token = $env:ADMIN_TOKEN
if (-not $token) { Write-Error "Falta ADMIN_TOKEN. Ponlo asi: `$env:ADMIN_TOKEN=..." ; exit 1 }
$base = $Api.TrimEnd("/")
$cab = @{ Authorization = "Bearer $token"; "Content-Type" = "application/json" }

try {
  switch ($Accion) {
    "emitir" {
      $cuerpo = @{ email = $Email; nombre = $Nombre; dias = $Dias; max = $Max } | ConvertTo-Json -Compress
      $r = Invoke-RestMethod -Method Post -Uri "$base/v1/admin/emitir" -Headers $cab -Body $cuerpo
      Write-Host "Clave (guardala ahora, no se puede releer):" -ForegroundColor Yellow
      Write-Host ("  " + $r.clave) -ForegroundColor Green
      Write-Host ("  tipo=" + $r.tipo + " dias=" + $r.dias + " max=" + $r.max)
    }
    "listar" { Invoke-RestMethod -Method Get -Uri "$base/v1/admin/licencias" -Headers $cab | ConvertTo-Json -Depth 6 }
    "buscar" {
      $cuerpo = @{ email = $Email } | ConvertTo-Json -Compress
      Invoke-RestMethod -Method Post -Uri "$base/v1/admin/buscar" -Headers $cab -Body $cuerpo | ConvertTo-Json -Depth 6
    }
    "revocar" {
      $cuerpo = @{ id_o_clave = $IdOClave } | ConvertTo-Json -Compress
      Invoke-RestMethod -Method Post -Uri "$base/v1/admin/revocar" -Headers $cab -Body $cuerpo | ConvertTo-Json
    }
    "liberar" {
      $cuerpo = @{ id_o_clave = $IdOClave } | ConvertTo-Json -Compress
      Invoke-RestMethod -Method Post -Uri "$base/v1/admin/liberar" -Headers $cab -Body $cuerpo | ConvertTo-Json
    }
    "estadisticas" { Invoke-RestMethod -Method Post -Uri "$base/v1/admin/estadisticas" -Headers $cab -Body "{}" | ConvertTo-Json }
  }
} catch {
  $codigo = $_.Exception.Response.StatusCode.value__
  Write-Error ("Error " + $codigo + ": " + $_.ErrorDetails.Message)
  exit 1
}
