# AETHER Security Model

1. **Identity Layers:** Argon2id password hashing (`time_cost=3`, `memory_cost=65536`), FIDO2/WebAuthn hardware passkeys (`python-webauthn`), and local OpenCV face descriptors stored strictly as AES-256-GCM encrypted vectors (`enc:v1:...`). Raw face frames are discarded after feature extraction.
2. **Backend Lock Authority:** `Session.is_locked` is stored server-side and enforced on all protected REST routes (`423 Locked`) and WebSocket channels independently of frontend UI overlays.
3. **Zero-Secret Client Bundle:** Cloud AI keys and Google OAuth tokens reside solely on the backend encrypted at rest via AES-256-GCM.
4. **Companion Isolation:** Loopback-bound (`127.0.0.1:8421`), `Origin`-validated, HMAC-paired (`X-Companion-Pair-Token`), path-confined to `allowed_workspace_roots`, with zero arbitrary shell execution.
5. **Untrusted Content Isolation:** Emails, web pages (SSRF-filtered), MQTT payloads, and memory entries never escalate agent or workflow permissions.
