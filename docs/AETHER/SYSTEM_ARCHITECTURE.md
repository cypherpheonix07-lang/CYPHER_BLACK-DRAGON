# AETHER System Architecture

## 1. Architectural Pattern
AETHER is engineered as a **local-first modular monolith** with clean subsystem isolation:
- **Frontend (`apps/web`):** React 19 + TypeScript + Vite + Tailwind CSS + Framer Motion + Three.js spatial tactical HUD modeled on the 7 reference HUD aesthetics (`#04070D` void-black, `#00E5FF` cyan, `#FF5500` amber, `#FF2A2A` crimson).
- **Backend & Multimodal Core (`services/aether_core`):** Python 3.14 FastAPI + Uvicorn + WebSockets + SQLAlchemy 2.0 + Alembic + OpenCV + MediaPipe + scikit-learn + Argon2id + AES-256-GCM + WebAuthn + Multi-model AI Orchestrator + Google OAuth2 + Device Gateway + Automation Engine.
- **Windows Companion (`services/aether_core/companion` + `apps/desktop/src-tauri` scaffold):** Loopback paired companion service (`127.0.0.1:8421`) with restricted tool registry, real `psutil` hardware telemetry, and Edge WebView2 native app launcher.

## 2. Subsystem Boundaries
1. **Identity & Sentinel:** Server-side session table with independent `is_locked` enforcement (`423 Locked`), Argon2id passwords, FIDO2/WebAuthn passkeys, AES-256-GCM encrypted local face embeddings, and 8-second grace period auto-lock state machine.
2. **Voice & Motion:** Real-time browser/Python audio waveform & NLU command router + MediaPipe Hands 21-landmark extractor + `scikit-learn` custom gesture training pipeline.
3. **AI Intelligence:** Provider adapters (`OpenAI`, `Gemini`, `Anthropic`, `Ollama`, `LocalOffline`) behind backend-only secret storage, vector memory retrieval, and 10 specialized agents with policy-gated tools.
4. **Connect, Devices & Automate:** Real Google OAuth2 (Gmail/Calendar), Home Assistant REST & MQTT adapters, explicitly tagged `SIMULATED` device sandbox, and DAG automation engine.
