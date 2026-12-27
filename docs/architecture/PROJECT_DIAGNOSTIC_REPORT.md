# AETHER — Project Diagnostic Report

> **Historical snapshot (`2026-12-09`):** Captured prior to the `42ddabc` reorganization (`main.py` moved to `backend/integration_server.py`) and the `holo` Command Centre (`apps/web` runs **React 19**, not React 18; `JarvisHudRoot` and `LegacyWorkspace` were superseded). See root [README.md](../../README.md) and [CHANGELOG.md](../../CHANGELOG.md).

**Date:** 2026-12-09
**Workspace:** `c:\Users\Phanindra\OneDrive\Desktop\CODING PROJECTS\CYPHER-BLACK_DRAGON`

## 1. Architecture Summary
- **Backend Core (`backend/aether/main.py`, `services/aether_core/`):** FastAPI + SQLAlchemy (async SQLite + Alembic) + LangGraph/Multi-Agent Orchestrator + `ModelGateway` (`services/aether_core/ai/gateway.py`) + WebSocket Hub (`services/aether_core/api/ws.py`) + `psutil` system telemetry on port `8420`.
- **API Integration Server (`main.py`):** Dedicated FastAPI service on port `8000` probing OpenAI, Gemini, and GitHub connectivity via `/health`, `/config/status`, `/test/openai`, `/test/gemini`, `/test/github`, `/test/all`, `/test/openai/generate`, and `/test/gemini/generate`.
- **Frontend (`apps/web/`):** React 18 + TypeScript + Vite 6 + Tailwind CSS + Zustand (`useThemeStore`, `useAgentStore`) + React Three Fiber (`HudScene3D`).
  - **Holographic HUD (`apps/web/src/hud/JarvisHudRoot.tsx`):** 14-zone (`Z1`–`Z14`) layout with RGB channel token theming (`apps/web/src/hud/tokens.css`), 52-module segmented reactor ring, live Open-Meteo weather, live `:8420` telemetry with `SIM` fallback badge, and lazy-loaded Three.js background.
  - **Classic / Module Workspace (`apps/web/src/app/LegacyWorkspace.tsx`):** Full 27-module workspace including `KnowledgeLibraryView` (`knowledge`) and `ResearchWorkspaceView` (`research`).

## 2. Root Causes Identified & Fixed
1. **Windows `npm` script failures (`package.json`):** `dev:backend` and `test` used CMD-only `||`/`&&` syntax and bare `python` instead of `.venv\Scripts\python.exe`. Fixed with cross-shell Node `execSync` and explicit `.venv\Scripts\python.exe`.
2. **Runner & PowerShell Startup (`scripts/dev_runner.mjs`, `start_aether.ps1`):** `dev_runner.mjs` lacked Alembic migration pre-flight and Windows `taskkill /T /F` teardown; `start_aether.ps1` aborted under `$ErrorActionPreference = "Stop"` when Alembic wrote INFO logs to `stderr`. Fixed both.
3. **Vite Proxy Gap (`apps/web/vite.config.ts`) & CORS (`.env.example`):** Added `/ready` proxy to `:8420` and `:4173` preview origin in `.env.example`.
4. **`main.py` Event Loop Reuse Error:** `_get_client()` cached a single `httpx.AsyncClient` across closed event loops during sequential ASGI test calls. Fixed by checking `is_closed` and `asyncio.get_running_loop()`.
5. **Loopback Sandbox Proxy Interference (`tests/integration/test_live_server_and_websocket.py`):** `httpx.AsyncClient` and `websockets.connect` inherited `HTTP_PROXY` for `127.0.0.1` test calls. Fixed with `trust_env=False` and `proxy=None`.
6. **Blank Desktop `#/hud` Render (`apps/web/src/hud/tokens.css`):** `grid-template-areas` defined non-rectangular L-shapes for `z1` and `z8`, causing browsers to reject `grid-template-areas` (`areas: none`) and push all 14 zones outside the desktop viewport. Fixed by making all 14 grid areas strictly rectangular.
7. **Mobile/Tablet Boot Banner Overlap (`apps/web/src/hud/JarvisHudRoot.tsx`):** Adjusted skippable boot banner offset (`bottom-24 ... xl:bottom-16`) so it clears the bottom nav bar and desktop status line.

## 3. Verification Status
- **Backend (`compileall`, `ruff`, `mypy`, `pytest` 37/37, `verify_ci_checks.py --ci`):** `VERIFIED`
- **Frontend (`tsc --noEmit`, `eslint`, `vitest` 25/25, `vite build`, `--check-dist`):** `VERIFIED`
