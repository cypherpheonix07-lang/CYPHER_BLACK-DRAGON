# GitHub Frontend Engineering Reference Repositories (Verified)

All metadata verified directly via GitHub REST API (`https://api.github.com/repos/...`) on `2026-11-28`.

| Repository | Language | Stars | Forks | Pushed At | License (Verified) | Evaluation & Decision |
|---|---|---|---|---|---|---|
| [`mrdoob/three.js`](https://github.com/mrdoob/three.js) | JavaScript | 119,604 | 37,059 | `2026-11-28` | MIT | Core WebGL/GLSL engine already installed (`^0.173.0`). **Adopted** in lazy `three-engine` chunk for opt-in 3D scenes only. |
| [`pmndrs/react-three-fiber`](https://github.com/pmndrs/react-three-fiber) | TypeScript | 33,989 | 2,148 | `2026-10-21` | MIT | React 19 reconciler already installed (`^9.8.2`). **Adopted** for opt-in Immersive 3D Mode. |
| [`pmndrs/drei`](https://github.com/pmndrs/drei) | JavaScript | 10,217 | 883 | `2026-11-17` | MIT | Selective helper library installed (`^10.7.9`). **Adopted** (`OrbitControls`) without bloat. |
| [`pmndrs/uikit`](https://github.com/pmndrs/uikit) | TypeScript | 3,271 | 183 | `2026-11-27` | MIT (`NOASSERTION` in GH API summary; repository MIT) | Evaluated for WebGL UI; HTML/CSS + SVG HUD provides sharper accessibility, crisp text, and screen-reader fidelity. **Not Installed**. |
| [`greensock/GSAP`](https://github.com/greensock/GSAP) | JavaScript | 31,407 | 2,483 | `2026-11-04` | Custom GreenSock / No-charge Standard License (`Unknown` in GH API) | Powerful timeline engine, but project already standardizes on MIT-licensed `framer-motion` (`^12.4.7`). Avoid dual animation libraries & commercial license ambiguity. **Excluded**. |
| [`motiondivision/motion`](https://github.com/motiondivision/motion) | TypeScript | 35,700 | 1,619 | `2026-11-26` | MIT | Already installed as `framer-motion` `^12.4.7`. **Adopted** cleanly across scene transitions, drawers, and HUD pulses with `reducedMotion` gating. |
| [`apache/echarts`](https://github.com/apache/echarts) | TypeScript | 67,820 | 19,866 | `2026-11-25` | Apache-2.0 | Evaluated for telemetry/comparison visualizations; custom vector SVG gauges + calibrated bars fit zero-bloat bundle budget better while preserving ECharts option patterns cleanly. **Pattern Reference**. |
| [`xtermjs/xterm.js`](https://github.com/xtermjs/xterm.js) | TypeScript | 21,391 | 2,074 | `2026-11-27` | MIT | Inspected for terminal emulation architecture; AETHER `LiveConsole` intentionally restricts console to structured, read-only, secret-sanitized backend events rather than raw PTY shell execution. **Pattern Reference (No raw shell exposure)**. |
| [`lucide-icons/lucide`](https://github.com/lucide-icons/lucide) | TypeScript | 26,061 | 1,731 | `2026-11-28` | ISC (`NOASSERTION` summary; ISC + MIT contributions) | Already installed (`lucide-react` `^0.475.0`). **Adopted** across every navigation item, status indicator, and control. |
| [`shadcn-ui/ui`](https://github.com/shadcn-ui/ui) | TypeScript | 129,319 | 11,414 | `2026-11-27` | MIT | Evaluated for keyboard-accessible primitives (`CommandPalette`, tabs, dialogs); adapted accessible patterns directly in Tailwind v4 HUD primitives without extra package overhead. **Pattern Reference**. |
