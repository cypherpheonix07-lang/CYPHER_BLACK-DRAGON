# GitHub API Testing & Provider Reference Repository Report

All metadata verified directly via GitHub REST API (`https://api.github.com/repos/...`) on `2026-11-28`.

| Repository | Language | Stars | Forks | Pushed At | License | Security & Compatibility Assessment |
|---|---|---|---|---|---|---|
| [`openai/openai-python`](https://github.com/openai/openai-python) | Python | 32,270 | 5,790 | `2026-11-26` | Apache-2.0 | Official OpenAI SDK (`openai>=1.55.0` installed). Async client, explicit timeout/retry control, typed exceptions (`AuthenticationError`, `RateLimitError`). **Adopted**. |
| [`googleapis/python-genai`](https://github.com/googleapis/python-genai) | Python | 4,092 | 1,073 | `2026-11-27` | Apache-2.0 | Official unified Google Gen AI SDK (`google-genai>=1.0.0` installed), replacing deprecated `google-generativeai`. Exposes `models.list()` and `usage_metadata`. **Adopted**. |
| [`langchain-ai/langgraph`](https://github.com/langchain-ai/langgraph) | Python | 45,531 | 7,876 | `2026-11-26` | MIT | Already integrated (`langgraph>=1.0.0`) for stateful multi-agent orchestration. **Adopted**. |
| [`BerriAI/litellm`](https://github.com/BerriAI/litellm) | Python | 64,065 | 13,641 | `2026-11-28` | Dual MIT + enterprise terms (`NOASSERTION` GH summary) | Evaluated as multi-provider abstraction; project keeps lightweight modular adapters in `backend/aether/integrations/ai_providers/` to minimize transitive dependency footprint and maintain explicit HTTP/token telemetry. **Reference Only**. |
| [`pytest-dev/pytest`](https://github.com/pytest-dev/pytest) | Python | 14,782 | 3,821 | `2026-11-28` | MIT | Primary Python test harness (`pytest>=8.3.0`, `pytest-asyncio`) running mocked provider unit/failure/security/integration suites. **Adopted**. |

## Untrusted Repository Safety Policy
- External repositories surfaced by `GitHub Explorer` and `Repository Engineering Lab` are **never** automatically cloned, built, or executed.
- All inspections fetch JSON/metadata via GitHub REST API (`https://api.github.com`) over read-only HTTPS with timeouts and sanitized display in React text nodes (no `dangerouslySetInnerHTML`).
