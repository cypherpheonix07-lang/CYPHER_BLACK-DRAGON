# AETHER Frontend Rebuild & System Audit

## 1. Existing Repository Snapshot
- **Application Name & Purpose:** AETHER — Local-First Multimodal Personal AI Operating Environment (`aether-os` v0.1.0 backend / `aether-web-hud` v0.1.0 frontend).
- **Frontend Stack (`apps/web/`):**
  - React `^19.0.0`, Vite `^6.2.0` (`6.4.6` resolved), TypeScript `^5.7.3`, Tailwind CSS `@tailwindcss/vite` `^4.0.9`.
  - State & Data: `zustand` `^5.0.3` (`useHudStore`), `@tanstack/react-query` `^5.67.1`.
  - Animation & 3D: `framer-motion` `^12.4.7`, `three` `^0.173.0`, `@react-three/fiber` `^9.8.2`, `@react-three/drei` `^10.7.9`.
  - Vision & Icons: `@mediapipe/tasks-vision` `^0.10.21`, `lucide-react` `^0.475.0`.
  - Testing: Vitest `^3.0.7` (`jsdom`, `@testing-library/react` `^16.2.0`), TypeScript `tsc --noEmit`, Vite production build.
- **Backend Stack (`backend/aether/main.py` & `services/aether_core/`):**
  - Python `3.14.6` runtime (`>=3.11` required), FastAPI `>=0.115.0`, Uvicorn, SQLAlchemy 2.0 async + `aiosqlite` (default `data/aether.db`, optional PostgreSQL+pgvector), Alembic (`services/aether_core/db/migrations/`).
  - Security: Argon2id password hashing (`argon2-cffi`), WebAuthn/Passkeys (`webauthn`), AES-256-GCM field encryption (`FieldCipher`), HS256 JWT + companion HMAC, strict SSRF filtering in `inspect_url_safely`, opt-in Sentinel presence lock.
  - Existing External SDKs: `openai>=1.55.0`, `google-genai>=1.0.0`, `anthropic>=0.40.0`, `httpx>=0.27.2`, `psutil>=6.0.0`, `langgraph>=1.0.0`.

## 2. Routing, Modules & Authentication Architecture
- **Routing (`apps/web/src/app/router.ts`):** Hash-based SPA routing (`#/<module-id>`). Previously registered 20 modules (`command-centre`, `ai-assistant`, `ai-models`, `agents`, `voice`, `gestures`, `face-recognition`, `security`, `devices`, `smart-home`, `gmail`, `calendar`, `integrations`, `automation`, `memory`, `files`, `browser`, `activity`, `analytics`, `settings`).
- **Authentication:** First-run operator registration (`POST /api/v1/auth/register`), password login (`POST /api/v1/auth/login`), recovery code reset, WebAuthn passkeys, Sentinel face verification (`POST /api/v1/sentinel/face/verify`), and `require_unlocked_session` FastAPI dependency enforcing lock boundaries on all operational routes.
- **Real-time Layer:** `RealtimeConnectionManager` (`apps/web/src/services/realtime/connectionManager.ts`) connecting to `/ws/stream` with exponential backoff, event ID deduplication, `resync` callbacks, and live `psutil` hardware telemetry frames (`telemetry_tick`).

## 3. Gaps Identified Relative to Reference Rebuild & API Testing Requirements
| Area | Existing State | Gap Addressed in Rebuild |
|---|---|---|
| Visual Identity & Composition | Pure `#000000` tilted 3-blade UI (`command-centre` only had partial top strip, no permanent top angled module bar, no oversized top-right date badge, no right-column dual analog circular gauges, no Image-1 toggleable radial launcher). | Rebuild cohesive `#05080D` -> `#090F16` dark-graphite command-centre composition with `#00D9F5` / `#168BFF` reactor, top angled navigation tabs, 5-section collapsible left sidebar, right-side clock/date/environment/provider/dual-gauge column, bottom transport bar, and radial launcher. |
| OpenAI & Gemini Key Validation | `PUT /api/v1/ai/providers/{slug}` stored AES-GCM encrypted key and unconditionally set `health_status = "configured"` without calling OpenAI or Gemini APIs. | Build dedicated backend validation, live model discovery, test execution, error classification, token/latency capture, and session-only transient vs encrypted persistence controls. |
| GitHub Repository Explorer & Testing | `connectors.py` only validated a GitHub PAT via `/user`; no repository search, metadata/README/workflow/license inspection, or engineering evaluation workspace existed. | Implement real GitHub REST API search & inspection backend (`github_provider.py`), bookmarking, read-only security/compatibility analyzer, and dedicated `GitHub Explorer` + `Repository Engineering Lab` pages. |
| Dedicated Functional Modules | Missing dedicated `API Testing Lab`, `GitHub Explorer`, `Repository Engineering Lab`, `Project Workspace`, and upgraded `Live Console` + `System Monitor` pages. | Add database models (`ProviderTestRun`, `GitHubRepoBookmark`, `ProjectWorkspaceItem`), backend routers, and complete interactive TypeScript/React pages with AbortController cancellation. |
| CI/CD Workflows | Single `ci.yml` + `release.yml`. | Expand with dedicated `.github/workflows/api-integration-tests.yml`, `security-scan.yml`, and `dependency-audit.yml`, keeping SHA pinning and read-only default permissions. |
