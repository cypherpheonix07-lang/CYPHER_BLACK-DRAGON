# Screen Flow & User Journeys Diagram

```mermaid
stateDiagram-v2
  [*] --> AuthGate: Unauthenticated / Session Expired
  AuthGate --> SentinelLock: 8s Absence / Manual Lock
  SentinelLock --> OverviewHub: Face / Passkey / Password Verify
  AuthGate --> OverviewHub: Login / Register

  OverviewHub --> AgentsHub: Inspect Specialist / Click Roster
  OverviewHub --> ApprovalsHub: Open Approval Queue / Approve / Deny
  OverviewHub --> TasksHub: Command / Task Board
  OverviewHub --> SchedulesHub: Today Schedule Click
  OverviewHub --> UsageHub: Spend / Quota Click

  state CommandPalette {
    [*] --> QuickJump
    QuickJump --> AssistantWorkspace: Intelligence Chat & Streaming
    QuickJump --> MemoryCentre: Vector RAG & Context Inspector
    QuickJump --> IntegrationsMesh: Gmail / Calendar / GitHub / Devices
    QuickJump --> VerificationCentre: Simulation / API Lab / Repo Lab
    QuickJump --> SecurityCentre: Sentinel / Sessions / Audit Logs
    QuickJump --> SettingsWorkspace: Theme / Models / Agents / Voice
  }

  OverviewHub --> CommandPalette: Ctrl+K or Search Bar
  TasksHub --> AssistantWorkspace: Open Conversation Thread
  AgentsHub --> AssistantWorkspace: Direct Specialist Chat
```
