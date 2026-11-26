# Changelog

## 0.2.0 — Python-First Engineering Directive Upgrades (2026-11-26)
- Added canonical FastAPI entry point `backend/aether/main.py`, `X-Correlation-ID` structured HTTP logging middleware, `/ready` readiness endpoint, Section 15 API aliases, and authenticated channel WebSockets (`/ws/assistant`, `/ws/voice`, `/ws/vision`, `/ws/security`, `/ws/devices`, `/ws/system`).
- Built `LangGraph` stateful agent planning & permission graph (`services/aether_core/ai/langgraph_engine.py`), `AdaptiveResourceManager` (`services/aether_core/system/resource_manager.py`), centralized `CameraManager` (`services/aether_core/vision/camera_manager.py`), `OnnxVisionSession` (`services/aether_core/vision/onnx_inference.py`), and modular Voice pipeline (`services/aether_core/voice/pipeline.py` with VAD, `Piper TTS` `synthesize_wav`, `WakeWordAdapter`, structured intents, and `faster-whisper` App-Control-aware fallback).
- Added Windows `cmd.exe` and PowerShell one-command launchers (`start_aether.bat`, `start_aether.ps1`), root `package.json` (`npm run dev`, `npm run build`, `npm test`), and Section 02 architecture/security/deployment/test docs.
- Upgraded `apps/web` with `Zustand` (`hudStore.ts`) and `@tanstack/react-query` (`QueryClientProvider` + live resource telemetry diagnostics).
- Pinned `sqlalchemy[asyncio]>=2.0.35,<2.1` (`2.0.58`) for pure-Python stability under Windows Application Control, and verified `pytest` (`19/19` passed), `ruff` (`0` errors), `python -m mypy` (`0` issues across `55` source files), `vitest` (`4/4` passed), `tsc --noEmit` (`0` errors), and `vite build` (`2056` modules).

## 0.1.0 — Phase 0–6 Full-Stack Implementation & Verification (2026-11-26)
- Initial local-first Python 3.14 backend, 30-entity database, 7-image Tactical HUD, and 20 functional modules.
