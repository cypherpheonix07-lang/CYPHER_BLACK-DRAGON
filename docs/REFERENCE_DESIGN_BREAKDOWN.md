# Visual Reference Design Breakdown

## 1. Reference Priority & Roles
1. **Primary Master Reference (`media_1795851391494_a02052cc.jpg` / Image 3):** Defines the full-screen 16:9 widescreen composition, `#05080D` dark-graphite backdrop, bright `#00D9F5` / `#168BFF` concentric circular reactor, top angled navigation strip, top-left OS badge (`AETHER OS // VER 2.0`), top-right bold calendar date chip, left vertical angled navigation rail + segmented meter + bottom-left connectivity widget, right-side digital clock + environment status + dual overlapping blue analog gauges + compact resource bars, and bottom docked activity/task transport bar.
2. **Secondary Reactor Detail Reference (`media_1795851874317_1392371d.jpg` / Image 2):** Refines the central circular reactor rings: crisp outer calibrated compass bezel, clickable 24-segment inner/middle orbital plates, electric-cyan radial turbine equalizer sawtooth ring, inner spinning concentric arcs, and central spherical state readout (`AETHER CORE`).
3. **Supporting Radial Concept (`media_1795770695116_dcafa514.jpg` / Image 1 reference family):** Supplies the toggleable radial shortcut ring (8 configurable shortcuts arranged radially around the central reactor hub) and crisp geometric crosshair/vernier detailing.

## 2. Six-Region Spatial Mapping
| Region | Reference Visual Motif | Functional AETHER Implementation |
|---|---|---|
| **A. Top Navigation** | Top-left emblem shield + center angled horizontal module tabs + top-right oversized `DAY / MONTH / WEEKDAY` block | `TopNavigation.tsx`: `AETHER OS // VER 2.0` live indicator chip, 7 angled primary tabs (`Command Centre`, `AI Providers`, `API Testing Lab`, `GitHub Lab`, `Projects`, `Automation`, `Monitoring`, `Settings`), security/lock controls, notifications trigger, oversized live Date Chip. |
| **B. Left Vertical Sidebar** | Stacked left angled tabs (`Firefox/Gmail` equivalents) + vertical segmented capacity ladder | `SideNavigation.tsx` (`SidebarNav`): Full-height collapsible 5-group sidebar (`CORE`, `AI SYSTEMS`, `ENGINEERING`, `OPERATIONS`, `MANAGEMENT`) linking all real pages, plus responsive drawer on `< 1024px`. |
| **C. Central Reactor Core** | Giant luminous cyan/blue multi-ring HUD turbine + center core hub + toggleable floating shortcuts | `ReactorCore.tsx` (`AetherCore`): Interactive SVG/HTML hybrid multi-ring reactor with hover tooltips, clickable radial segments, keyboard arrow navigation, state-reactive cyan sawtooth equalizer, Image-1 `RadialLauncher` ring toggle, and optional Three.js `Immersive 3D` view. |
| **D. Left Lower Telemetry** | Circular cyan Wi-Fi/signal ring + uplink/downlink micro-bars | Live `LIVE BUS` WebSocket connectivity gauge + `Download`/`Upload` KB/s meters (only real `psutil` data or explicit `UNAVAILABLE`). |
| **E. Right Telemetry Column** | `08:55 AM` digital clock chip + circular weather/environment dial + dual overlapping blue circular analog gauges + RAM/Storage meters | `SystemClock` (local time/date/timezone), Backend/Environment readiness ring, OpenAI / Gemini / GitHub real status cards, and dual overlapping `#168BFF` / `#00D9F5` analog CPU & Memory `RadialGauge` dials (displaying `UNAVAILABLE` if unmeasured). |
| **F. Bottom Control Bar** | Bottom docked search/task input + transport controls (pause/resume/stop/refresh) + system activity strip | `SystemTaskBar.tsx`: Active task count badge, quick command/palette bar, task controls (refresh, cancel/pause where supported), notification drawer toggle, live WebSocket console drawer trigger. |

## 3. Fidelity Guardrails
- No external images used as static backgrounds; 100% vector SVG, CSS grid/chamfer utilities, and optional lazy Three.js WebGL.
- Original AETHER branding (zero third-party `S.H.I.E.L.D.` or trademarked assets).
- Blurry screenshot labels replaced with crisp `Space Grotesk`, `Inter`, and `JetBrains Mono` typography.
- Simulated/demo states explicitly badged; backend-unverified providers never display false green connected badges.
