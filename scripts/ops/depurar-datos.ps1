# Depuracion de datos vencidos (politica de privacidad). Sin -Ejecutar SOLO informa; no borra nada.
#   powershell -ExecutionPolicy Bypass -File scripts\ops\depurar-datos.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\ops\depurar-datos.ps1 -Ejecutar
# El borrado es irreversible: haz un respaldo antes. Usa el mismo archivo de secretos que la inspeccion, fuera del repositorio.
# Este archivo se mantiene en ASCII para que Windows PowerShell 5.1 lo lea bien.
param(
  [string]$EnvFile = (Join-Path $env:USERPROFILE ".soyfixo\inspeccion.env"),
  [switch]$Ejecutar
)
$ErrorActionPreference = "Stop"
if (-not (Test-Path $EnvFile)) { Write-Host "NO SE EJECUTO: falta $EnvFile" -ForegroundColor Red; exit 1 }
$allowed = "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "FIXO_INSPECTION_PROJECT"
$values = @{}
foreach ($line in Get-Content -Path $EnvFile -Encoding UTF8) {
  if ($line -match '^\s*([A-Z_][A-Z_0-9]*)\s*=\s*(.*?)\s*$') { $values[$Matches[1]] = $Matches[2].Trim('"', "'") }
}
foreach ($name in $allowed) { if (-not $values[$name]) { Write-Host "NO SE EJECUTO: falta $name en $EnvFile" -ForegroundColor Red; exit 1 } }
if ($Ejecutar -and (Read-Host "Se borraran de forma irreversible los documentos vencidos. Escribe BORRAR para continuar") -cne "BORRAR") { Write-Host "Cancelado."; exit 0 }

foreach ($name in $allowed) { Set-Item -Path "Env:$name" -Value $values[$name] }
Push-Location (Resolve-Path (Join-Path $PSScriptRoot "..\.."))
try {
  $arguments = @("scripts\retention.mjs"); if ($Ejecutar) { $arguments += "--ejecutar" }
  & node @arguments
  $code = $LASTEXITCODE
} finally {
  Pop-Location
  foreach ($name in $allowed) { Remove-Item -Path "Env:$name" -ErrorAction SilentlyContinue }
}
exit $code
