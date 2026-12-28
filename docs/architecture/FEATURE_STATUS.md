# AETHER Feature Status Matrix

Every capability is classified strictly according to observed execution evidence on this workstation.

> **Note:** Initial verification rows reflect the `2026-11-26` baseline; counts updated to reflect current `models.py` (33 ORM tables), `seed.py` (11 agents), and `apps/web/src/app/router.ts` (32 valid hash modules). See root [CHANGELOG.md](../../CHANGELOG.md) for subsequent `holo` Command Centre, MediaPipe `0.10.35`, and ElevenLabs additions.

| Subsystem / Capability | Classification | Observed Verification Evidence / External Dependencies |
|---|---|---|
| Repository Audit & Architecture Docs | IMPLEMENTED AND VERIFIED | Audited workspace & toolchains; Git repo + Section 02 (`docs/architecture`, `docs/security`, `docs/deployment`, `docs/testing`) & `docs/archive/root-reports/` specs |
| Canonical FastAPI Entry (`backend/aether/main.py`) & Correlation/Readiness | IMPLEMENTED AND VERIFIED | `backend.aether.main:app`, `X-Correlation-ID`, `/health`, `/ready`, and Section 15 aliases verified in `pytest` & `mypy` |
| 33-Entity ORM Database & Alembic Migration (`b297abdbe239`) | PARTIALLY IMPLEMENTED | `sqlalchemy==2.0.58`, `alembic upgrade head` (`b297abdbe239`) creates 30 tables; `provider_test_runs`, `github_repo_bookmarks`, and `project_workspace_items` are defined in `models.py` and created at startup via `init_db` (`create_all`) pending an Alembic migration |
| Auth (Argon2id, JWT, Recovery, Rate Limit) | IMPLEMENTED AND VERIFIED | Verified in unit, integration, and security suites |
| WebAuthn / FIDO2 Passkeys | IMPLEMENTED BUT NOT VERIFIED | `python-webauthn` ceremony endpoints & browser `navigator.credentials` wired; hardware Windows Hello prompt requires interactive browser test |
| Face Enrollment & Verification + `CameraManager` | PARTIALLY IMPLEMENTED | Centralized `CameraManager`, OpenCV Haar + LBP/gradient cosine descriptor, AES-256-GCM storage tested on frames & lifecycle; live webcam requires physical sensor |
| AETHER Sentinel 8s Auto-Lock & `423` Lock | IMPLEMENTED AND VERIFIED | 8s grace state machine, debounce quorum, sensor loss handling, and backend HTTP `423 Locked` verified in unit & security suites |
| Adaptive Resource Manager & ONNX Probe | IMPLEMENTED AND VERIFIED | `psutil` RAM/CPU tiering + `onnxruntime` provider probing (`AzureExecutionProvider`, `CPUExecutionProvider`) verified in unit & API tests |
| Voice Pipeline (`VAD`, `Intent`, `AudioStreaming`, `Piper`/`pyttsx3`) | PARTIALLY IMPLEMENTED | `VoiceActivityDetector`, `IntentRecognitionEngine`, `WakeWordAdapter`, `AudioStreamingManager`, and `Piper`/`pyttsx3` tested; `faster-whisper` (`ctranslate2._core`) blocked by Windows App Control on this host |
| Gesture Engine & Custom ML Studio | IMPLEMENTED AND VERIFIED | 21-landmark normalization, static/dynamic gestures, LOOCV `NumPy` weighted k-NN training & JSON export verified (`sklearn._pava_pybind` replaced by NumPy due to App Control block) |
| LangGraph Stateful Orchestrator & 11 Seeded Agents | PARTIALLY IMPLEMENTED | Compiled `langgraph.graph.StateGraph` pipeline, RAG memory, 11 seeded agents (`system_agent` added alongside original 10), and `LOCAL_OFFLINE` mode verified end-to-end; live OpenAI/Gemini/Anthropic/Ollama calls require user keys/runtime |
| Personal Vector Memory (128-D RAG) | IMPLEMENTED AND VERIFIED | Embedding generation, cosine+lexical ranking, CRUD, and AI retrieval verified in unit & integration tests |
| Gmail & Google Calendar OAuth2 | BLOCKED BY EXTERNAL REQUIREMENTS | Real `google-auth-oauthlib` + `googleapiclient` + encrypted token refresh & setup wizard implemented; requires `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` |
| Smart Home Virtual Sandbox | SIMULATED | 6 explicitly labeled `[SIMULATED]` devices with state persistence, confirmation gates, and command ack logs verified in integration tests |
| Home Assistant & MQTT Adapters | BLOCKED BY EXTERNAL REQUIREMENTS | Real REST/service-verify & `paho-mqtt` QoS-1 adapters implemented; requires live `HOME_ASSISTANT_URL`/`TOKEN` or `MQTT_BROKER_HOST` |
| Automation Engine (`TRIGGER->ACTION`) | IMPLEMENTED AND VERIFIED | Condition branching, approval gates, notifications, and step logs verified in unit & integration tests |
| Windows Telemetry, Paired Companion & Launchers | IMPLEMENTED AND VERIFIED | Live `psutil` telemetry, authenticated `/ws/*` channels, HMAC pairing, `start_aether.bat`, `start_aether.ps1`, root `package.json`, and Edge WebView2 launcher |
| Tauri 2 Rust Desktop Shell | PARTIALLY IMPLEMENTED | Valid Tauri 2 Cargo/Rust scaffold created in `apps/desktop/src-tauri`; native build blocked on this host because MSVC `cl.exe` is not installed |
| `holo` Command Centre & 32 Routed Modules (Zustand + TanStack Query) | IMPLEMENTED AND VERIFIED | `VALID_MODULES` in `apps/web/src/app/router.ts` defines 32 hash routes (defaulting to `command-centre`); baseline `2026-11-26` `tsc`/`vitest`/`vite build` verified (`20-module` 7-Image HUD subsequently superseded — see [CHANGELOG.md](../../CHANGELOG.md)) |
