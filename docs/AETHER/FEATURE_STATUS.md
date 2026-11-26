# AETHER Feature Status Matrix

Every capability is classified strictly according to observed execution evidence on this workstation.

| Subsystem / Capability | Classification | Observed Verification Evidence / External Dependencies |
|---|---|---|
| Repository Audit & Architecture Docs | IMPLEMENTED AND VERIFIED | Audited workspace & toolchains; Git repo + 16 spec/status docs created |
| 30-Entity Database & Alembic Migrations | IMPLEMENTED AND VERIFIED | `alembic upgrade head` applied `b297abdbe239_initial_aether_schema.py`; tested in `pytest` |
| Auth (Argon2id, JWT, Recovery, Rate Limit) | IMPLEMENTED AND VERIFIED | Verified in `tests/unit/test_crypto_and_sentinel.py`, `tests/integration/test_api_end_to_end.py`, `tests/security/test_security_boundaries.py` |
| WebAuthn / FIDO2 Passkeys | IMPLEMENTED BUT NOT VERIFIED | `python-webauthn` ceremony endpoints & browser `navigator.credentials` wired; hardware Windows Hello prompt requires interactive browser test |
| Face Enrollment & Verification | PARTIALLY IMPLEMENTED | OpenCV Haar + spatial LBP/gradient cosine descriptor + AES-256-GCM storage tested on frame decoding & embeddings; live physical webcam test requires user camera interaction |
| AETHER Sentinel 8s Auto-Lock & `423` Lock | IMPLEMENTED AND VERIFIED | 8s grace state machine, debounce quorum, sensor loss handling, and backend HTTP `423 Locked` verified in unit & security suites |
| Voice NLU & Command Router | IMPLEMENTED AND VERIFIED | Deterministic intent parsing, permission gates, and device/AI routing verified in `test_voice_nlu_intents` and `test_full_multimodal_integration_flow`; host mic/Web Speech depends on browser/hardware |
| Gesture Engine & Custom ML Studio | IMPLEMENTED AND VERIFIED | 21-landmark normalization, static/dynamic gestures, LOOCV `NumPy` weighted k-NN training & JSON export verified in unit + live server integration tests (`scikit-learn` replaced by NumPy due to Windows App Control block on `_pava_pybind`) |
| Multi-Model AI Orchestrator & 10 Agents | PARTIALLY IMPLEMENTED | Local offline fallback, RAG memory, 10 agents, and task approval checkpoints verified end-to-end; OpenAI/Gemini/Anthropic/Ollama live inference requires user API keys or Ollama runtime (`BLOCKED BY EXTERNAL REQUIREMENTS` for cloud calls without keys) |
| Personal Vector Memory (128-D RAG) | IMPLEMENTED AND VERIFIED | Embedding generation, cosine+lexical ranking, CRUD, and AI context retrieval verified in unit & integration tests |
| Gmail & Google Calendar OAuth2 | BLOCKED BY EXTERNAL REQUIREMENTS | Real `google-auth-oauthlib` + `googleapiclient` + encrypted token refresh & setup wizard implemented; requires `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` to execute live Google API calls |
| Smart Home Virtual Sandbox | SIMULATED | 6 explicitly labeled `[SIMULATED]` devices with state persistence, confirmation gates, and command ack logs verified in integration tests |
| Home Assistant & MQTT Adapters | BLOCKED BY EXTERNAL REQUIREMENTS | Real REST/service-verify & `paho-mqtt` QoS-1 adapters implemented; requires live `HOME_ASSISTANT_URL`/`TOKEN` or `MQTT_BROKER_HOST` |
| Automation Engine (`TRIGGER->ACTION`) | IMPLEMENTED AND VERIFIED | Condition branching, approval gates, notifications, and step logs verified in unit & integration tests |
| Windows Telemetry & Paired Companion | IMPLEMENTED AND VERIFIED | Live `psutil` CPU/RAM/Disk/USB/Network telemetry, WebSocket `/ws/stream`, HMAC pairing, path-traversal block, and shell-tool rejection verified in integration & security tests |
| Edge WebView2 Desktop Launcher | IMPLEMENTED BUT NOT VERIFIED | `msedge.exe` detected (`True`) and launcher coded in `desktop_launcher.py`; interactive GUI window launch requires user desktop session |
| Tauri 2 Rust Desktop Shell | PARTIALLY IMPLEMENTED | Valid Tauri 2 Cargo/Rust scaffold created in `apps/desktop/src-tauri`; native build blocked on this host because MSVC `cl.exe` is not installed |
| 7-Image Tactical HUD & 20 Modules | IMPLEMENTED AND VERIFIED | `tsc --noEmit` (`0` errors), `vitest` (`3/3` passed), `vite build` succeeded, and live FastAPI SPA HTML delivery verified |
