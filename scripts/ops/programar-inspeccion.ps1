# Programa (o quita) la inspeccion automatica de documentos en el Programador de tareas de Windows.
#   Programar cada 10 minutos:  powershell -ExecutionPolicy Bypass -File scripts\ops\programar-inspeccion.ps1
#   Otro intervalo:             ... -CadaMinutos 5
#   Ver el estado:              ... -Estado
#   Quitar la tarea:            ... -Quitar
# La tarea corre con tu usuario, solo con la sesion de Windows abierta y el equipo encendido (no guarda contrasenas ni pide administrador).
# Usa el repositorio donde esta este archivo: no cambies de rama con una ejecucion en curso.
# Este archivo se mantiene en ASCII para que Windows PowerShell 5.1 lo lea bien.
param(
  [ValidateRange(5, 120)][int]$CadaMinutos = 10,
  [switch]$Quitar,
  [switch]$Estado
)
$ErrorActionPreference = "Stop"
$name = "SoyFixo - Inspeccion de documentos"
$task = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
$log = Join-Path $env:USERPROFILE ".soyfixo\inspeccion.log"

if ($Estado) {
  if (-not $task) { Write-Host "No hay tarea programada." -ForegroundColor Yellow; exit 0 }
  $info = Get-ScheduledTaskInfo -TaskName $name
  Write-Host ("Tarea: {0} | estado: {1}" -f $name, $task.State)
  Write-Host ("Ultima ejecucion: {0} | resultado: {1} (0 = correcto)" -f $info.LastRunTime, $info.LastTaskResult)
  Write-Host ("Proxima ejecucion: {0}" -f $info.NextRunTime)
  if (Test-Path $log) { Write-Host "--- final del registro ($log)"; Get-Content $log -Tail 12 }
  exit 0
}
if ($Quitar) {
  if ($task) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; Write-Host "Tarea quitada." -ForegroundColor Green } else { Write-Host "No habia tarea programada." }
  exit 0
}

$script = Join-Path $PSScriptRoot "inspeccionar-documentos.ps1"
if (-not (Test-Path $script)) { throw "no existe $script" }
# conhost --headless evita que aparezca una ventana cada vez que corre.
$argument = "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$script`" -Programado"
$action = New-ScheduledTaskAction -Execute "conhost.exe" -Argument $argument -WorkingDirectory (Split-Path (Split-Path $PSScriptRoot))
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes $CadaMinutos) -RepetitionDuration (New-TimeSpan -Days 3650)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description "Inspecciona con ClamAV los documentos que suben los tecnicos a SoyFixo." -Force | Out-Null
Write-Host ("Listo: se ejecutara cada {0} minutos mientras tu sesion este abierta. Registro: {1}" -f $CadaMinutos, $log) -ForegroundColor Green
Write-Host "Estado: powershell -ExecutionPolicy Bypass -File scripts\ops\programar-inspeccion.ps1 -Estado"
