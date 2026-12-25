# AETHER Security Architecture

1. **Authentication:** Argon2id (`argon2-cffi`) password hashing; WebAuthn/FIDO2 passkey ceremonies (`webauthn` library); short-lived HS256 JWT tokens backed by revocable server-side `sessions` records.
2. **Backend Lock Enforcement:** `require_unlocked_session` FastAPI dependency verifies `session.is_locked == False` on all protected routes and WebSocket commands; returns `423 Locked` even if client DOM is modified.
3. **AETHER Sentinel State Machine:** `SECURE -> PRESENCE_CHECK -> NO_FACE / UNKNOWN_FACE -> GRACE_PERIOD (8s default) -> LOCKED -> REAUTHENTICATION -> SECURITY_ALERT`. Includes multi-frame temporal quorum debounce and sensor-unavailable fail-safe handling.
4. **Biometric Privacy:** Face templates stored strictly as AES-256-GCM encrypted embedding vectors (`enc:v1:...`); raw camera frames are discarded after local feature extraction unless explicit user diagnostic test is triggered. Face matching is explicitly documented as a secondary presence control, not hardware-backed authentication.
5. **Encryption at Rest:** OAuth tokens, provider API keys, and biometric templates encrypted with AES-256-GCM via local master key.
6. **Untrusted Input Isolation & Companion Safety:** External emails, web snippets, MQTT messages, and AI prompts never bypass tool permission checks. Companion server binds strictly to `127.0.0.1:8421`, validates `Origin`, requires HMAC pairing token, and exposes only an allowlisted non-arbitrary tool registry.
