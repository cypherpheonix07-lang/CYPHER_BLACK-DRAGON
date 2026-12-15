@echo off
setlocal
cd /d "%~dp0"

if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
        echo [INFO] Created .env from .env.example
    )
)

if not exist ".venv\Scripts\python.exe" (
    echo [ERROR] Python .venv not found. Run: uv venv && uv pip install -e ".[dev]"
    exit /b 1
)

echo [AETHER] Applying database migrations...
".venv\Scripts\python.exe" -m alembic upgrade head
if errorlevel 1 (
    echo [ERROR] Alembic migration failed.
    exit /b 1
)

echo [AETHER] Launching Python Core, Windows Companion, and Edge WebView2 HUD...
".venv\Scripts\python.exe" -m backend.aether.main --open-desktop
