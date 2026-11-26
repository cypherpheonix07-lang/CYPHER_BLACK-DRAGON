# Changelog

## 0.1.0 — Phase 0–6 Full-Stack Implementation & Verification (2026-11-26)
- Audited greenfield workspace, installed 106 Python packages (including `greenlet` & `email-validator`, pinned `opencv-contrib-python<5.0` for `CascadeClassifier`), and resolved Windows App Control DLL block on `sklearn._pava_pybind` with a pure `NumPy` LOOCV k-NN gesture classifier.
- Built `services/aether_core`: 30-table SQLAlchemy schema + Alembic migration `b297abdbe239`, Argon2id/AES-256-GCM/JWT/WebAuthn security, Sentinel 8-second auto-lock state machine (`423 Locked`), OpenCV face descriptor engine, 21-landmark Gesture Studio, Voice NLU + `pyttsx3` TTS, Multi-provider AI Orchestrator + 10 agents + 128-D RAG memory, Google OAuth2 (Gmail/Calendar), HA/MQTT/Simulated Device Gateway, Automation Workflow Engine, Windows `psutil` Telemetry, Paired Loopback Companion (`:8421`), and Edge WebView2 launcher.
- Built `apps/web`: 7-image Spatial Tactical HUD (`#04070D`, `#00E5FF`, `#FF5500`, `#FF2A2A`), Three.js particle field, reactive multi-ring AETHER Core, 3D perspective wings, sweeping Sentinel radar, Auth/Lock portal, bottom tactical dock, and all 20 dedicated modules.
- Verified with `pytest` (`14/14` passed), `ruff check` (`0` errors), `vitest` (`3/3` passed), `tsc --noEmit` (`0` errors), and `vite build`.
