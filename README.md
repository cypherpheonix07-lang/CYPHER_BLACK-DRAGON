# AETHER — Local-First Multimodal AI Personal Operating Environment

**A**utonomous **E**nvironment for **T**echnology, **H**uman **E**ngagement & **R**esponse.

Built with an **advanced Python 3.14 multimodal backend** (`services/aether_core`) and a **Spatial Tactical HUD frontend** (`apps/web`, React 19 + TypeScript + Vite + Tailwind + Framer Motion + Three.js) styled directly from the 7 tactical HUD visual references.

## Architecture Highlights
- **Spatial 7-Image Tactical HUD (`apps/web`):** Void-black (`#04070D`), electric cyan (`#00E5FF`), tactical amber (`#FF5500` / `#FFB020`), crimson (`#FF2A2A`), perspective-tilted 3D wings, multi-ring concentric reactive AETHER Core, sweeping Sentinel radar, live Windows hardware telemetry, and 20 functional modules.
- **Identity & AETHER Sentinel (`services/aether_core/security`, `vision`):** Argon2id password hashing, FIDO2/WebAuthn passkeys, AES-256-GCM encrypted local face descriptors (raw images discarded), and an 8-second configurable auto-lock state machine enforced independently on the backend (`423 Locked`).
- **AETHER Voice & Motion (`services/aether_core/voice`, `vision/gesture_engine.py`):** Web Audio waveform, NLU intent parser with permission gates, Windows SAPI5 TTS (`pyttsx3`), 21-landmark hand geometry, and a real NumPy/SciPy Custom Gesture Training Studio with leave-one-out cross-validation and confusion matrix reporting.
- **Multi-Model AI Orchestrator & 10 Agents (`services/aether_core/ai`):** OpenAI (`gpt-5.2`), Gemini (`gemini-3-flash-preview`), Anthropic (`claude-sonnet-4-5`), Ollama local fallback, deterministic `LOCAL_OFFLINE` mode, and 128-D local vector RAG personal memory.
- **Integrations, Devices & Automation (`services/aether_core/integrations`, `devices`, `automation`, `companion`):** Real Google OAuth2 (Gmail & Calendar), Home Assistant REST & MQTT gateways, explicitly badged `SIMULATED` smart home sandbox, `TRIGGER -> CONDITION -> AI -> ACTION` automation workflows, and a paired loopback Windows Companion (`127.0.0.1:8421`) + Edge WebView2 launcher.

## Quick Start
```powershell
# 1. Copy environment config (optional cloud API keys)
Copy-Item .env.example .env

# 2. Apply SQLAlchemy/Alembic database migrations
.\.venv\Scripts\alembic.exe upgrade head

# 3. Build frontend HUD (already compiled in apps/web/dist, rebuild after UI edits)
Push-Location apps\web; npm run build; Pop-Location

# 4. Launch AETHER server + Windows Companion + Desktop Edge WebView window
.\.venv\Scripts\python.exe -m services.aether_core.cli serve --open-desktop
```

## Verification Commands
```powershell
.\.venv\Scripts\python.exe -m pytest tests -v
Push-Location apps\web; npm run test; npm run build; Pop-Location
```
