# AETHER System Architecture

See also detailed specifications in [docs/AETHER/SYSTEM_ARCHITECTURE.md](file:///c:/Users/Phanindra/OneDrive/Desktop/CODING%20PROJECTS/CYPHER-BLACK_DRAGON/docs/AETHER/SYSTEM_ARCHITECTURE.md) and [docs/AETHER/DATABASE_DESIGN.md](file:///c:/Users/Phanindra/OneDrive/Desktop/CODING%20PROJECTS/CYPHER-BLACK_DRAGON/docs/AETHER/DATABASE_DESIGN.md).

## High-Level Topology (Local-First Modular Monolith)

```
+-------------------------------------------------------------------------+
| AETHER EXPERIENCE LAYER                                                 |
|  - apps/web (React 19, TypeScript, Vite, Tailwind, Framer Motion, 3D)   |
|  - apps/desktop (Python Edge/WebView2 Launcher + Tray + Tauri 2 Shell)  |
+------------------------------------+------------------------------------+
                                     | HTTPS / Authenticated WebSockets
                                     | Loopback 127.0.0.1:8420 & :8421
+------------------------------------v------------------------------------+
| AETHER PYTHON CORE (services/aether_core — FastAPI + Uvicorn)           |
|                                                                         |
|  [Identity & Auth]   Argon2id · WebAuthn/FIDO2 · JWT Sessions · RateLim |
|  [AETHER Sentinel]   OpenCV/MediaPipe Face Verify · 8s Lock State Mach  |
|  [AETHER Motion]     MediaPipe 21-pt Hand Landmarks · sklearn Studio    |
|  [AETHER Voice]      NLU Intent Parser · Policy Gate · pyttsx3 / Mic    |
|  [AI Intelligence]   OpenAI · Gemini · Anthropic · Ollama · Offline     |
|                      + 10 Specialized Agents + Vector Memory RAG        |
|  [AETHER Connect]    Google OAuth2 (Gmail/Calendar) · GitHub · Notion   |
|  [Device Gateway]    Home Assistant · MQTT · Explicitly Labeled Sandbox |
|  [AETHER Automate]   TRIGGER -> CONDITION -> AI -> PERMISSION -> ACTION |
|  [Windows Companion] Paired Loopback Bridge · Restricted Tool Registry  |
+------------------------------------+------------------------------------+
                                     |
+------------------------------------v------------------------------------+
| LOCAL DATA & CRYPTOGRAPHIC INFRASTRUCTURE                               |
|  - SQLAlchemy 2 Async + Alembic (SQLite local default / PostgreSQL+pgv) |
|  - AES-256-GCM Encrypted Secrets, OAuth Tokens, Face Templates          |
|  - Immutable SecurityEvent & AuditLog Trails                            |
+-------------------------------------------------------------------------+
```

## Subsystems & Boundaries
1. **Strict Backend Enforcement:** Frontend lock screens, UI role checks, and AI tool calls never bypass backend session, RBAC, and permission verification.
2. **Untrusted Content Isolation:** Emails, calendar descriptions, web snippets, memory entries, and MQTT payloads are treated as untrusted data and cannot grant permissions or modify security policies.
3. **Honest Capability Reporting:** Every provider, integration, sensor, and device reports real health/status (`IMPLEMENTED`, `LOCAL_OFFLINE`, `SIMULATED`, `REQUIRES_CREDENTIALS`, or `HARDWARE_UNAVAILABLE`).
