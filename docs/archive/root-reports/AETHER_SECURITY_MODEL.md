# AETHER Security Model

> **Historical snapshot (`2026-11-26`):** Archived from the repository root during the `42ddabc` docs reorganization. See also [docs/security/SECURITY_ARCHITECTURE.md](../../security/SECURITY_ARCHITECTURE.md).

## 1. Identity & Authentication Layers
- **Primary Credentials:** Argon2id password hashing (`argon2-cffi`), enforced password strength, per-IP/per-account sliding-window rate limiting, and lockout tracking.
- **Hardware-Backed Biometrics (Primary Strong MFA):** FIDO2 / WebAuthn Passkeys via Python `webauthn` library (Windows Hello, Touch ID, hardware security keys).
- **Face Verification (Secondary Presence Signal):** Processed locally via OpenCV/MediaPipe feature embedding; stored strictly as **AES-256-GCM encrypted numerical templates** (raw images are NOT persisted by default). Explicitly classified as a presence/convenience verification layer and **not** equivalent to hardware-backed WebAuthn attestation.

## 2. AETHER Sentinel (8-Second Auto-Lock State Machine)
- **States:** `SECURE` -> `PRESENCE_CHECK` -> `NO_FACE` / `UNKNOWN_FACE` -> `GRACE_PERIOD` (default `8s`, configurable) -> `LOCKED` -> `REAUTHENTICATION` / `SECURITY_ALERT`.
- **False-Positive Guard:** Temporal frame quorum / debounce before entering `GRACE_PERIOD`; camera disconnect emits `SENSOR_UNAVAILABLE` rather than falsely claiming intruder detection.
- **Independent Backend Lock:** Locking sets `session.is_locked = True` server-side in the database; protected endpoints reject requests with `423 Locked` even if the frontend overlay is tampered with.
- **Privacy Guarantee:** Explicit opt-in consent, visible live camera badge, manual pause/kill toggle, zero covert background recording.

## 3. Desktop Companion & Tool Execution Isolation
- Loopback-only (`127.0.0.1:8421`), strict `Origin` validation, HMAC/paired short-lived companion token, schema validation, explicit confirmation gates for destructive/sensitive tools (`lock_workstation`), and zero arbitrary shell execution exposed to AI models.

## 4. Cryptography & Secret Hygiene
- OAuth refresh tokens, provider API keys, and biometric templates encrypted at rest with AES-256-GCM using a locally protected master key (`data/.aether_secrets.json` or `AETHER_MASTER_KEY`).
- Zero secrets or API keys ever transmitted to or embedded in frontend bundles.
