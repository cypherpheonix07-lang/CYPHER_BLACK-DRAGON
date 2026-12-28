# Changelog

All notable changes to **AETHER — Cognitive Operating System** are recorded here in reverse chronological order, derived from Git history on `feat/holo-command-centre` (`e5ecdd7`).

## [Unreleased] — `feat/holo-command-centre`

### Fixed
- `e5ecdd7` (2026-12-27): Added Playwright `webServer` configuration and `camera-live-chip` diagnostics (`apps/web/playwright.config.ts`, `apps/web/e2e/hud.spec.ts`, `apps/web/src/components/os/AetherOsShell.tsx`, `aether-full-check.ps1`).

### Added
- `aeb068e` (2026-12-27): Hardened camera lease arbitration, added immersive mode (`useImmersiveMode.ts`), explicit `CameraConsentModal.tsx`, expanded core states and unit/E2E tests, and added `aether-full-check.ps1` (22 files, +1,116/-47).
- `ac09021` (2026-12-26): Added `docs/architecture/PROGRAMMING_LANGUAGES.md` and root `CHANGELOG.md` (2 files, +76).
- `ded476f` (2026-12-26): Expanded Playwright E2E coverage (camera denied/unavailable/granted fake stream, PiP toggle, `Ctrl+Shift+G` stop, command bar dispatch, `OPEN_PALM` interrupt, T0/T2 gesture boundaries) and added automatic `GPU -> CPU` fallback in the MediaPipe gesture worker.
- `eaf3938` (2026-12-26): Implemented the `holo` Obsidian Holographic Command Centre design system, unified on-device MediaPipe `GestureRecognizer` engine (`CameraManager`, ES module worker, One Euro filter, risk-tier dispatcher, 5 s voice+gesture target buffer, mirrored PiP skeleton preview), self-hosted `Inter`/`JetBrains Mono` fonts, vendored MediaPipe `0.10.35` WASM + local `gesture_recognizer.task` model, offline Tauri CSP, and WebSocket `Origin` allowlist security check.

## `main` History

### 2026-12-25
- `42ddabc`: `chore(repo)` — Reorganized folder tree, consolidated documentation, and added ElevenLabs voice agent config.
- `13ea3f0`: `feat(voice)` — Integrated ElevenLabs TTS, Instant Voice Clone studio, and unified `.env.example`.
- `66e30eb`: `fix(web)` — Resolved hidden runtime, voice, timer, WebGL, and session-cleanup bugs.

### 2026-12-23
- `8f4a8aa`: `feat(web)` — Built cinematic 3D welcome sequence and obsidian-cyan command centre.

### 2026-12-20
- `2ef0b66`: Redesigned AETHER radial command centre.

### 2026-12-15
- `3e32847`: Merged `origin/main`.
- `b8760ef`: `feat(web)` — Completed AETHER Cognitive OS redesign and verification.

### 2026-11-26 — 2026-11-30
- `56b3f34`: Updated `README.md`.
- `3631234`: Initial commit.
- `6242bec`: Rebuilt AETHER futuristic orbital command-centre UI and AI provider/GitHub test engine.
- `ad7f90b`: Rebuilt frontend UI with orbital precision compass HUD and 3-blade telemetry cockpit.
- `bf6d2d5`: `feat(ci,web,ai)` — Added hardened CI/CD, Standard/3D HUD mode, camera consent, and AI evals.
- `2e3006c`: `feat(web)` — Rebuilt 7-reference 3D spatial HUD, R3F library, and realtime event layer.
- `e933ae8`: `feat(aether)` — Added Python-first LangGraph, `CameraManager`, voice pipeline, `ResourceManager`, and Windows launchers.
- `1336989`: `docs(aether)` — Recorded final verified feature status and changelog.
- `98262e2`: `feat(aether)` — Completed local-first multimodal AI OS and 7-image HUD.
