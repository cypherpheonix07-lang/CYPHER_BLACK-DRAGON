# API Integration & Testing Audit

## 1. Audited Stack & Existing Configuration
- **Backend Framework:** FastAPI `0.115+` mounted via `services/aether_core/app.py` (re-exported by `backend/aether/main.py`).
- **Installed AI & HTTP Packages (`pyproject.toml`):** `openai>=1.55.0`, `google-genai>=1.0.0`, `anthropic>=0.40.0`, `httpx>=0.27.2`, `pytest>=8.3.0`, `ruff`, `mypy`, `cryptography`, `argon2-cffi`, `pyjwt`, `sqlalchemy[asyncio]`.
- **Environment Check (Values Never Exposed):** `.env` exists locally (gitignored) with `OPENAI_API_KEY` and `GEMINI_API_KEY` present server-side; `GITHUB_TOKEN` is currently unset (public GitHub REST API fallback applies with rate-limit header reporting).

## 2. Existing Implementation Gaps & Issues Found
1. **Unverified Provider Status:** `services/aether_core/api/intelligence_router.py` set `health_status = "configured"` whenever an env var or DB cipher existed, with no live API validation (`401`, `403`, `429`, `insufficient_quota`, timeout) or model discovery endpoint.
2. **Missing Gemini Token Metadata:** `services/aether_core/ai/providers.py` (`call_gemini`) used string character approximation (`estimate_tokens`) instead of reading official `resp.usage_metadata` (`prompt_token_count`, `candidates_token_count`) returned by `google-genai`.
3. **No GitHub Repository Search / Inspector:** `services/aether_core/integrations/connectors.py` only validated personal tokens against `GET /user` and lacked repository search, README/manifest/CI workflow inspection, or bookmarking.
4. **No Test Execution / History Persistence:** No structured DB audit model (`ProviderTestRun`) existed to store redacted test runs, latency metrics, HTTP status codes, error categories, or exportable test suites without storing ephemeral test keys.
5. **No Dedicated Health Monitor / Circuit Control:** Health endpoints did not track verified timestamps (`last_verified_at`), separate `connected` from `not_configured` / `authentication_failed` / `rate_limited` / `quota_exhausted` / `disconnected` / `unknown`, or emit WebSocket `provider.health.updated` events.

## 3. Safe Remediation Strategy
- Keep `services/aether_core/ai/providers.py` intact for chat orchestration while adding modular provider validation, discovery, testing, error classification, masking, GitHub inspection, and health monitoring under `backend/aether/integrations/ai_providers/` plus additive database models and authenticated `/api/v1/providers/*`, `/api/v1/github/*`, and `/api/v1/projects/*` endpoints.
