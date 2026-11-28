# OpenAI Setup Guide

## 1. Server-Side Configuration
Add your OpenAI secret strictly to the gitignored `.env` file or configure it inside **AI Providers → Encrypt & Store** (stored via AES-256-GCM in SQLite):

```env
OPENAI_API_KEY=sk-proj-...
OPENAI_MODEL=gpt-5.2
```

## 2. Live Validation & Troubleshooting Expected Outputs
- Clicking **VALIDATE** in **AI Providers** sends `POST /api/v1/providers/openai/validate`.
- **Authenticated success:** HTTP `200`, discovered chat models populated (`gpt-4o-mini`, `gpt-5.2`, etc.), token counts, and `provider_state: "connected"`.
- **Quota / Billing limit (observed against exhausted key):** HTTP `429`, `error_category: "quota_exhausted"`, message `"OpenAI quota or billing limit exhausted."` — never shown as connected.
- **Invalid credential:** HTTP `401`, `error_category: "authentication_failed"`, all echoed keys scrubbed via `sanitize_error_message()`.
