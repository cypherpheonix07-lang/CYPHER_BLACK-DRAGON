# AETHER — Local-First Multimodal AI Personal Operating Environment

**A**utonomous **E**nvironment for **T**echnology, **H**uman **E**ngagement & **R**esponse.

Built with a **Python-first 3.14 multimodal backend** (`backend/aether/main.py` & `services/aether_core`) and a **Holographic Command Centre frontend** (`apps/web`: React 19 + TypeScript + Vite + Tailwind + Framer Motion + Three.js + Zustand + TanStack Query, 32 routed hash modules in `apps/web/src/app/router.ts`).

## One-Step Launch (Windows Command Prompt or PowerShell)
- **Windows Command Prompt (`cmd.exe`) or Explorer:**
  ```bat
  start_aether.bat
  ```
- **PowerShell:**
  ```powershell
  .\start_aether.ps1
  ```
- **Root NPM Scripts (Dev Mode or Tests):**
  ```bat
  npm run dev
  npm run build
  npm test
  ```

*(Manual `cmd.exe` steps if preferred: `copy .env.example .env`, `.\.venv\Scripts\alembic.exe upgrade head`, `.\.venv\Scripts\python.exe -m backend.aether.main --open-desktop`.)*

## Architecture Highlights
- **Holographic Command Centre (`apps/web`):** `holo` obsidian design system (`#060B14` canvas, `#0E1726` surface, `#16243A` raised, `#3FD8FF` operator accent, `#A27BFF` AI accent, `#93E278` ok, `#FF9B2A` warn, `#FF4766` crit), self-hosted `Inter` & `JetBrains Mono`, reactive 3D AETHER neural core (`apps/web/src/three/core/`), on-device MediaPipe `0.10.35` Web Worker gesture control (`apps/web/src/gesture/`), live Windows hardware telemetry, Zustand state, and TanStack Query diagnostics.
- **Python Intelligence & Adaptive Resources (`services/aether_core/ai`, `system`):** Compiled `LangGraph` stateful agent orchestration across 11 seeded specialized agents, multi-provider adapters (`OpenAI`, `Gemini`, `Anthropic`, `Ollama`, `LOCAL_OFFLINE`), 128-D local vector RAG memory, and `AdaptiveResourceManager` (`psutil` + `ONNX Runtime`).
- **Identity & AETHER Sentinel (`services/aether_core/security`, `vision`):** Argon2id password hashing, FIDO2/WebAuthn passkeys, AES-256-GCM encrypted local face descriptors (raw images discarded), centralized `CameraManager`, and an 8-second configurable auto-lock state machine enforced independently on the backend (`423 Locked`).
- **Voice & Motion (`services/aether_core/voice`, `vision/gesture_engine.py`):** Modular `AudioDeviceManager`, NumPy VAD, structured `{intent, entities, requires_confirmation}` parser, `Piper TTS` / Windows `pyttsx3`, `faster-whisper` STT adapter (gracefully gated by host RAM & App Control policy), 21-landmark hand geometry, and a real NumPy Custom Gesture Training Studio with LOOCV accuracy & confusion matrix.
- **Integrations, Devices & Automation:** Real Google OAuth2 (Gmail & Calendar), Home Assistant REST & MQTT gateways, explicitly badged `[SIMULATED]` smart home sandbox, `TRIGGER -> CONDITION -> AI -> ACTION` automation workflows, paired loopback Windows Companion (`127.0.0.1:8421`), and Tauri 2 shell scaffold (`apps/desktop/src-tauri`).

## Repository Layout
- **`apps/web/`** — React 19 + TypeScript + Vite + Three.js Command Centre & 3D AI Core (`src/three/core/`, `src/three/scenes/`, `src/three/shared/`, `src/components/auth/`, `src/components/command-centre/`, `src/components/voice/`, `src/components/welcome/`)
- **`apps/desktop/`** — Tauri 2 desktop shell scaffold
- **`backend/`** — FastAPI launcher (`backend/aether/main.py`), provider validation adapters, and standalone integration test server (`backend/integration_server.py`)
- **`services/aether_core/`** — Core FastAPI app (`0.2.0`), SQLAlchemy/Alembic DB (33 ORM tables; initial migration `b297abdbe239` creates 30, with `provider_test_runs`, `github_repo_bookmarks`, and `project_workspace_items` created via `init_db`), AI orchestration, security, vision, and voice (including ElevenLabs TTS & Instant Voice Cloning)
- **`docs/`** — Consolidated documentation ([docs/README.md](docs/README.md))
- **`scripts/`**, **`infrastructure/`**, **`evals/`**, **`tests/`** — Tooling, Docker/Mosquitto configs, AI evaluation sets, and test suites (`aether-full-check.ps1` runs the full CI-parity local check including Playwright E2E)

## Verification Commands
```bat
.\aether-full-check.ps1
.\.venv\Scripts\python.exe -m pytest tests -v
.\.venv\Scripts\ruff.exe check --select E4,E7,E9,F backend services tests scripts
.\.venv\Scripts\python.exe -m mypy --ignore-missing-imports backend services/aether_core
npm --prefix apps/web run test && npm --prefix apps/web run build
```

## Holographic Command Centre & Gesture Controls (`apps/web/src/`)
- **Launch:** Run `npm run dev` (binds strictly to `http://127.0.0.1:5173/`).
- **Theme System (`stores/aetherThemeStore.ts`):** Defaults to the `holo` palette (`#060B14`, `#0E1726`, `#16243A`, `#3FD8FF`, `#A27BFF`). Switch palettes (`HOLO`, `CYAN`, `TITANIUM`, `OBSIDIAN`, `EMBER`, `LIGHT`) from the top bar at wide viewports or via Command Palette (`Ctrl+K`).
- **Immersive Mode:** Explicit `IMMERSIVE` button enters Fullscreen API (with graceful CSS full-viewport fallback) and exits via `EXIT IMMERSIVE` or `Escape`. Entering immersive mode never activates the camera or microphone.
- **On-Device Gesture Control (`apps/web/src/gesture/`):** Off by default, requires an explicit in-app privacy modal click + browser camera consent, arbitrates against Python Sentinel/OpenCV camera leases when authenticated, runs vendored MediaPipe `0.10.35` inside an ES module Web Worker (`CPU XNNPACK` default with Frame-0 watchdog fallback), supports `balanced` (`320×240`, 1 hand) and `two-hand` (`640×480`, 2 hands) presets, and shuts down immediately via the persistent `CAMERA LIVE` chip, `Ctrl+Shift+G`, lock, logout, or 60 s hidden-tab timeout.
- **Environment Variables:** Only `VITE_INTEGRATION_SERVER_URL` is read in the frontend (defaults to `http://127.0.0.1:8000`). Backend secrets stay strictly server-side in `.env`.
