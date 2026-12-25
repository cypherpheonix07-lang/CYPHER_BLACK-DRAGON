# AETHER — Windows Terminal Diagnostics

## 1. Environment Findings
- **OS:** Windows (`win32`)
- **Python:** Python 3.14.6 in `.venv\Scripts\python.exe`
- **Node.js:** v24.19.0
- **Shells Tested:** Windows PowerShell 5.1 & Windows CMD

## 2. Terminal Issues & Fixes

| Issue | Root Cause | Fix Applied |
|---|---|---|
| `npm run dev:backend` / `npm test` failed in PowerShell 5.1 | `package.json` used `||` and `&&` bash/CMD chaining and relied on global `python` instead of `.venv\Scripts\python.exe`. | Replaced with Node `execSync` scripts invoking `.venv\Scripts\python.exe` directly (`package.json`). |
| `start_aether.ps1` aborted during Alembic migration | `$ErrorActionPreference = "Stop"` treated Alembic's `stderr` INFO output as a terminating PowerShell NativeCommandError. | Wrapped Alembic call cleanly and checked `$LASTEXITCODE` (`start_aether.ps1`). |
| `.venv\Scripts\pytest.exe` & `.venv\Scripts\mypy.exe` blocked by Windows Application Control | Direct `.exe` shims in `.venv\Scripts\` triggered Windows App Control policy. | Always invoke via `.venv\Scripts\python.exe -m pytest` and `.venv\Scripts\python.exe -m mypy`. |
| `scripts/dev_runner.mjs` left orphan Python/Vite child processes on Ctrl+C | Standard SIGTERM did not terminate child process trees on Windows. | Added `.venv\Scripts\python.exe` check, `alembic upgrade head`, and `taskkill /T /F` teardown on Windows. |
| Loopback `httpx` / `websockets` calls failed with 400 under local `HTTP_PROXY` | System `HTTP_PROXY` intercepted `127.0.0.1` traffic in integration tests. | Passed `trust_env=False` (`httpx`) and `proxy=None` (`websockets`) in tests. |

## 3. Corrected Terminal Commands

### PowerShell 5.1
```powershell
Set-Location "c:\Users\Phanindra\OneDrive\Desktop\CODING PROJECTS\CYPHER-BLACK_DRAGON"
& .\.venv\Scripts\python.exe -m alembic upgrade head
& .\.venv\Scripts\python.exe -m backend.aether.main
# Separate terminal for Integration API server (optional/all-in-one):
& .\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
# Separate terminal for Frontend:
Set-Location "apps\web"
npm run dev
```

### Windows CMD
```cmd
cd /d "c:\Users\Phanindra\OneDrive\Desktop\CODING PROJECTS\CYPHER-BLACK_DRAGON"
.venv\Scripts\python.exe -m alembic upgrade head
.venv\Scripts\python.exe -m backend.aether.main
```

### Port & Process Inspection
- **PowerShell:** `Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in 5173,4173,8420,8000 }`
- **CMD:** `netstat -ano | findstr ":5173 :4173 :8420 :8000"`
