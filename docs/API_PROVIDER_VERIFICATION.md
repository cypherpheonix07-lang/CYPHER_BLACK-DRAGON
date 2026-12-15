# AETHER — API Provider Verification

All live API probes were executed server-side via `main.py` without exposing `.env` credentials.

## 1. Live Provider Probe Results

| Provider | Endpoint Tested | Result Status | Observed Output |
|---|---|---|---|
| **OpenAI (Catalog / Auth)** | `GET /test/all` | `AUTHENTICATED` | HTTP `200`, `2022.1 ms`, `100` models returned (including `gpt-5.5`). |
| **OpenAI (Generation)** | `POST /test/openai/generate` (`gpt-5.5`) | `RATE_LIMIT_OR_QUOTA_EXCEEDED` | HTTP `429` (`1823.3 ms`, `"You have no credits remaining..."`). Key is valid; billing quota exhausted. |
| **Gemini (Catalog / Auth)** | `GET /test/all` | `AUTHENTICATED` | HTTP `200`, `967.5 ms`, `50` models returned. |
| **Gemini (Legacy Default Model)** | `POST /test/gemini/generate` (`gemini-2.5-flash`) | `ENDPOINT_OR_MODEL_NOT_FOUND` | HTTP `404` (model deprecated/unavailable for new keys). Updated `.env.example` `GEMINI_TEST_MODEL=gemini-3.5-flash-lite`. |
| **Gemini (Active Model)** | `POST /test/gemini/generate` (`gemini-3.5-flash-lite`) | `AUTHENTICATED` | HTTP `200`, `1901.2 ms`, `output_text: "VERIFIED"`, `total_tokens: 10`. |
| **GitHub** | `GET /test/all` | `NOT_CONFIGURED` | `GITHUB_TOKEN` is empty in `.env`. Client HUD uses unauthenticated public GitHub API with cache/fallback. |

## 2. Security & Secret Hygiene
- Zero API keys are sent to `apps/web` or stored in `localStorage`.
- `verify_ci_checks.py --ci` and `verify_ci_checks.py --check-dist` both passed (`EXIT=0`) confirming no leaked tokens in source or built bundles.
