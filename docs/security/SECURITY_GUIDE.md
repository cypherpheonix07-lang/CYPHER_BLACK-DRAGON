# Security Guide

- **API Secrets:** Never committed; `.env` and `data/.aether_secrets.json` stay local and gitignored. Database-stored credentials use `FieldCipher` (`AES-256-GCM` with authenticated AAD).
- **Transient Test Option:** Leave "Encrypt & save credential in DB" unchecked in **AI Providers** to test a key strictly in request memory without persistence.
- **Scrubbing:** All errors pass through `sanitize_error_message()` before storage or UI display.
- **Session Lock Gate:** All `/api/v1/providers/*`, `/api/v1/github/*`, and `/api/v1/projects/*` endpoints enforce `require_unlocked_session`.
- **SSRF & Code Safety:** URL inspection rejects loopback/private IPs (`inspect_url_safely`), and GitHub Explorer performs strictly read-only JSON queries.
