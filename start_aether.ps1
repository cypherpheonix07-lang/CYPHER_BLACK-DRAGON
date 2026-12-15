Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

if (-not (Test-Path ".env")) {
    if (Test-Path ".env.example") {
        Copy-Item ".env.example" ".env"
        Write-Output "[INFO] Created .env from .env.example"
    }
}

$PyExe = Join-Path $RootDir ".venv\Scripts\python.exe"
if (-not (Test-Path $PyExe)) {
    Write-Warning "[ERROR] .venv not found at $PyExe"
    exit 1
}

Write-Output "[AETHER] Applying database migrations..."
$prevPref = $ErrorActionPreference
$ErrorActionPreference = "Continue"
& $PyExe -m alembic upgrade head
$migExit = $LASTEXITCODE
$ErrorActionPreference = $prevPref
if ($migExit -ne 0) {
    Write-Warning "[ERROR] Alembic migration failed with exit code $migExit"
    exit $migExit
}

Write-Output "[AETHER] Launching Python Core, Windows Companion, and Desktop HUD..."
& $PyExe -m backend.aether.main --open-desktop
exit $LASTEXITCODE
