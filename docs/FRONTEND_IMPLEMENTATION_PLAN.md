# Frontend Implementation Plan

## Phases & Scope
1. **Design Tokens & CSS Utilities (`src/styles/tokens.ts`, `src/index.css`):**
   - Apply Prompt 1 color tokens (`#05080D`, `#090F16`, `#101820`, `#151F29`, `#00D9F5`, `#168BFF`, `#00B9C7`, `#EAF7FC`, `#8BA4B3`, `#506471`, `#263944`, `#23D99A`, `#F3B34C`, `#FF515B`).
   - Load `Space Grotesk`, `Inter`, and `JetBrains Mono` cleanly alongside `Orbitron` fallback in `index.html`.
   - Define crisp chamfered panels, angled tab clips (`hud-slant-tab`), scanline overlay, thin `#263944` hairlines, and `prefers-reduced-motion` safety.
2. **Component Architecture (`src/components/`):**
   - `hud/`: `HUDFrame` (preserve alias `HudFrame`), `MetricWidget`, `StatusIndicator`, `LoadingState`, `ErrorState`, `EmptyState`, `ModuleContainer`.
   - `navigation/`: `TopNavigation`, `SideNavigation` (preserve `SidebarNav`), `TacticalDock`.
   - `reactor/`: `ReactorCore`, `RadialLauncher`, `RadialGauge` (preserve `AetherCore` compatibility).
   - `telemetry/`: `SystemClock`, `TelemetryPanel`, `ConnectionCard`, `ActivityStream`.
   - `console/` & `shared/`: `SystemTaskBar`, `LiveConsole`, `CommandPalette`, `NotificationCenter`, `FloatingControl`.
3. **Complete Page Modules (`src/pages/` & `src/modules/`):**
   - `CommandCentreView`: 6-region Image-3 composition + responsive collapse on laptop/tablet/mobile.
   - `AiProvidersPage` (replaces/enhances `AiModelControlView`): OpenAI + Gemini + Anthropic + Ollama + Offline credential vault & real upstream validation/discovery.
   - `ApiTestingLabPage`: Prompt tester, model discovery dropdown, `AbortController` cancel button, latency/HTTP/token readouts, side-by-side OpenAI vs Gemini comparison, filter/JSON+CSV export.
   - `GitHubExplorerPage`: Real GitHub search + language/topic/stars filters + sort + README/tree/dependencies/workflows/license/commits inspector + bookmarking.
   - `RepositoryEngineeringLabPage`: Read-only compatibility, license, maintenance, security posture evaluator + comparison table.
   - `ProjectsPage`: Persisted SQLite/Postgres CRUD projects, build checks, linked repositories.
   - `SystemMonitorPage`: Live backend health, DB connectivity, OpenAI/Gemini/GitHub status, host telemetry (`psutil` or `UNAVAILABLE`), service latency/error summary.
   - `LiveConsolePage`: Interactive event log viewer with search, severity filter, pause/resume stream toggle, clear buffer, JSON export, auto-scroll.
   - Preserve & restyle all existing modules (`AiAssistantView`, `AgentCommandView`, `PersonalMemoryView`, `VoiceIntelligenceView`, `GestureIntelligenceView`, `FaceRecognitionView`, `SecuritySentinelView`, `DeviceEcosystemView`, `SmartHomeView`, `GmailCommandView`, `CalendarCommandView`, `DigitalIntegrationsView`, `AutomationStudioView`, `FileIntelligenceView`, `BrowserControlView`, `SettingsAdminView`).
4. **Verification Gate:**
   - `tsc --noEmit`, `vitest run` (unit + UI interaction + keyboard accessibility tests), `vite build`, `scripts/verify_ci_checks.py --ci --check-dist`, headless Chrome CDP inspection across desktop (`1440x900`), laptop (`1200x768`), tablet (`768x1024`), mobile (`390x844`), and live screenshot verification.
