# AETHER Implementation Roadmap

> **Historical snapshot (`2026-11-26`):** Archived from the repository root during the `42ddabc` docs reorganization. See also [docs/architecture/IMPLEMENTATION_ROADMAP.md](../../architecture/IMPLEMENTATION_ROADMAP.md).

1. **Phase 0 — Forensics, Architecture & Git Baseline:** Environment audit, toolchain validation, `.gitignore`, `.env.example`, `pyproject.toml`, `docker-compose.yml`, initial Git commit.
2. **Phase 1 — Core Python Backend & Database:** FastAPI app factory, WebSocket gateway, 27-entity SQLAlchemy schema, Alembic migrations, Argon2id + WebAuthn + JWT + AES-256-GCM crypto, rate limiting, audit logging.
3. **Phase 2 — Multimodal Python Engines:** Sentinel 8s state machine & face embedding comparator, MediaPipe + scikit-learn Gesture Studio, Voice NLU + TTS + mic adapters, Multi-provider AI Orchestrator + 10 Agents + RAG Vector Memory.
4. **Phase 3 — Integrations, Devices & Automation:** Real Google OAuth2 (Gmail/Calendar), Home Assistant & MQTT + explicitly simulated sandbox, Windows `psutil`/Win32 Companion, Automation Workflow Engine.
5. **Phase 4 — 7-Image Spatial HUD Frontend:** Void-black `#04070D` + Electric Cyan `#00E5FF` + Amber `#FF5500` + Crimson `#FF2A2A` tactical UI, 3D perspective wings, animated multi-ring AETHER Core, WebSocket live telemetry, bottom tactical dock.
6. **Phase 5 — 20 Dedicated Modules & Interactive Studios:** Login/Enrollment screen, 8s Lock Overlay, Live Voice & Gesture Studios, AI Chat & Agent Command, Gmail/Calendar/Integrations, Devices/Smart Home, Automation Studio, Memory/Files/Browser/Timeline/Analytics/Settings.
7. **Phase 6 — Desktop Launcher, Tests & Hardening:** Windows Edge/WebView2 app launcher + tray companion, Tauri 2 scaffold, pytest (unit, integration, security) + Vitest + Vite production build + Playwright UI verification.
