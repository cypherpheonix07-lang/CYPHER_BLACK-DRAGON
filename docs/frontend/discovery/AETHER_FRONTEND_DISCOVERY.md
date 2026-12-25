# AETHER Frontend Discovery & Continuation Baseline

**Date:** 2026-12-15
**Workspace:** `c:\Users\Phanindra\OneDrive\Desktop\CODING PROJECTS\CYPHER-BLACK_DRAGON`
**Checkpoint Branch:** `feat/aether-cognitive-os` (preserving all pre-redesign uncommitted changes)

## 1. Continuation State Audit (Phases & Previous Work)
- **Completed Previously:** Python FastAPI backend (`services/aether_core/` + `backend/aether/main.py` on `:8420`), integration server (`main.py` on `:8000`), unified `ModelGateway` (`services/aether_core/ai/gateway.py`), 5 specialist agent role map (`CORE`, `RESEARCH`, `ENGINEERING`, `SYSTEM`, `SECURITY`), real-time WebSocket orchestration events (`/ws/stream` et al.), Windows runner fixes, and temporary Iron-Man wireframe HUD (`apps/web/src/hud/`).
- **Superseded / To Replace:** `JarvisHudRoot` (`apps/web/src/hud/`) and monolithic `LegacyWorkspace.tsx` + `HudFrame` dual styling (hardcoded `#00E5FF`/`#04070D` inline styles).
- **Resolved Design Decisions (`/grill-me`):**
  1. Replace Iron-Man `#/hud` & `LegacyWorkspace` as the default app with a unified 6-hub AETHER Cognitive OS shell (`OVERVIEW`, `AGENTS`, `APPROVALS`, `TASKS`, `SCHEDULES`, `USAGE`) + global `Ctrl+K` Command Palette and integrated workspaces (Intelligence Chat, Memory & Context, Tool Mesh/Integrations, Simulation & Verification, Security/Sentinel Lock, Settings).
  2. Preserve existing FastAPI contracts; add non-destructive read-only/settings-backed rollups (`overview`, `executions`, `usage/summary`, `approvals/summary`, `approvals/rules`, `tasks`, `settings/budget`), with explicit `UNAVAILABLE` states where external provider rate-limit windows (`5H`/`WEEKLY`) are not exposed.
  3. Brand as `AETHER // COGNITIVE OS`, render real backend agents (5 primary specialists + toggleable extended agents from `/api/v1/ai/agents`), support `CYAN`, `BLUE`, `EMBER`, `ICE` dark palettes **plus** a WCAG AA `LIGHT` mode.
  4. Build temporary 4-concept `/#/design-lab` first, inspect multi-viewport screenshots, select winner, then prune lab & obsolete Iron-Man HUD before final validation.

## 2. Verified Technical Stack
- **Frontend (`apps/web/package.json`):** React `19.0.0`, TypeScript `5.7.3`, Vite `6.2.0`, Tailwind CSS `4.0.9`, Zustand `5.0.3`, `@tanstack/react-query` `5.67.1`, `framer-motion` `12.4.7`, `lucide-react` `0.475.0`, `@react-three/fiber` `9.8.2` + `three` `0.173.0`, Vitest `3.0.7`, Playwright `1.65.1`, Lighthouse `13.6.0`.
- **Backend (`services/aether_core/`):** FastAPI, async SQLAlchemy 2.0 + SQLite + Alembic, `psutil` telemetry, WebAuthn (`webauthn_service.py`), 8-second Sentinel face-presence grace timer (`sentinel_router.py`), `Automation` engine (`automation/engine.py`), encrypted API credentials (`crypto.py`), and `ws_hub` (`ws.py`).

## 3. Existing Frontend Limitations & Duplication Found
1. **Fragmented Visual Identity:** Two disjointed shells (`JarvisHudRoot` Iron-Man HUD vs `LegacyWorkspace` 28-tab chassis) with hardcoded hex colors instead of unified semantic tokens.
2. **Missing Operational Surfaces from Screenshots:** No unified `OVERVIEW` radial hub-and-spoke cockpit, no `AGENTS` org-tree + live transcript + handoff stream inspector, no dedicated `APPROVALS` queue/rules/hourly-decisions center, no `TASKS` Kanban board, no `SCHEDULES` 24h agent swimlane timeline, and no `USAGE` 14-day model spend + per-agent cost table.
3. **No Light Theme & Mixed Contrast:** Existing theme system only shifts RGB neon hues inside dark `#000`/`#05080D` surfaces.
4. **Hardcoded Values in Legacy Views:** Some legacy widgets (`JarvisRightColumn`) mixed static fallback text cleanly isolated in mock adapters; the new frontend must enforce clear `LIVE`, `EMPTY`, `ERROR`, or `UNAVAILABLE` states everywhere.
