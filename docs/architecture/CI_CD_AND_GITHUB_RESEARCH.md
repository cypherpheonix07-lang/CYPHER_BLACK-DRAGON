# AETHER Architecture, GitHub Research & Hardened CI/CD Guide

## 1. Focused Public GitHub Repository Research (Verified Directly Against Repositories & `LICENSE` Files)

| Repository | URL | Purpose | License (Verified) | Maintenance & Security Fit | Decision |
|---|---|---|---|---|---|
| `langchain-ai/langgraph` | `https://github.com/langchain-ai/langgraph` | Stateful multi-step AI agent orchestration graph | **MIT License** | Active (`pushed_at: 2026-11-26`); clean Python `TypedDict` state graphs without forced SaaS runtime | **Adopted** (`langgraph>=1.0.0` in `services/aether_core/ai/langgraph_engine.py`) |
| `pmndrs/react-three-fiber` | `https://github.com/pmndrs/react-three-fiber` | Declarative React reconciler for Three.js WebGL scenes | **MIT License** | Active (`pushed_at: 2026-10-21`); React 19 compatible (`^9.8.2`), zero proprietary lock-in | **Adopted** (`apps/web` Immersive 3D scenes) |
| `pmndrs/drei` | `https://github.com/pmndrs/drei` | Reusable Three.js camera/control helpers | **MIT License** | Active (`pushed_at: 2026-11-17`); tree-shaken selective helper usage (`OrbitControls`) | **Adopted** (`apps/web` `^10.7.9`) |
| `mrdoob/three.js` | `https://github.com/mrdoob/three.js` | Core WebGL/WebGL2 rendering & GLSL shaders | **MIT License** | Industry-standard JS 3D engine (`0.173.0`); separated cleanly into lazy `three-engine` chunk | **Adopted** |
| `LibreChat-AI/LibreChat` | `https://github.com/LibreChat-AI/LibreChat` | Multi-provider chat UI & endpoint isolation reference | **MIT License** | Clean reference for provider-agnostic abstraction and per-user rate limits | **Reference Only** (kept custom tactical React + FastAPI stack) |
| `BerriAI/litellm` | `https://github.com/BerriAI/litellm` | Multi-LLM proxy/adapter router | **Dual: MIT core + `litellm/enterprise/LICENSE`** | Heavier proxy dependency surface; enterprise directory governed separately | **Reference Only** (kept native lightweight `providers.py` adapters) |
| `open-webui/open-webui` | `https://github.com/open-webui/open-webui` | Self-hosted chat frontend | **Open WebUI License (Source-Available / Conditional)** | Clause 4 prohibits removing/replacing Open WebUI branding beyond 50 end-users without commercial license | **Rejected** (restrictive white-label/branding terms) |
| `langgenius/dify` | `https://github.com/langgenius/dify` | LLM workflow platform | **Modified Apache-2.0 (Source-Available)** | Restricts multi-tenant cloud usage, frontend logo/copyright removal, and asserts appearance patent | **Rejected** (conditional licensing) |
| `modelcontextprotocol/python-sdk` | `https://github.com/modelcontextprotocol/python-sdk` | Standard MCP server/client protocol in Python | **MIT License** | Clean MIT contract for future external tool connectors | **Reference / Future Extension** |
| `gitleaks/gitleaks` | `https://github.com/gitleaks/gitleaks` | Secret leak scanning patterns | **MIT License** | Pattern model reference for `scripts/verify_ci_checks.py` | **Pattern Adopted** |
| `dequelabs/axe-core` | `https://github.com/dequelabs/axe-core` | Accessibility DOM audit engine | **MPL-2.0** | Reference baseline for semantic ARIA roles & keyboard tests | **Reference** |

---

## 2. Language & Framework Stack Rationale

- **Python (`3.11+`, local `3.14`) + FastAPI + SQLAlchemy 2.0:** Powers API gateway, Argon2id/WebAuthn/AES-256-GCM cryptography, Sentinel 8s state machine, LangGraph orchestration, local RAG embeddings (`numpy`), OpenCV/gesture ML, and Windows `psutil` telemetry.
- **TypeScript + React 19 + Vite 6 + Tailwind v4:** Powers the responsive Standard HUD default (`STANDARD MODE`) and opt-in keyboard/touch-accessible interactive views.
- **Three.js + `@react-three/fiber` + `@react-three/drei` + GLSL shaders:** Loaded lazily **only** when the operator opts into `IMMERSIVE 3D` or launches a 3D diagnostic view, with automatic `FALLBACK` when WebGL or GPU memory is unavailable.
- **Deliberately Excluded Frameworks:** Did not add `Babylon.js`, `PlayCanvas`, `A-Frame`, `React Three Rapier`, `Spline`, or `Next.js` because Vite + React 19 + R3F avoids competing WebGL runtimes, extra physics WASM payloads, and redundant SSR frameworks.

---

## 3. Hardened CI/CD Architecture (`.github/workflows/`)

- [ci.yml](../../.github/workflows/ci.yml): Top-level `permissions: contents: read`, strict `concurrency` cancellation, all actions pinned to immutable 40-character commit SHAs (`actions/checkout@f548e57e544e1ff5a4c46bf1e1b8685f8e4a348a`, `actions/setup-python@5043d30437de73e5e7500b5c41676e0c30aa54f2`, `actions/setup-node@66f83c8206e0997178c8fd7bf1da9efccf5dd388`, `actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9`), running:
  1. `security-and-hygiene` (`scripts/verify_ci_checks.py --ci` secret/SHA/unsafe-HTML check + `npm --prefix apps/web audit --omit=dev --audit-level=high`)
  2. `backend-quality-and-ai-evals` (`ruff`, `mypy`, `pytest tests -v` including `evals/aether_eval_set.json`)
  3. `frontend-quality-and-3d` (`npm ci`, `tsc --noEmit`, `vitest run`, `vite build`, `--check-dist` asset integrity)
- [release.yml](../../.github/workflows/release.yml): Runs reproducible build + live Uvicorn SPA/WebSocket smoke test, generates SHA-256 tarball checksums, and requires `environment: production` manual approval before deployment promotion.
- [CODEOWNERS](../../.github/CODEOWNERS): Requires maintainer review for `.github/`, cryptography/security paths, and dependency locks.

---

## 4. Environment Configuration & Secret Boundary

- Never place API keys in frontend source, tracked files, screenshots, CI YAML, or `.env.example`.
- All provider secrets (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_CLIENT_SECRET`) remain strictly server-side in gitignored `.env` or encrypted via AES-256-GCM inside SQLite (`AIProvider.encrypted_api_key`).
