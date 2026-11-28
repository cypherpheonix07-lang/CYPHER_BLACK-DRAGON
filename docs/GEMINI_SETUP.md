# Google Gemini Setup Guide

## 1. Server-Side Configuration
Set your Google AI Studio Gemini API key in gitignored `.env` (starts with `AIza...`) or test transiently in **AI Providers**:

```env
GEMINI_API_KEY=AIza...
GEMINI_MODEL=gemini-2.5-flash
```

## 2. Official SDK Integration
AETHER uses the official `google-genai` SDK (`from google import genai`) in `backend/aether/integrations/ai_providers/gemini_provider.py`.
- Model discovery strips any `models/` prefix and filters models supporting `generateContent`.
- Generation probes capture genuine `usage_metadata` token counts (`prompt_token_count`, `candidates_token_count`) returned by Google.
