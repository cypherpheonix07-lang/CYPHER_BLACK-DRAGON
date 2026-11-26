# AETHER API Specification

Base URL: `http://127.0.0.1:8420/api/v1` (OpenAPI interactive docs at `/docs`).

## Endpoint Groups
- `GET /health` & `GET /api/v1/system/capabilities` — Live runtime health, hardware & credential availability.
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me` — Argon2id authentication & sessions.
- `POST /api/v1/auth/recovery/request`, `POST /api/v1/auth/recovery/confirm` — Account recovery flow.
- `POST /api/v1/auth/webauthn/register/options|verify`, `POST /api/v1/auth/webauthn/login/options|verify` — FIDO2/WebAuthn passkeys.
- `POST /api/v1/sentinel/face/enroll`, `POST /api/v1/sentinel/face/verify`, `DELETE /api/v1/sentinel/face/template` — Local encrypted face template workflow.
- `GET /api/v1/sentinel/status`, `POST /api/v1/sentinel/frame`, `POST /api/v1/sentinel/lock`, `POST /api/v1/sentinel/unlock`, `POST /api/v1/sentinel/emergency-lockdown`, `GET /api/v1/sentinel/events`, `GET/DELETE /api/v1/sentinel/sessions` — Sentinel 8s auto-lock & security console.
- `POST /api/v1/voice/interpret`, `POST /api/v1/voice/speak`, `GET/PUT /api/v1/voice/preferences` — Voice NLU & TTS.
- `GET/POST/DELETE /api/v1/gestures/profiles`, `POST /api/v1/gestures/samples`, `POST /api/v1/gestures/train`, `POST /api/v1/gestures/classify`, `GET/POST /api/v1/gestures/export|import` — MediaPipe + scikit-learn Gesture Studio.
- `GET/POST /api/v1/ai/conversations`, `POST /api/v1/ai/chat`, `GET/PUT /api/v1/ai/providers`, `GET /api/v1/ai/models`, `GET/POST /api/v1/ai/agents`, `POST /api/v1/ai/approvals/{task_id}` — Multi-model AI & 10 specialized agents.
- `GET/POST/DELETE /api/v1/memory` & `POST /api/v1/memory/search` — Semantic vector personal memory.
- `GET /api/v1/integrations`, `POST /api/v1/integrations/google/oauth/start`, `GET /api/v1/integrations/google/callback`, `GET/POST /api/v1/integrations/gmail/*`, `GET/POST/PATCH/DELETE /api/v1/integrations/calendar/*` — Google & external connectors.
- `GET/POST /api/v1/devices`, `POST /api/v1/devices/{id}/command`, `POST /api/v1/devices/home-assistant/sync`, `POST /api/v1/devices/mqtt/configure` — Unified Device Gateway.
- `GET/POST/PATCH/DELETE /api/v1/automations`, `POST /api/v1/automations/{id}/run`, `GET /api/v1/automations/executions` — Automation Workflow Engine.
- `GET /api/v1/telemetry/live`, `GET/POST /api/v1/companion/tools`, `POST /api/v1/companion/pair` — Windows telemetry & paired restricted tools.
- `GET/POST/DELETE /api/v1/notes`, `GET/PUT /api/v1/settings`, `GET /api/v1/activity`, `GET /api/v1/analytics`, `GET/POST /api/v1/files/*`, `POST /api/v1/browser/*` — Supporting modules.
- `WS /ws/stream?token=...` — Authenticated real-time telemetry, Sentinel countdown, device ack, and notification stream.
