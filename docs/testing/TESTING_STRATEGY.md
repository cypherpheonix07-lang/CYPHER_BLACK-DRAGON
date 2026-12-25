# AETHER Testing Strategy

1. **Unit Tests (`tests/unit/`):** Argon2id/AES-256-GCM crypto, Sentinel 8-second timer & state transitions, Gesture feature normalization & `scikit-learn` training/evaluation, Voice NLU intent parser, AI router & permission gates, Workflow condition evaluator.
2. **Integration Tests (`tests/integration/`):** FastAPI endpoints against real async SQLite database, session lock `423` enforcement, device command acknowledgement lifecycle, automation execution logging, Google OAuth setup/token protection, simulated & mocked provider adapters.
3. **Security Tests (`tests/security/`):** Unauthenticated access rejection, locked-session backend enforcement (`423`), rate limiting triggers, encrypted token storage (no plaintext leaks), companion origin & HMAC pairing rejection, AI tool permission escalation denial.
4. **Frontend & E2E Tests (`apps/web` + Playwright):** TypeScript check (`tsc --noEmit`), Vitest component/state tests, Vite production build, headless Chromium verification against live FastAPI server covering all 20 navigation modules and zero console errors.
