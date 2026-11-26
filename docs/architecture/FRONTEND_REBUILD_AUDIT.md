# AETHER Frontend Rebuild Audit & Seven-Reference UI Matrix (Phase 01)

**Audit Date:** 2026-11-26  
**Target Workspace:** `apps/web` + `services/aether_core`

## 1. Existing Repository Frontend & Backend Audit

### Working & Preserved Capabilities
- **Backend (`services/aether_core` & `backend/aether/main.py`):** FastAPI + Uvicorn + SQLAlchemy 2.0 + Alembic (`b297abdbe239`), 30 tables, Argon2id + WebAuthn + AES-256-GCM + `423 Locked` Sentinel enforcement, `CameraManager`, OpenCV face descriptors, 21-landmark NumPy LOOCV Gesture Studio, Voice NLU + VAD + `Piper`/`pyttsx3`, `LangGraph` 10-agent orchestrator, `AdaptiveResourceManager`, Google OAuth2 (Gmail/Calendar), Home Assistant/MQTT + `[SIMULATED]` sandbox, Automation engine, Windows `psutil` telemetry, authenticated WebSockets (`/ws/stream`, `/ws/assistant`, `/ws/voice`, `/ws/vision`, `/ws/security`, `/ws/devices`, `/ws/system`).
- **Frontend (`apps/web`):** React 19, Vite 6, Tailwind v4, Zustand (`hudStore.ts`), TanStack Query, `AuthPortal`, `CommandCentreView`, `AetherCore` (2D SVG), `ParticleBackground` (basic raw Three.js), and 20 module views.

### Architectural & Functional Gaps Addressed in This Rebuild
1. **True React Three Fiber (`@react-three/fiber`) + GLSL 3D Component Library Missing:** Currently only raw `THREE.Points` in `ParticleBackground.tsx` and 2D SVG in `AetherCore.tsx`; lacks lazy-loaded R3F scenes, custom GLSL shaders, adaptive GPU quality (`HIGH | BALANCED | LOW | FALLBACK`), WebGL capability probing, error boundaries, and 16 dedicated 3D visualization components.
2. **Real-Time Architecture Incomplete:** `App.tsx` opens a bare `new WebSocket(...)` without exponential-backoff reconnection, heartbeats, typed event validation, duplicate-event deduplication, data-freshness timestamps, or stale-data / cached-mode indicators.
3. **Fake/Decorative Animation Risk:** The top spectrum bar in `AetherCore.tsx` currently animates `Math.sin(...)` even when audio is idle; rebuilt components will keep audio bars idle/flat when microphone & TTS are inactive and drive motion solely from real state.
4. **Routing, Responsive Navigation & Design Tokens:** Lacks formal `tokens.ts`, structured route state + collapsible desktop/tablet/mobile sidebar alongside the bottom tactical dock, and full Month/Week/Day calendar visualization.
5. **Explicit Action Lifecycle Tracking:** Needs standardized `REQUESTED -> AUTHORIZED -> EXECUTING -> ACKNOWLEDGED -> VERIFIED` (plus `REJECTED | PERMISSION_REQUIRED | TIMED_OUT | FAILED | CANCELLED`) state UI on Assistant, Devices, Voice, and Automations.

---

## 2. Seven-Reference UI Analysis Matrix

| Reference | Page Purpose & Composition | Layout, Cards, Typography & Visual Patterns | 3D & Motion Mapping | Target AETHER Route(s) |
|---|---|---|---|---|
| **Ref 01** (`media_1795669064901_77bd53bf.jpg`) | Volumetric Holographic Projection Stage over dual luminous floor rings and vertical spatial grid rails | Void-black (`#04070D`), glowing `#00E5FF` holographic silhouette, stepped depth calibration rulers, high spatial depth | `AetherCoreScene`, holographic projection rings, volumetric vertical scan planes, `SceneTransition` | **Auth / Onboarding** & **Command Centre Hologram Layer** |
| **Ref 02** (`media_1795669065123_70c908b9.jpg`) | Wide Tactical Console with telemetry matrices, audio analyzer & environment feeds | Top-left oversized amber clock, top-center dual-orbit audio spectrum arc, left camera + media/audio card, symmetrical 3-letter LED matrices (`CPU`, `MEM`, `SEC`, `MIC`, `CAM`), right forecast/status column, twin bottom circular dais rings | `AudioWaveform3D` (live mic-driven), dual orbital rings, reactive spectrum arcs | **Command Centre** & **Voice Command Centre** |
| **Ref 03** (`media_1795669065080_ef09982f.jpg`) | Dual-Polarity Command Frame (`CYAN` left -> `CRIMSON` right tactical bezel) | Chamfered glass outer frame with status indicator dots, octagonal wireframe + glowing triangular Arc Reactor center, left `PWR/SYS_MONITOR` bar card + mini world/network grid, right `SENTINEL/TACTICAL` sweeping radar scope + status pills, floor dais ring | `SecurityVisualization` (3D threat perimeter & radar sweep), `AetherCoreModel` octagonal/triangular reactor shader | **Sentinel Security Centre** & **Command Centre Core** |
| **Ref 04** (`media_1795669065081_f279c9a4.jpg`) | High-contrast Blueprint Schematic & Precision Biometric Wireframe | Crisp `#04070D` background, thin `#00E5FF` schematic wireframes with `#FF2A2A` structural accent ribs, bottom-left precision circular dial widget, radial turbine/gear calibration schematics | `GestureLandmarkScene` / wireframe blueprint shader, biometric reticle rings | **Face Recognition / Onboarding** & **System Operations Blueprint** |
| **Ref 05** (`media_1795669065085_1482efb3.jpg`) | Multi-Wing Rainmeter-style Desktop Command HUD | Top-left rotating operator emblem + slanted chamfered nav tabs, vertical segmented RAM/CPU meter, huge multi-ring degree-ticked center dial, oversized day/date header, mid-right semi-circular amber/cyan control wheel + lock/power actions, centered bottom tactical dock | Multi-ring counter-rotating telemetry rings, `SystemTelemetryScene`, responsive wing tilt | **Global Layout Shell**, **Navigation**, **Command Centre** |
| **Ref 06** (`media_1795669065125_dac1f9ce.jpg`) | Neon Cyan Circuit-Callout HUD & Persistent Notes | Left double-ring Date, Battery, and CPU circular gauges; center glowing core with diagonal circuit-board leader lines left/right to modules; lower `ENABLING SYSTEMS` spec grid; right `INTEL/FEED` & framed `NOTES` box | `NeuralNetworkScene` & `InteractiveDataGlobe` / node leader links | **Command Centre Callouts**, **Memory Centre**, **Integrations** |
| **Ref 07** (`media_1795669065145_9f50a4ed.jpg`) | 3D Perspective-Tilted Tactical Diagnostics HUD | Angled left `SYSTEM DIAGNOSTICS` wing (`perspective(1400px) rotateY(±10deg)`) with biometric wireframe & Fan/CPU/Up/Down bars; huge radial compass (`N/E/S/W` + equalizer); angled `DISK STATUS` & `USB STORAGE INFO` wings | True 3D `SpatialPanel` perspective depth, `DeviceVisualization`, real `psutil` disk/USB/network bars | **Command Centre 3D Wings**, **Device Control**, **Analytics** |

---

## 3. Dependency & Compatibility Decisions
- **Add `@react-three/fiber@^9.0.0` & `@react-three/drei@^10.0.0`:** Verified compatible with React `19` and Three.js `0.173+`.
- **Do NOT add Babylon.js, PlayCanvas, A-Frame, Next.js, or React Three Rapier:** Keeps single unified Vite + React 19 + Three.js / React Three Fiber rendering pipeline without competing engines or unnecessary physics bundle bloat.
- **Lazy-load 3D scenes & enforce WebGL capability detection (`AdaptiveCanvas`):** Prevents hidden WebGL contexts from consuming GPU/RAM on this `15.75 GB` host and guarantees full usability on WebGL-less/reduced-motion/mobile browsers via `FallbackScene`.
