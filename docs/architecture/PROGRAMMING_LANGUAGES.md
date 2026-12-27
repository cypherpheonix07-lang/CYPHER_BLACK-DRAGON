# Programming Languages & Formats Inventory — AETHER

> Verified directly via `git ls-files` (**301 tracked files**) on branch `feat/holo-command-centre` (`e5ecdd7`).

---

## 1. Core Programming & Shader Languages

| # | Language | File Count | Primary Locations | Purpose in AETHER |
|---|---|---|---|---|
| 1 | **Python** (`>=3.11`, local `.venv` `3.14.6`) | **86** `.py` + **1** `.mako` | `services/aether_core/**`, `backend/**`, `scripts/*.py`, `tests/**`, `services/aether_core/db/migrations/script.py.mako` | Core FastAPI backend, authenticated WebSockets (`ws.py` with `Origin` allowlist), SQLAlchemy/Alembic DB & migrations, LangGraph agent orchestration, AI provider gateways (OpenAI, Gemini, Anthropic, Ollama), ElevenLabs TTS/voice-clone HTTP client, local TTS/STT/NLU, Windows Companion (`:8421`), OpenCV/MediaPipe vision & Sentinel lock, security/audit logging, integration verification server (`backend/integration_server.py`), and `pytest` suites. |
| 2 | **TypeScript / TSX** (`^5.7.3`) | **68** `.tsx` + **39** `.ts` (**107** total) | `apps/web/src/**`, `apps/web/e2e/hud.spec.ts`, `apps/web/playwright.config.ts` | Entire React 19 frontend: `holo` Command Centre, Welcome sequence, 6-hub OS shell, Zustand stores (`aetherThemeStore`, `hudStore`, `gestureStore`, `cognitiveAgentStore`), Three.js / R3F (`apps/web/src/three/scenes/` has 7 scene modules, plus `core/AetherScene.tsx`), on-device hand gesture engine (`src/gesture/*`: `cameraManager`, `gesture.worker`, `features`, `filters`, `machine`, `dispatch`, `fusion`, `useGesture`), Vitest unit tests, and Playwright E2E specs. |
| 3 | **GLSL** (WebGL shader language, inline) | **2** embedded `.ts` files | `apps/web/src/three/core/coreShaders.ts`, `apps/web/src/three/shaders/aetherShaders.ts` | Custom vertex & fragment shaders for the 3D AI core Fresnel plasma sphere, sweeping scanner rings, radial energy pulse waves, and holographic atmospheric effects. |
| 4 | **JavaScript / ESM** | **2** `.mjs` + **2** `.js` | `scripts/dev_runner.mjs`, `scripts/vendor_mediapipe_wasm.mjs`, `apps/web/eslint.config.js`, `apps/web/public/mediapipe/wasm/vision_wasm_module_internal.js` | Node.js dev orchestrator (`dev_runner.mjs`), predev/prebuild MediaPipe WASM asset copier (`vendor_mediapipe_wasm.mjs`), ESLint flat config, and vendored MediaPipe Tasks Vision JS module loader. |
| 5 | **CSS / Tailwind CSS v4** | **3** `.css` | `apps/web/src/index.css`, `apps/web/src/styles/aether-os.css`, `apps/web/src/styles/aether-command-centre.css` | Design tokens (`--os-*` CSS custom properties for `holo` and alternate themes), `@font-face` declarations for self-hosted `Inter` & `JetBrains Mono`, micro-grid & chamfered panel styling, responsive 3-column desktop/tablet/mobile layouts, and gesture highlight/T2 focus states. |
| 6 | **Rust** (`2021` edition) | **1** `.rs` | `apps/desktop/src-tauri/src/main.rs` | Tauri 2 native Windows desktop shell entrypoint wrapping the built Vite web frontend with strict offline CSP. |
| 7 | **HTML** | **2** `.html` | `apps/web/index.html`, `docs/archive/jarvis-exact-clone-3d-rgb.html` | Vite SPA root shell (inline SVG favicon, zero Google Fonts CDN links) plus one archived standalone prototype reference. |
| 8 | **PowerShell** | **3** `.ps1` | `start_aether.ps1`, `scripts/backup_aether.ps1`, `aether-full-check.ps1` | Windows startup automation launcher, local AETHER backup script, and full CI-parity local check runner. |
| 9 | **Windows Batch** | **1** `.bat` | `start_aether.bat` | One-click Windows wrapper invoking the AETHER startup flow. |
| 10 | **WebAssembly** (binary runtime) | **1** `.wasm` | `apps/web/public/mediapipe/wasm/vision_wasm_module_internal.wasm` | Vendored MediaPipe Tasks Vision `0.10.35` runtime executing on-device `GestureRecognizer` (XNNPACK CPU) inference inside the ES module Web Worker. |

---

## 2. Configuration, Data, Infrastructure & Documentation Formats

| Format | Count | Locations | Purpose |
|---|---|---|---|
| **Markdown** (`.md`) | **66** | `README.md`, `CHANGELOG.md`, `docs/**` | Architecture, API audits, frontend design decisions, deployment, security, testing guides, and archived reports. |
| **JSON** (`.json`) | **7** | `package.json`, `apps/web/package.json`, `apps/web/package-lock.json`, `apps/web/tsconfig.json`, `apps/desktop/src-tauri/tauri.conf.json`, etc. | Node/npm manifests & lockfiles, TypeScript compiler settings, and Tauri 2 window/CSP configuration. |
| **YAML** (`.yml`) | **6** | `.github/workflows/{ci,api-integration-tests,dependency-audit,release,security-scan}.yml`, `docker-compose.yml` | GitHub Actions CI/CD, security/dependency audits, and Docker Compose service definitions. |
| **TOML** (`.toml`) | **2** | `pyproject.toml`, `apps/desktop/src-tauri/Cargo.toml` | Python packaging/Ruff/pytest/mypy config and Rust/Tauri Cargo manifest. |
| **INI / Conf / Text / Misc** | **11** | `alembic.ini`, `infrastructure/mosquitto/mosquitto.conf`, `requirements.txt`, `apps/web/public/models/SHA256SUMS.txt`, `.env.example`, `.gitignore`, `.github/CODEOWNERS`, `apps/web/public/fonts/*.woff2` (3), `apps/web/public/models/gesture_recognizer.task` (1) | Alembic migration settings, MQTT broker config, Python deps, model checksum, environment template, repo hygiene, self-hosted fonts, and MediaPipe gesture model binary. |

---

## 3. Notes

- **SQL:** No standalone `.sql` files exist; database schema and queries are authored in Python via SQLAlchemy ORM and Alembic (`script.py.mako` + `services/aether_core/db/migrations/`).
- **Changes vs `ded476f`:** Total tracked `295 → 301` (`.tsx` `66 → 68`, `.ts` `38 → 39`, `.ps1` `2 → 3`, `.md` `64 → 66`).
