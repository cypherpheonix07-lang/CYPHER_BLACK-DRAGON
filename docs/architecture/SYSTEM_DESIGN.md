# AETHER System Design

## Design Principles
1. **Python Owns Intelligence:** AI orchestration (`LangGraph` + multi-provider adapters), computer vision (`OpenCV` + `MediaPipe` + `ONNX Runtime`), speech (`faster-whisper` + `Piper TTS` + `pyttsx3`), automation, security enforcement, and telemetry run in modular Python 3.14 services.
2. **React Owns Spatial Experience:** `apps/web` delivers the 7-image void-black/electric-cyan/amber/crimson tactical HUD backed by `Zustand`, `TanStack Query`, `Framer Motion`, `Three.js`, and authenticated channel WebSockets.
3. **Zero-Trust Backend Authority:** Frontend overlays never guard privileges alone; FastAPI enforces JWT session state, `423 Locked` Sentinel locks, role checks, origin validation, rate limits, and AES-256-GCM encryption.
4. **Native Desktop Separation:** Loopback Windows Companion (`127.0.0.1:8421`) and Tauri 2 shell scaffold expose strictly allowlisted tools without arbitrary shell execution.
5. **Local-First Resilience:** Local auth, telemetry, Sentinel, gestures, offline AI, simulated device sandbox, memory RAG, and notes operate without internet access; cloud services report `requires_credentials` / `offline` honestly.
