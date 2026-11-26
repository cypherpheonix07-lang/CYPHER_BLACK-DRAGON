# AETHER Local Deployment Guide

## Windows Command Prompt (`cmd.exe`) / PowerShell Quick Launch
1. Double-click or run `start_aether.bat` (from `cmd.exe`) or `.\start_aether.ps1` (from PowerShell).
2. Or manually in `cmd.exe`:
   ```bat
   if not exist .env copy .env.example .env
   .\.venv\Scripts\alembic.exe upgrade head
   .\.venv\Scripts\python.exe -m backend.aether.main --open-desktop
   ```
3. Optional Docker infrastructure (`PostgreSQL + pgvector`, `Redis`, `Mosquitto`):
   ```bat
   docker compose up -d postgres redis mqtt
   ```
   Then set `DATABASE_URL=postgresql+psycopg://aether:aether_local_dev@127.0.0.1:5432/aether` in `.env` and run Alembic migrations.

## Root NPM Convenience Scripts
- `npm run dev` — Starts both Python FastAPI backend (`:8420`) and Vite dev HUD (`:5173`).
- `npm run build` — Runs `tsc --noEmit` and builds `apps/web/dist`.
- `npm test` — Runs Python `pytest` and frontend `vitest`.
