# Troubleshooting Guide

- **OpenAI returns `429 quota_exhausted`:** Key format is valid and reached OpenAI, but account billing/quota limit is exhausted. Update quota or test another credential.
- **Gemini returns `invalid_format`:** Google AI Studio keys start with `AIza` (`30+` chars). Verify the variable `GEMINI_API_KEY` in `.env` contains a valid key rather than an unrelated token/placeholder.
- **GitHub rate limit (`403`/`429`):** Unauthenticated GitHub API requests share an IP quota of 60 req/hr. Add a read-only `GITHUB_TOKEN` in `.env` or **Digital Integrations → GitHub** for 5,000 req/hr.
- **Windows WDAC / `mypy` DLL error:** If Windows Smart App Control blocks `.venv\...\mypy\...\*.pyd`, run `ruff check` + `pytest` locally and rely on the Ubuntu Linux CI `mypy backend services` runner.
- **`npm --prefix apps/web` build slow on low RAM:** Ensure no stray Node/Chrome instances hold memory while running Vite + Rollup builds.
