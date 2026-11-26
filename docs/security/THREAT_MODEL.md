# AETHER Threat Model

| Threat Vector | Mitigation Implemented | Verification Status |
|---|---|---|
| Frontend DOM bypass of lock overlay | Backend `require_unlocked_session` rejects locked sessions with HTTP `423` | Verified in `test_backend_lock_and_auth_enforcement` |
| Brute-force login / face replay | Sliding-window rate limits + `SecurityEvent` alerts + hardware WebAuthn priority | Verified in `rate_limit.py` & `auth_router.py` |
| Biometric image theft | Raw camera frames not stored; AES-256-GCM encrypted descriptors only | Verified in `sentinel_router.py` & `test_crypto_and_sentinel.py` |
| Companion localhost CSRF / RCE | Strict `Origin` check + HMAC token + allowlisted tools (no shell) | Verified in `test_companion_microservice_pairing_isolation` |
| Path traversal in File Agent | `.resolve()` containment check against `allowed_workspace_roots` | Verified in `test_path_traversal_ssrf_and_encrypted_secrets` |
| Browser Agent SSRF to LAN/loopback | Scheme validation + private/loopback IP/hostname block | Verified in `test_path_traversal_ssrf_and_encrypted_secrets` |
| Prompt injection granting tool access | Deterministic permission validator & explicit approval gates before mutations | Enforced in `orchestrator.py` & `langgraph_engine.py` |
