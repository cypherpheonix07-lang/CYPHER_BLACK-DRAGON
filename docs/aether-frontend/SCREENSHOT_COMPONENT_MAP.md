# Screen Relationship Diagram & Traceability Matrix

## 1. Functional Flow Diagram (Mermaid)

```mermaid
flowchart LR
  Auth["Auth Portal / 8s Sentinel Lock"] -->|Session Valid| Overview["OVERVIEW Hub (Screenshot 06)"]
  Overview -->|Approve / Open Queue| Approvals["APPROVALS Hub (Screenshot 01)"]
  Overview -->|Inspect Roster / Node| Agents["AGENTS Hub (Screenshot 02)"]
  Overview -->|Schedule Click| Schedules["SCHEDULES Hub (Screenshot 04)"]
  Overview -->|Spend / Limits Click| Usage["USAGE Hub (Screenshot 05)"]
  Overview -->|ASK / Palette| Tasks["TASKS Hub (Screenshot 03)"]
  Tasks -->|Delegate to Specialist| Agents
  Agents -->|Chat with Agent| Assistant["Intelligence Chat Workspace"]
  Assistant -->|Retrieve Context| Memory["Memory & Context Centre"]
  Agents -->|Execute Gated Tool| Approvals
  Tasks -->|Verify Outcome| Verification["Simulation & Verification"]
  Shell["Persistent Header + Ctrl+K Command Palette"] --> Assistant & Memory & Integrations["Tool Mesh / Integrations"] & Security["Security & Sentinel"] & Settings["Settings & Theme"]
```

## 2. Screenshot Component Mapping (`SCREENSHOT_COMPONENT_MAP.md`)

| Shared Primitive / Component | Where Appearing Across Screenshots 01–06 | Reusable AETHER Component Target |
|---|---|---|
| Top Shell Bar + 6 Tabs + `PALETTE` + Clock + Corner L-Brackets | All 6 screenshots | `apps/web/src/components/os/AetherOsShell.tsx` |
| Chamfered Card (`10px` top-right notch, left uppercase title, right status box) | All cards across 01–06 | `apps/web/src/components/os/OsPanel.tsx` |
| Segmented Block Progress Bar (`CONTEXT WINDOW`, `USAGE LIMITS`, `MONTHLY BUDGET`, `FLEET PULSE`) | Screenshots 02, 05, 06 | `apps/web/src/components/os/SegmentedMeter.tsx` |
| Inline Approval Card (`DENY` / `APPROVE` + risk/tool summary) | Screenshots 01, 06 | `apps/web/src/components/os/ApprovalDecisionCard.tsx` (MIT `affectUI` pattern) |
| Central Radial Fleet Dial + SVG Leader Connectors | Screenshot 06 | `apps/web/src/components/os/RadialFleetCore.tsx` |
| Agent Tree / Org Chart (`1 LEAD, Specialists`) | Screenshot 02 | `apps/web/src/components/os/AgentOrgTree.tsx` |
| 24h Swimlane Gantt Timeline (`TODAY ACROSS AGENTS`) | Screenshot 04 | `apps/web/src/components/os/AgentSwimlaneChart.tsx` |
| Stacked Daily Spend Bar Chart & Decision Hour Bars | Screenshots 01, 05 | `apps/web/src/components/os/OsBarChart.tsx` |
| Live ECG Pulse & Spend Area Sparklines | Screenshot 06 | `apps/web/src/components/os/OsSparkline.tsx` |
| Sortable Cost / Audit / Memory Tables | Screenshot 05 + Security/Memory | `apps/web/src/components/os/OsDataTable.tsx` (`@tanstack/react-table`) |

## 3. Traceability Matrix (Evidence -> Backend -> Test)

| Design Decision | Screenshot Evidence | Product Requirement | Backend Source | Test Verification |
|---|---|---|---|---|
| 6 Primary Tabs + `Ctrl+K` Workspace Switcher | Top tab bar in 01–06 | Full 12-area AI Cognitive OS | `/api/v1/ai/*`, `/api/v1/automations`, `/api/v1/memory`, `/api/v1/sentinel/*` | Playwright route + shortcut suite |
| Central Radial Core + Flanking Telemetry on `OVERVIEW` | Screenshot 06 | Cognitive State + Model Arbitration visibility | `GET /api/v1/ai/overview` + `/ws/stream` | Playwright multi-viewport + Vitest |
| 5 Core Specialist Agents + Extended Roster Toggle | Screenshot 02 (`AGENTS`) | Five-agent command architecture | `GET /api/v1/ai/agents` + `GET /api/v1/ai/executions` | Pytest + Vitest + Playwright |
| Approval Queue + Auto-Approve Policy Rules | Screenshots 01, 06 | Reality & Verification Engine / human approval gate | `GET /api/v1/ai/approvals/summary` + `POST /api/v1/ai/approvals/{id}` + `PUT /api/v1/ai/approvals/rules` | Pytest + Playwright approve/deny flow |
| Real DB Spend & Honest `UNAVAILABLE` External Quotas | Screenshot 05 (`USAGE`) | Zero-fiction telemetry & Model Arbitration | `GET /api/v1/ai/usage/summary` + `PUT /api/v1/settings/budget` | Pytest + Vitest zero-mock assertion |
