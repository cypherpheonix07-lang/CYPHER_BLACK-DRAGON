# AETHER Python Backend Architecture

## Entry Points
- **Canonical Entry Point:** `backend/aether/main.py` (exports ASGI `app` + `run()`).
- **Core Package (`services/aether_core`):**
  - `config.py` — Typed `pydantic-settings` config + auto-bootstrapped local cryptographic bundle.
  - `crypto.py` — Argon2id (`argon2-cffi`), AES-256-GCM field cipher, HS256 JWT, HMAC companion pairing tokens.
  - `system/resource_manager.py` — Adaptive RAM/CPU/ONNX Runtime provider probe & model tiering.
  - `db/` — Async SQLAlchemy 2.0 engine, 30 ORM entities, Alembic migrations, idempotent bootstrap seeding.
  - `security/` — Rate limiter, `423 Locked` session dependency, WebAuthn FIDO2 ceremony service, audit logger.
  - `vision/` — Centralized `CameraManager`, OpenCV local face descriptor comparator, 8s `SentinelManager`, 21-landmark `GestureEngine` + LOOCV `CustomGestureModel`.
  - `voice/` — `AudioDeviceManager`, `VoiceActivityDetector`, `SpeechToTextEngine` (`faster-whisper`), `TextToSpeechEngine` (`Piper` / `pyttsx3`), `IntentRecognitionEngine`, `VoiceCommandRouter`, `WakeWordAdapter`.
  - `ai/` — `LangGraph` stateful orchestrator + multi-provider adapters (`OpenAI`, `Gemini`, `Anthropic`, `Ollama`, `LocalOffline`) + 10 specialized agents + 128-D RAG memory.
  - `integrations/` — Real Google OAuth2 (Gmail/Calendar), token-verified GitHub/GitLab/Notion/Slack connectors, SSRF-safe URL inspector.
  - `devices/` & `automation/` — Home Assistant REST, MQTT (`paho-mqtt`), labeled `[SIMULATED]` sandbox, and `TRIGGER -> CONDITION -> AI -> ACTION` engine.
  - `companion/` — Live `psutil` hardware telemetry, restricted loopback tool server (`:8421`), Edge WebView2 native desktop launcher.
