# AETHER — Windows Startup Guide

## 1. Prerequisites
- Python virtual environment at `.venv\` (`python --version` -> 3.14.6)
- Node.js (`node --version` -> v24.19.0) with `apps/web/node_modules` installed
- Local `.env` configured (do not commit `.env`)

## 2. All-in-One Development Startup (Recommended)
Starts FastAPI backend (`8420`), Integration API server (`8000`), and Vite dev server (`5173`):

**PowerShell / CMD:**
```powershell
Set-Location "c:\Users\Phanindra\OneDrive\Desktop\CODING PROJECTS\CYPHER-BLACK_DRAGON"
npm run dev
```
*(Or use `.\start_aether.ps1` in PowerShell.)*

## 3. Manual Multi-Terminal Startup

### Terminal 1 — FastAPI Backend (`8420`)
```powershell
Set-Location "c:\Users\Phanindra\OneDrive\Desktop\CODING PROJECTS\CYPHER-BLACK_DRAGON"
& .\.venv\Scripts\python.exe -m alembic upgrade head
& .\.venv\Scripts\python.exe -m backend.aether.main
```

### Terminal 2 — Provider & Integration Server (`8000`, optional)
```powershell
Set-Location "c:\Users\Phanindra\OneDrive\Desktop\CODING PROJECTS\CYPHER-BLACK_DRAGON"
& .\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

### Terminal 3 — Frontend (`5173` dev or `4173` preview)
```powershell
Set-Location "c:\Users\Phanindra\OneDrive\Desktop\CODING PROJECTS\CYPHER-BLACK_DRAGON\apps\web"
npm run dev
# Or production preview after npm run build:
node .\node_modules\vite\bin\vite.js preview --host :: --port 4173
```

## 4. Verification & Troubleshooting Commands
- **Check Listening Ports (PowerShell):** `Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in 5173,4173,8420,8000 }`
- **Check Listening Ports (CMD):** `netstat -ano | findstr ":5173 :4173 :8420 :8000"`
- **Backend Tests:** `& .\.venv\Scripts\python.exe -m pytest tests -v`
- **Frontend Tests:** `Set-Location apps\web; npx vitest run --no-file-parallelism`
- **Stop Process Safely (PowerShell):** `Stop-Process -Id <PID>`
