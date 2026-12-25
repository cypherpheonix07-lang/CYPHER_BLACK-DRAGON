# AETHER Local-First Deployment Guide

## Prerequisites
- Python 3.11+ (tested on Python 3.14.6 via `uv` in `.venv`)
- Node.js 20+ & npm (tested on Node v24.19.0)
- Optional: Docker Desktop (for `docker-compose.yml` PostgreSQL/pgvector, Redis, Mosquitto MQTT)
- Optional: Ollama (for offline neural LLM inference)

## Quick Start (Local-First Windows)
1. Activate `.venv` or run via `.venv\Scripts\python.exe`.
2. Copy `.env.example` to `.env` and add any optional API keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`).
3. Run database migrations: `.venv\Scripts\alembic.exe upgrade head`.
4. Build web HUD: `cd apps/web && npm install && npm run build`.
5. Launch AETHER server + desktop window: `.venv\Scripts\python.exe -m services.aether_core.cli serve --open-desktop`.

## Backup & Restore
- Backup local database & secret metadata: copy `data/aether.db` and `data/.aether_secrets.json` (encrypted key store) using `scripts/backup_aether.ps1`.
- Restore: stop AETHER, restore both files, restart AETHER.
