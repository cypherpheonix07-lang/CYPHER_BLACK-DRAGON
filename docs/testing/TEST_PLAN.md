# AETHER Test Plan & Verification Matrix

1. **Unit Tests (`tests/unit/`):**
   - Cryptography (Argon2id, AES-256-GCM, HMAC companion signatures)
   - Sentinel 8s auto-lock state transitions, debounce, and sensor failure handling
   - Face quality & descriptor similarity
   - 21-landmark gesture kinematics & NumPy LOOCV custom training
   - Voice NLU & structured `{intent, entities, requires_confirmation}` extraction
   - Adaptive Resource Manager & LangGraph stateful orchestration
   - Voice pipeline VAD / STT / TTS graceful fallbacks
2. **Integration Tests (`tests/integration/`):**
   - Full API flow across SQLite/SQLAlchemy
   - Live Uvicorn TCP server serving built Vite SPA + `/health` + `/ready` + correlation IDs
   - Authenticated channel WebSockets (`/ws/stream`, `/ws/system`, `/ws/security`, `/ws/assistant`)
   - CameraManager coordination & cleanup
3. **Security Tests (`tests/security/`):**
   - `401` unauthenticated rejection & `423 Locked` backend enforcement
   - Path traversal (`403`), arbitrary tool denial (`400`), SSRF denial (`400`)
   - AES-256-GCM secret storage verification
   - Companion origin & HMAC pairing isolation
4. **Frontend & Static Checks:**
   - `mypy services backend` / `ruff check`
   - `tsc --noEmit`, `vitest run`, `vite build`
