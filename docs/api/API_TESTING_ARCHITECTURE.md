# OpenAI, Gemini & GitHub API Testing Architecture

## 1. Module Layout (`backend/aether/integrations/ai_providers/`)
- `base.py`: Canonical enums (`ProviderState`, `ErrorCategory`) and Pydantic response contracts (`ValidationResult`, `ProviderModelInfo`, `ProviderTestResult`, `ProviderHealthSnapshot`).
- `api_key_validator.py`: Format pre-checks (`sk-...`, `AIza...`, `ghp_/github_pat_...` flagged strictly as format hints only), secret masking (`mask_secret`), and credential scrubber (`sanitize_error_message`) removing `Bearer ...`, `sk-...`, `AIza...`, and query tokens.
- `error_classifier.py`: Maps HTTP codes and SDK exceptions (`401` -> `authentication_failed`, `403` -> `permission_denied`, `404` -> `unsupported_model`, `429` with quota text -> `quota_exhausted`, `429` -> `rate_limited`, timeout/connect -> `network_timeout`).
- `openai_provider.py`: Uses `openai.AsyncOpenAI` to list models (`models.list()`), validate keys against real authenticated endpoints, and run test chat completions with HTTP status, token counts, and latency telemetry.
- `gemini_provider.py`: Uses official `google.genai.Client` (`models.list()` + `models.generate_content()` with minimal `max_output_tokens`), extracting real `usage_metadata` token counts when provided.
- `github_provider.py`: Uses `httpx.AsyncClient` against `https://api.github.com` for public/token repository search, repository metadata, README, tree listing, dependency manifest parsing (`package.json`, `pyproject.toml`, `requirements.txt`), CI workflow inspection (`.github/workflows`), recent commit activity, and automated read-only compatibility/security assessment.
- `model_discovery.py`, `health_monitor.py`, `provider_registry.py`, `test_executor.py`: Coordinate live model discovery, non-polling cached health tracking (`health_snapshot`), bounded suite execution, cancellable active tasks (`asyncio.Task` cancellation registry), and redacted DB history persistence.

## 2. Authenticated REST API Contracts (`services/aether_core/api/providers_router.py`)
All routes enforce `require_unlocked_session` (valid JWT + unlocked Sentinel session):
- `POST /api/v1/providers/openai/validate`, `POST /api/v1/providers/openai/test`, `GET /api/v1/providers/openai/models`
- `POST /api/v1/providers/gemini/validate`, `POST /api/v1/providers/gemini/test`, `GET /api/v1/providers/gemini/models`
- `DELETE /api/v1/providers/{slug}/credential` (key deletion / rotation)
- `GET /api/v1/github/repositories/search`, `GET /api/v1/github/repositories/{owner}/{repo}`
- `GET /api/v1/github/bookmarks`, `POST /api/v1/github/bookmarks`, `DELETE /api/v1/github/bookmarks/{bookmark_id}`
- `GET /api/v1/providers/health`, `POST /api/v1/providers/health/refresh`
- `GET /api/v1/providers/test-history`, `POST /api/v1/providers/test-suite/run`, `POST /api/v1/providers/tests/{run_id}/cancel`
- `GET/POST /api/v1/projects`, `PATCH/DELETE /api/v1/projects/{project_id}`
