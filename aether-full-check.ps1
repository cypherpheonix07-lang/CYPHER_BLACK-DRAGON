[CmdletBinding()]
param(
    [switch]$ForceInstall,
    [switch]$SkipPythonInstall,
    [switch]$SkipPlaywrightInstall,
    [switch]$Start
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $RepoRoot

function Assert-LastExit([string]$Message) {
    if ($LASTEXITCODE -ne 0) {
        throw $Message
    }
}

function Test-SystemChromeInstalled {
    $candidates = @(
        (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) {
            return $true
        }
    }
    return $false
}

function Test-WebModulesInSync {
    param(
        [string]$LockPath,
        [string]$NodeModulesPath
    )
    $installedLock = Join-Path $NodeModulesPath '.package-lock.json'
    if (!(Test-Path -LiteralPath $NodeModulesPath) -or !(Test-Path -LiteralPath $installedLock)) {
        return $false
    }
    $stampPath = Join-Path $NodeModulesPath '.aether-lock.sha256'
    $currentHash = (Get-FileHash -LiteralPath $LockPath -Algorithm SHA256).Hash
    if (Test-Path -LiteralPath $stampPath) {
        $savedHash = (Get-Content -LiteralPath $stampPath -Raw).Trim()
        return $savedHash -eq $currentHash
    }
    # No stamp yet: trust existing .package-lock.json if at least as new as package-lock.json
    $lockTime = (Get-Item -LiteralPath $LockPath).LastWriteTimeUtc
    $installedTime = (Get-Item -LiteralPath $installedLock).LastWriteTimeUtc
    return $installedTime -ge $lockTime
}

function Save-WebLockStamp {
    param(
        [string]$LockPath,
        [string]$NodeModulesPath
    )
    if (Test-Path -LiteralPath $NodeModulesPath) {
        $stampPath = Join-Path $NodeModulesPath '.aether-lock.sha256'
        $currentHash = (Get-FileHash -LiteralPath $LockPath -Algorithm SHA256).Hash
        Set-Content -LiteralPath $stampPath -Value $currentHash -NoNewline
    }
}

# 1. Preflight
foreach ($required in @('.git', 'pyproject.toml', 'apps\web\package.json', 'apps\web\package-lock.json')) {
    if (!(Test-Path -LiteralPath $required)) {
        throw "Required AETHER project file is missing: $required"
    }
}

foreach ($tool in @('git', 'node', 'npm.cmd')) {
    if (!(Get-Command $tool -ErrorAction SilentlyContinue)) {
        throw "$tool must be installed and available in PATH."
    }
}

Write-Host 'Branch:'
git branch --show-current
Write-Host 'Working tree:'
git status --short
Write-Host ('Node: ' + (& node --version))
Write-Host ('npm:  ' + (& npm.cmd --version))

# 2. Python >= 3.11 virtual environment
$venvPython = Join-Path $RepoRoot '.venv\Scripts\python.exe'
if (!(Test-Path -LiteralPath $venvPython)) {
    if (Get-Command py -ErrorAction SilentlyContinue) {
        & py -3 -m venv .venv
    } elseif (Get-Command python -ErrorAction SilentlyContinue) {
        & python -m venv .venv
    } else {
        throw 'Python 3.11 or newer is required.'
    }
    Assert-LastExit 'Virtual environment creation failed.'
}

$py = (Resolve-Path -LiteralPath $venvPython).Path
$pyVersion = (& $py -c 'import sys; print(str(sys.version_info.major)+chr(46)+str(sys.version_info.minor))').Trim()
if (!$pyVersion -or [version]$pyVersion -lt [version]'3.11') {
    throw "Python 3.11 or newer is required (found: $pyVersion)."
}
Write-Host "Python venv: $pyVersion"

# 3. Bootstrap .env without overwriting or printing secret values
if (!(Test-Path -LiteralPath '.env') -and (Test-Path -LiteralPath '.env.example')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env'
    Write-Host 'Created .env from .env.example.'
}

# 4. Dependencies
if (!$SkipPythonInstall) {
    & $py -m pip install --upgrade pip
    Assert-LastExit 'pip upgrade failed.'
    & $py -m pip install -e '.[dev]'
    Assert-LastExit 'Python dependency installation failed.'
} else {
    Write-Host 'Skipping Python dependency install (-SkipPythonInstall).'
}

$webPath = Join-Path $RepoRoot 'apps\web'
$webLock = Join-Path $webPath 'package-lock.json'
$webModules = Join-Path $webPath 'node_modules'

if ($ForceInstall -or !(Test-WebModulesInSync -LockPath $webLock -NodeModulesPath $webModules)) {
    Write-Host 'Installing frontend dependencies with npm ci...'
    & npm.cmd --prefix apps/web ci
    Assert-LastExit 'Frontend dependency installation failed.'
    Save-WebLockStamp -LockPath $webLock -NodeModulesPath $webModules
} else {
    Write-Host 'Skipping npm ci (apps/web/node_modules matches package-lock.json).'
    Save-WebLockStamp -LockPath $webLock -NodeModulesPath $webModules
}

# 5. Python hygiene, lint, typecheck, and tests
& $py scripts/verify_ci_checks.py --ci
Assert-LastExit 'Repository security checks failed.'

& $py -m ruff check backend services tests scripts
Assert-LastExit 'Ruff checks failed.'

& $py -m mypy backend services
Assert-LastExit 'Mypy checks failed.'

$hadAetherEnv = Test-Path Env:AETHER_ENV
$prevAetherEnv = $env:AETHER_ENV
try {
    $env:AETHER_ENV = 'test'
    & $py -m pytest tests -v
    Assert-LastExit 'Python tests failed.'
} finally {
    if ($hadAetherEnv) {
        $env:AETHER_ENV = $prevAetherEnv
    } else {
        Remove-Item Env:AETHER_ENV -ErrorAction SilentlyContinue
    }
}

# 6. Frontend typecheck, unit tests, production build, and dist asset check (sequential)
& npm.cmd --prefix apps/web run typecheck
Assert-LastExit 'TypeScript typecheck failed.'

& npm.cmd --prefix apps/web run test
Assert-LastExit 'Vitest tests failed.'

& npm.cmd --prefix apps/web run build
Assert-LastExit 'Frontend build failed.'

& $py scripts/verify_ci_checks.py --check-dist
Assert-LastExit 'Frontend asset verification failed.'

# 7. Playwright E2E against built preview
if (!$SkipPlaywrightInstall) {
    if (Test-SystemChromeInstalled) {
        Write-Host 'System Chrome detected; skipping playwright install chrome.'
    } else {
        Push-Location -LiteralPath $webPath
        try {
            & npx.cmd playwright install chrome
            Assert-LastExit 'Playwright Chrome installation failed.'
        } finally {
            Pop-Location
        }
    }
} else {
    Write-Host 'Skipping Playwright Chrome install (-SkipPlaywrightInstall).'
}

if (Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue) {
    throw 'Port 4173 is already in use.'
}

$viteBin = Join-Path $webModules 'vite\bin\vite.js'
$quotedViteBin = '"' + $viteBin + '"'
$preview = Start-Process -FilePath 'node' -ArgumentList @($quotedViteBin, 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort') -WorkingDirectory $webPath -PassThru -WindowStyle Hidden
try {
    $ready = $false
    for ($i = 0; $i -lt 45 -and !$ready; $i++) {
        if ($preview.HasExited) {
            throw 'Vite preview exited unexpectedly.'
        }
        try {
            $null = Invoke-WebRequest -Uri 'http://127.0.0.1:4173' -UseBasicParsing -TimeoutSec 2
            $ready = $true
        } catch {
            Start-Sleep -Seconds 1
        }
    }
    if (!$ready) {
        throw 'Vite preview failed to start.'
    }

    Push-Location -LiteralPath $webPath
    try {
        & npx.cmd playwright test
        Assert-LastExit 'Playwright E2E tests failed.'
    } finally {
        Pop-Location
    }
} finally {
    if ($preview -and !$preview.HasExited) {
        Stop-Process -Id $preview.Id -Force -ErrorAction SilentlyContinue
    }
}

# 8. Optional Tauri Rust check
if (Get-Command cargo -ErrorAction SilentlyContinue) {
    & cargo check --manifest-path 'apps\desktop\src-tauri\Cargo.toml'
    Assert-LastExit 'Tauri compilation check failed.'
}

Write-Host 'All checks passed.'

if ($Start) {
    Write-Host 'Starting AETHER (-Start)...'
    & node scripts/dev_runner.mjs
    Assert-LastExit 'AETHER dev runner exited with error.'
}
