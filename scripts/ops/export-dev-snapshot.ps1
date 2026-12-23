<#
 Crea una copia del proyecto SIN historial de git para entregar a un desarrollador externo.
 - Usa sólo archivos versionados (git archive de HEAD): nunca incluye .env, node_modules ni archivos sin versionar.
 - Quita todo lo listado en ops/dev-export.exclude.
 - Revisa que no queden claves ni rutas personales y crea un repositorio nuevo con UN solo commit.
 - NO sube nada a GitHub: te imprime los pasos. Uso:  powershell -File scripts/ops/export-dev-snapshot.ps1 -OutDir C:\Git\soyfixo-dev
#>
param([Parameter(Mandatory = $true)][string]$OutDir)
$ErrorActionPreference = "Stop"
$root = (git rev-parse --show-toplevel).Trim()
Set-Location $root
if (git status --porcelain --untracked-files=no) { Write-Host "Aviso: hay cambios sin commit; la copia se genera desde el último commit (HEAD), no desde tu carpeta de trabajo." -ForegroundColor Yellow }
if ((Test-Path $OutDir) -and (Get-ChildItem $OutDir -Force | Select-Object -First 1)) { throw "$OutDir ya existe y no está vacío. Elige una carpeta nueva." }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$tar = Join-Path ([IO.Path]::GetTempPath()) ("soyfixo-export-" + [guid]::NewGuid().ToString("N") + ".tar")
git archive --format=tar -o $tar HEAD
if ($LASTEXITCODE -ne 0) { throw "git archive falló." }
& "$env:SystemRoot\System32\tar.exe" -xf $tar -C $OutDir
if ($LASTEXITCODE -ne 0) { throw "No se pudo extraer el archivo (tar)." }
Remove-Item $tar -Force

$rules = Get-Content (Join-Path $root "ops/dev-export.exclude") | Where-Object { $_.Trim() -and -not $_.TrimStart().StartsWith("#") } | ForEach-Object { $_.Trim() }
foreach ($rule in $rules) {
  $target = Join-Path $OutDir ($rule.TrimEnd("/") -replace "/", "\")
  if ($rule -match "[\*\?]") { Get-ChildItem -Path $target -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force }
  elseif (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Recurse -Force }
}

# Revisión de seguridad sobre lo que SÍ se entrega.
$bad = @()
$patterns = @("sk_live", "sk_test", "eyJhbGciOi[A-Za-z0-9_-]{20,}", "re_[A-Za-z0-9]{20,}", "AKIA[0-9A-Z]{12,}", "BEGIN [A-Z ]*PRIVATE KEY", "C:\\Users\\sebag", "seba\.guerrero", "rjzyqdhotcshvbdcrgon")
Get-ChildItem $OutDir -Recurse -File -Force | Where-Object { $_.Name -ne "package-lock.json" -and $_.Length -lt 2MB } | ForEach-Object {
  $f = $_.FullName
  foreach ($p in $patterns) { if (Select-String -LiteralPath $f -Pattern $p -Quiet -ErrorAction SilentlyContinue) { $bad += "$f  <- $p" } }
}
if ($bad.Count) { Write-Host "REVISAR antes de entregar:" -ForegroundColor Yellow; $bad | ForEach-Object { Write-Host "  $_" } }
else { Write-Host "Revisión de claves y rutas personales: sin hallazgos." -ForegroundColor Green }

Set-Location $OutDir
git init -q -b main
git add -A
git -c user.name="SoyFixo" -c user.email="dev@soyfixo.invalid" commit -q -m "Initial snapshot for external developer"
$n = (git ls-files | Measure-Object).Count
Write-Host "Copia lista en $OutDir ($n archivos, 1 commit, sin historial)."
Write-Host "Siguiente paso (manual): crea un repositorio PRIVADO nuevo en GitHub y sube esta copia. Ver docs/owner/INTEGRAR_DESARROLLADOR.md."
