# AETHER — Local-First Multimodal AI Personal Operating Environment

**A**utonomous **E**nvironment for **T**echnology, **H**uman **E**ngagement & **R**esponse.

Built with a **Python-first 3.14 multimodal backend** (`backend/aether/main.py` & `services/aether_core`) and a **Spatial Tactical HUD frontend** (`apps/web`: React 19 + TypeScript + Vite + Tailwind + Framer Motion + Three.js + Zustand + TanStack Query) styled directly from the 7 tactical HUD visual references.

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
- **Spatial 7-Image Tactical HUD (`apps/web`):** Void-black (`#04070D`), electric cyan (`#00E5FF`), tactical amber (`#FF5500` / `#FFB020`), crimson (`#FF2A2A`), perspective-tilted 3D wings, multi-ring concentric reactive AETHER Core, sweeping Sentinel radar, live Windows hardware telemetry, Zustand state, TanStack Query resource diagnostics, and 20 dedicated modules.
- **Python Intelligence & Adaptive Resources (`services/aether_core/ai`, `system`):** Compiled `LangGraph` stateful agent orchestration across 10 specialized agents, multi-provider adapters (`OpenAI`, `Gemini`, `Anthropic`, `Ollama`, `LOCAL_OFFLINE`), 128-D local vector RAG memory, and `AdaptiveResourceManager` (`psutil` + `ONNX Runtime`).
- **Identity & AETHER Sentinel (`services/aether_core/security`, `vision`):** Argon2id password hashing, FIDO2/WebAuthn passkeys, AES-256-GCM encrypted local face descriptors (raw images discarded), centralized `CameraManager`, and an 8-second configurable auto-lock state machine enforced independently on the backend (`423 Locked`).
- **Voice & Motion (`services/aether_core/voice`, `vision/gesture_engine.py`):** Modular `AudioDeviceManager`, NumPy VAD, structured `{intent, entities, requires_confirmation}` parser, `Piper TTS` / Windows `pyttsx3`, `faster-whisper` STT adapter (gracefully gated by host RAM & App Control policy), 21-landmark hand geometry, and a real NumPy/SciPy Custom Gesture Training Studio with LOOCV accuracy & confusion matrix.
- **Integrations, Devices & Automation:** Real Google OAuth2 (Gmail & Calendar), Home Assistant REST & MQTT gateways, explicitly badged `[SIMULATED]` smart home sandbox, `TRIGGER -> CONDITION -> AI -> ACTION` automation workflows, paired loopback Windows Companion (`127.0.0.1:8421`), and Tauri 2 shell scaffold (`apps/desktop/src-tauri`).

## Repository Layout
- **`apps/web/`** — React 19 + TypeScript + Vite + Three.js Command Centre & 3D AI Core (`src/three/core/`, `src/three/scenes/`, `src/three/shared/`, `src/components/auth/`, `src/components/command-centre/`, `src/components/voice/`, `src/components/welcome/`)
- **`apps/desktop/`** — Tauri 2 desktop shell scaffold
- **`backend/`** — FastAPI launcher (`backend/aether/main.py`), provider validation adapters, and standalone integration test server (`backend/integration_server.py`)
- **`services/aether_core/`** — Core FastAPI app, SQLAlchemy/Alembic DB, AI orchestration, security, vision, and voice (including ElevenLabs TTS & Instant Voice Cloning)
- **`docs/`** — Consolidated documentation ([docs/README.md](docs/README.md))
- **`scripts/`**, **`infrastructure/`**, **`evals/`**, **`tests/`** — Tooling, Docker/Mosquitto configs, AI evaluation sets, and test suites

## Verification Commands
```bat
.\.venv\Scripts\python.exe -m pytest tests -v
.\.venv\Scripts\ruff.exe check --select E4,E7,E9,F services backend tests
.\.venv\Scripts\python.exe -m mypy --ignore-missing-imports backend services/aether_core
npm --prefix apps/web run test && npm --prefix apps/web run build
```

## J.A.R.V.I.S. Mark-52 Holographic HUD (`apps/web/src/hud/`)
- **Run HUD:** Launch `npm run dev` (or visit `http://127.0.0.1:5173/` or `#/hud`). For dev-only alignment verification, append `?overlay=1` (automatically stripped in production builds).
- **RGB Channel Theming:** Open the **RGB Chromatics** palette drawer (`Z3` header) to switch among `Arc Cyan`, `Mark-III Red/Gold`, `Stealth Green`, and `Violet Ops` or adjust live `--rgb-primary` / `--rgb-secondary` / `--rgb-accent` sliders across CSS, SVG, and Three.js shaders with zero reload.
- **52-Module Registry:** Defined in [`useModuleRegistry.ts`](apps/web/src/hud/hooks/useModuleRegistry.ts) combining the 25 AETHER frontend views, 20 Mark-52 actions, and 7 kernel engines. Invoking any module lights its corresponding tick (`M01`–`M52`) on the chest Arc Reactor ring for 1.5s. Open the Command Palette with `/` or `Ctrl+K`.
- **Environment Variables:** `VITE_ENABLE_WEBGPU=false`, `VITE_ENABLE_XR=false` (WebGPU/WebXR safely gated off by default). Backend secrets (`GITHUB_TOKEN`, `OPENAI_API_KEY`, `GEMINI_API_KEY`) stay strictly server-side in `.env` and are proxied via `/api/v1/github/profile-repos` and `/api/v1/telemetry/sse`.
- **Custom 3D Hero Asset:** Place an optional `apps/web/public/models/hero.glb` to augment the procedural wireframe Iron Man bust (graceful procedural SVG + R3F fallback always renders automatically).
