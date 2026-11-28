# Frontend Interaction Inventory

Every interactive element implemented across the AETHER HUD UI maps to a concrete client or backend action:

| UI Control / Surface | Location | Required & Verified Behaviour |
|---|---|---|
| **Top Navigation Tabs** (8 tabs) | `TopNavigation.tsx` | Switches active route (`#/<module>`), sets `aria-current="page"`, supports `ArrowLeft`/`ArrowRight` keyboard cycling. |
| **Left Vertical Sidebar** (25 items across 5 groups) | `SideNavigation.tsx` | Expands/collapses (`Collapse sidebar`), navigates all 25 modules, opens mobile slide-over drawer `< lg`, provides tooltips in compact mode. |
| **Central Reactor 16-Plate Ring** | `ReactorCore.tsx` | Hovering reveals target label (`SEGMENT TARGET`), clicking navigates directly to module, keyboard arrows + Enter cycle and activate segments. |
| **Central Reactor Hub Button** | `ReactorCore.tsx` | Opens the `CommandPalette` (`Ctrl+K`) or custom action callback. |
| **Radial Launcher Toggle (`RADIAL LAUNCHER`)** | `RadialLauncher.tsx` | Toggles 8-button radial shortcut overlay around reactor perimeter; each menuitem navigates cleanly and closes overlay. |
| **3D Mode Switch (`ENTER IMMERSIVE 3D`)** | `ReactorCore.tsx`, `TopNavigation.tsx` | Defaults to `STANDARD MODE` (`false`), explicitly mounts lazy Three.js `AetherCoreScene` on demand (`aria-pressed`). |
| **Validate API Key (`VALIDATE`)** | `AiProvidersPage.tsx`, `ConnectionCard.tsx` | Calls `POST /api/v1/providers/openai/validate` or `/gemini/validate`; displays HTTP status, latency, discovered model count, and real error category. |
| **Discover Models (`DISCOVER`)** | `AiProvidersPage.tsx` | Calls `POST /api/v1/providers/{slug}/models/discover` and populates selectable model dropdown dynamically. |
| **Remove DB Key (`REMOVE DB KEY`)** | `AiProvidersPage.tsx` | Prompts `window.confirm()`, calls `DELETE /api/v1/providers/{slug}/credential`, wipes DB cipher and resets status cleanly. |
| **Run Test & Cancel Test (`RUN TEST` / `CANCEL TEST`)** | `ApiTestingLabPage.tsx` | `RUN TEST` invokes `POST /api/v1/providers/{slug}/test`; `CANCEL TEST` fires `AbortController.abort()` AND `POST /api/v1/providers/tests/{run_id}/cancel`. |
| **Run Comparison Suite (`RUN SUITE`)** | `ApiTestingLabPage.tsx` | Invokes `POST /api/v1/providers/test-suite/run`, renders side-by-side OpenAI vs Gemini metrics and filterable/exportable JSON history. |
| **GitHub Search & Filters (`SEARCH`)** | `GitHubExplorerPage.tsx` | Calls `GET /api/v1/github/repositories/search` with query, language, topic, stars & sort filters; never uses fabricated repos. |
| **Inspect & Bookmark Repo (`SAVE REF`)** | `GitHubExplorerPage.tsx`, `RepositoryEngineeringLabPage.tsx` | Calls `GET /api/v1/github/repositories/{owner}/{repo}` read-only inspector; saves/deletes bookmarks cleanly with confirmation. |
| **Project Workspace CRUD** | `ProjectsPage.tsx` | Creates (`POST`), bumps progress/pauses (`PATCH`), filters, and deletes (`DELETE` + `window.confirm`) SQL-persisted projects. |
| **Bottom System Task Bar & Live Console** | `SystemTaskBar`, `LiveConsole` | Dispatches NLU commands, refreshes safe non-paid connectivity, opens collapsible WebSocket `LiveConsole` (Pause/Resume, Clear, Severity filter, Auto-scroll, JSON Export). |
| **Automation Pause/Resume & Delete** | `AutomationStudioView` | Toggles `is_enabled` (`PATCH /api/v1/automations/{id}`), runs workflow, deletes with `window.confirm`. |
| **Opt-in Camera & Stop Controls** | `MultimodalModules.tsx` | Camera never starts automatically; explicit opt-in button opens WebRTC stream and `STOP CAMERA` releases media tracks cleanly. |
