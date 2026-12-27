# AETHER — Cinematic 3D AI Welcome & Command Centre Implementation

> **Historical snapshot (`2026-12-23`):** Documents the `feat/aether-cinematic-command-centre` milestone (`8f4a8aa`). The default palette and typography later transitioned to the `holo` Obsidian Holographic Command Centre (`Inter`/`JetBrains Mono`), and ElevenLabs TTS & Instant Voice Cloning were integrated on `2026-12-25` (`13ea3f0`). See root [README.md](../../README.md) and [CHANGELOG.md](../../CHANGELOG.md).

## Overview

The primary entry experience for `apps/web` has been reconstructed from the authentication-gated login screen (`OsAuthScreen.tsx`) into a JARVIS-inspired cinematic **Welcome-Home Experience** backed by a custom, state-driven **3D AI Core** (`apps/web/src/three/core/`) and a precision-engineered **obsidian, midnight navy, and electric cyan Command Centre**.

## Key Changes & Architecture

### 1. Audit Summary & Security Preservation
- **Replaced from primary flow:** `apps/web/src/app/OsAuthScreen.tsx` is no longer rendered as the default entry screen in `App.tsx`.
- **Preserved intact:** `apps/web/src/components/AuthPortal.tsx`, backend auth routers (`services/aether_core/api/auth_router.py`), Argon2id/WebAuthn passkey controls, and `423 Locked` Sentinel modal enforcement in `CognitiveOsWorkspace.tsx`.
- **Honest standalone mode:** When no session token is stored, AETHER boots through the welcome sequence directly into the Command Centre with `isAuthenticated={false}` and zero fabricated tokens or mocked backend responses. Operators can connect a live session anytime via the `CONNECT` trigger.

### 2. Modular 3D AI Core (`apps/web/src/three/core/`)
- `coreStates.ts` — 10 real-time state profiles: `INITIALISING`, `IDLE`, `LISTENING`, `PROCESSING`, `THINKING`, `SPEAKING`, `EXECUTING`, `COMPLETED`, `ERROR`, `OFFLINE`.
- `coreShaders.ts` — Custom GLSL shaders for the volumetric Fresnel plasma core, radial scanning rings, and outward energy pulse waves.
- `AetherCore.tsx` — Multi-layered nucleus, faceted inner octahedral lattice, GLSL plasma sphere, wireframe geodesic containment shell, and equatorial band.
- `OrbitalSystem.tsx` — Multi-axis inclined holographic rings, 120 instanced radial measurement ticks, and 12 orbital satellite nodes.
- `ParticleField.tsx` — GPU-efficient `InstancedMesh` particle cloud with state-driven convergence, orbit, and audio ripple.
- `EnergyPulse.tsx` — Expanding outward shockwave rings on boot, state transitions, voice peaks, and completion.
- `CoreLighting.tsx` — Titanium key, cool rim, and dynamic state point lighting.
- `CoreStateController.ts` — Deterministic resolver mapping `CoreVisualState`, `AgentState`, `wsStatus`, and voice mode into the active `AetherCoreState`.
- `AetherScene.tsx` — R3F canvas wrapper with adaptive DPR, GPU-aware `<EffectComposer><Bloom /></EffectComposer>` (HIGH/BALANCED only), pointer-proximity parallax, visibility-aware frame pausing, WebGL context-loss recovery, and sharp pure-SVG 2D holographic fallback.

### 3. Cinematic Welcome Sequence & Command Centre
- `apps/web/src/components/welcome/WelcomeSequence.tsx` — ~5.5s skippable boot sequence (`ESC` / `ENTER` / `SPACE` / `SKIP INTRO`) featuring decoded display typography (`AETHER INITIALISING` → `WELCOME HOME, COMMANDER.` → `AETHER IS ONLINE.`), live 3D core assembly, and honest live readiness readouts. Always replayable via top bar, core stage, or Command Palette (`Ctrl+K`).
- `apps/web/src/components/command-centre/SystemStatusHUD.tsx` — Radial instrumentation overlay with live state badge, audio-reactive waveform, active model, voice availability, WebSocket link, and quick navigation shortcuts.
- `apps/web/src/components/command-centre/VoiceCommandBar.tsx` — Bottom command interface with real microphone capture (`getUserMedia` + Web Audio FFT analyser + Web Speech API), explicit permission/error handling, voice conversation mode toggle, stop generation control, file attachment reference, and keyboard shortcuts (`/`, `Ctrl+Shift+V`, `Ctrl+K`).
- `apps/web/src/components/command-centre/CommandCentre.tsx` — Balanced 3-column desktop Command Centre with collapsible left intelligence panel, dominant central 3D AI core stage, collapsible right system intelligence panel, and live technical footer.

### 4. Design System & Typography
- Default palette shifted to **`CYAN`** (`#03060A` obsidian canvas, `#080E16` midnight navy surface, `#0D1622` graphite elevated, `#00E5FF` electric cyan instrumentation, `#EAF2F8` titanium white text, `#F5A623` subtle amber warnings). Existing `TITANIUM`, `OBSIDIAN`, `EMBER`, and `LIGHT` palettes remain available.
- Typography pairing: `Space Grotesk` (display), `IBM Plex Sans` (UI prose), `JetBrains Mono` (diagnostics/metadata with tabular numerals).

### 5. Honest Integration Status
- **Ollama:** Reflected from real backend `/api/v1/providers/health` probe (`ONLINE` / `OFFLINE`).
- **OmniRoute:** Not installed in this repository — displayed honestly as `UNCONFIGURED`.
- **ElevenLabs:** *Superseded (`2026-12-25`):* At the time of this snapshot ElevenLabs was not configured; TTS & Instant Voice Cloning were subsequently integrated in `13ea3f0` (`services/aether_core/voice/elevenlabs.py`), with live calls still gated on `ELEVENLABS_API_KEY` (and optional `ELEVENLABS_AGENT_ID`/`ELEVENLABS_VOICE_ID`) in `.env`.
- **System telemetry:** Driven strictly by live `psutil` WebSocket frames (`NO FEED` / `N/A` when unavailable).

### 6. Verification
See verification output from `npm --prefix apps/web run typecheck`, `npm --prefix apps/web run test`, and `npm --prefix apps/web run build`.
