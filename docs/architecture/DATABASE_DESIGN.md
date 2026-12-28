# AETHER Database Design

## Engine Strategy
- **Local-First Default:** `sqlite+aiosqlite:///./data/aether.db` with JSON float vectors and exact numpy cosine retrieval, enabling immediate zero-infrastructure startup on Windows.
- **PostgreSQL + pgvector Production Target:** Full SQLAlchemy 2.0 schema + `docker-compose.yml` (`pgvector/pgvector:pg16`) + Alembic migrations (`services/aether_core/db/migrations/`).

## Core Entities (33 ORM Tables; 30 in Alembic `b297abdbe239`)
1. `users` — Primary & future authorized accounts, role (`primary_admin`, `authorized_user`), status.
2. `user_profiles` — Display name, callsign, timezone, HUD visual theme/perspective preferences.
3. `authentication_credentials` — Argon2id hashes, WebAuthn FIDO2 credential IDs, public keys, sign counts, device names.
4. `trusted_devices` — Registered browsers/workstations, fingerprint hash, last IP, trust state.
5. `face_templates` — AES-256-GCM encrypted facial feature embedding blobs, quality score, enrollment timestamp (raw images NOT stored).
6. `sessions` — Server-side JWT ID (`jti`), `is_locked`, `lock_reason`, `grace_deadline`, `expires_at`, `revoked_at`.
7. `security_events` — Auth attempts, passkey checks, Sentinel transitions, unknown face alerts, locks/unlocks, companion denials.
8. `conversations` — Chat & voice threads linked to active agent/model.
9. `messages` — Role, content, model used, token/cost telemetry, intent metadata, safety annotations.
10. `ai_providers` — OpenAI, Gemini, Anthropic, Ollama, LocalOffline configs & health state.
11. `ai_models` — Model identifiers, context window, pricing estimates, capabilities, routing priority.
12. `ai_agents` — The 11 seeded specialized AETHER agents with tool scopes and system directives (original 10 plus `system_agent`).
13. `agent_tasks` — Queued/running/awaiting_approval/completed tasks with plan steps.
14. `agent_executions` — Step-level tool execution telemetry, latency, confirmation state, outputs.
15. `memory_entries` — Short/long-term personal memory, category, user approval flag, embedding vector, retention policy.
16. `integrations` — Google, GitHub, GitLab, Notion, Slack, Microsoft, Drive, Home Assistant, MQTT status & scopes.
17. `oauth_credentials` — AES-256-GCM encrypted access/refresh tokens, expiry, granted scopes.
18. `devices` — Registered smart home & workstation devices (`adapter_type`, `is_simulated`, capabilities, online status).
19. `device_commands` — Command lifecycle (`queued`, `dispatched`, `acknowledged`, `failed`, `rejected`), confirmation metadata.
20. `device_events` — State telemetry changes & sensor events.
21. `gesture_profiles` — Named custom/default gesture definitions, action mapping, confirmation requirement, version, model metrics.
22. `gesture_samples` — Recorded normalized 21-landmark hand vectors & feature arrays.
23. `voice_preferences` — Mode (`push_to_talk`, `continuous`, `wake_word`, `private`), TTS voice, speech rate, confirmation policy.
24. `automations` — `TRIGGER -> CONDITION -> AI_PROCESSING -> ACTION` workflow graphs, schedule, approval gate flag.
25. `automation_executions` — Run history, branch decisions, retries, errors, outputs.
26. `notifications` — HUD notifications, severity, read/dismissed state.
27. `audit_logs` — Immutable security & operational audit records.
28. `application_settings` — Key-value runtime policies (8s Sentinel grace period, threshold, performance/reduced-motion mode).
29. `user_notes` — Persistent HUD scratchpad notes.
30. `webauthn_challenges` — Ephemeral WebAuthn registration/authentication challenge store.

### Added in `services/aether_core/db/models.py` (Pending Alembic Migration)
> Created automatically at runtime via `Base.metadata.create_all` in `services/aether_core/db/base.py:init_db`; not yet included in Alembic revision `b297abdbe239`.

31. `provider_test_runs` — Redacted AI provider validation/test execution history, HTTP status, latency, tokens, and error categories.
32. `github_repo_bookmarks` — Saved GitHub repository references and evaluation metadata.
33. `project_workspace_items` — Persisted local project workspace items and linked repositories.
