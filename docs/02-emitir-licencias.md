# 02 · Emitir y administrar licencias

Objetivo: generar la clave que se entrega al cliente y poder revocarla o liberar puntos.

## El servidor

- URL del Worker (la tuya, tras `desplegar-worker.ps1`).
- Administracion: `Authorization: Bearer <ADMIN_TOKEN>`.
- El token es un secreto del Worker (`wrangler secret put ADMIN_TOKEN`), no va en el repo.

## Emitir

Con `$env:ADMIN_TOKEN` puesto y `-Api` apuntando a tu Worker:

```powershell
.\scripts\emitir-licencia.ps1 -Api "https://mi-worker.workers.dev" -Email "cliente@dominio.com" -Nombre "Ana" -Dias 0
.\scripts\emitir-licencia.ps1 -Api "https://mi-worker.workers.dev" -Email "prueba@dominio.com" -Dias 3
```

- `-Dias 0`: permanente, no caduca.
- `-Dias 3`: prueba de 3 dias desde el primer uso (no al emitir).
- `-Max 3`: puntos (por defecto 3).

La clave solo se devuelve al emitir: guardala en ese momento.

## Listar, buscar, revocar, liberar

```powershell
.\scripts\emitir-licencia.ps1 -Api "https://..." -Accion listar
.\scripts\emitir-licencia.ps1 -Api "https://..." -Accion buscar -Email "cliente@dominio.com"
.\scripts\emitir-licencia.ps1 -Api "https://..." -Accion revocar -IdOClave "GHLP-..."
.\scripts\emitir-licencia.ps1 -Api "https://..." -Accion liberar -IdOClave "GHLP-..."
```

## La API por dentro

```powershell
$h = @{ Authorization = "Bearer $env:ADMIN_TOKEN"; "Content-Type" = "application/json" }
$cuerpo = @{ email = "cliente@dominio.com"; nombre = "Ana"; dias = 0; max = 3 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "https://mi-worker.workers.dev/v1/admin/emitir" -Headers $h -Body $cuerpo
```

Rutas: `/v1/admin/emitir`, `/v1/admin/licencias` (GET), `/v1/admin/buscar`, `/v1/admin/liberar`, `/v1/admin/revocar`, `/v1/admin/estadisticas`.

## Modelo

- 1 punto = 1 instalacion de IA, no un ordenador.
- La prueba empieza a contar en el primer `activar`.
- Revocar no borra: deja de activar y de responder.
- Si el cliente pierde la clave, se revoca y se emite otra.

