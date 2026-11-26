# AETHER Local-First Database & Secret Backup Script
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$DataDir = Join-Path $RootDir "data"
$BackupDir = Join-Path $RootDir "backups"
$Stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$Target = Join-Path $BackupDir "aether_backup_$Stamp"

if (-not (Test-Path $DataDir)) {
    Write-Output "[WARN] No data directory found to back up."
    exit 0
}

New-Item -ItemType Directory -Force -Path $Target | Out-Null
Copy-Item -Path (Join-Path $DataDir "*") -Destination $Target -Recurse -Force
Write-Output "[OK] Backup created at $Target"
