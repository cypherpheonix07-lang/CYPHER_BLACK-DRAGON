# Google Gemini Setup Guide

## 1. Server-Side Configuration
Set your Google AI Studio Gemini API key in gitignored `.env` (starts with `AIza...`) or test transiently in **AI Providers**:

```env
GEMINI_API_KEY=AIza...
GEMINI_TEST_MODEL=gemini-3.5-flash-lite
```

> **Note:** Legacy `gemini-2.5-flash` returned HTTP `404` during live probing (see [API_PROVIDER_VERIFICATION.md](../api/API_PROVIDER_VERIFICATION.md)); `.env.example` uses `gemini-3.5-flash-lite`.

## 2. Official SDK Integration
AETHER uses the official `google-genai` SDK (`from google import genai`) in `backend/aether/integrations/ai_providers/gemini_provider.py`.
- Model discovery strips any `models/` prefix and filters models supporting `generateContent`.
- Generation probes capture genuine `usage_metadata` token counts (`prompt_token_count`, `candidates_token_count`) returned by Google.
