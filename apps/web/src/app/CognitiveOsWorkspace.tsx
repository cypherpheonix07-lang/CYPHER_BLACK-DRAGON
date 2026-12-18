import { AuthPortal } from "../components/AuthPortal";
import { AetherOsShell } from "../components/os/AetherOsShell";
import { CommandPaletteOs } from "../components/os/CommandPaletteOs";
import { OverviewHub } from "../pages/os/OverviewHub";
import { AgentsHub } from "../pages/os/AgentsHub";
import { ApprovalsHub } from "../pages/os/ApprovalsHub";
import { TasksHub } from "../pages/os/TasksHub";
import { SchedulesHub } from "../pages/os/SchedulesHub";
import { UsageHub } from "../pages/os/UsageHub";
import {
  CalendarCommandView,
  DeviceEcosystemView,
  DigitalIntegrationsView,
  GmailCommandView,
  SmartHomeView,
} from "../modules/EcosystemModules";
import {
  AiAssistantView,
  AiModelControlView,
  PersonalMemoryView,
} from "../modules/IntelligenceModules";
import { KnowledgeLibraryView, ResearchWorkspaceView } from "../modules/KnowledgeAndResearchViews";
import { GestureIntelligenceView, VoiceIntelligenceView } from "../modules/MultimodalModules";
import {
  ActivityTimelineView,
  BrowserControlView,
  FileIntelligenceView,
  SettingsAdminView,
} from "../modules/OperationsModules";
import { FaceRecognitionView, SecuritySentinelView } from "../modules/SentinelModules";
import { AiProvidersPage } from "../pages/AiProvidersPage";
import { ApiTestingLabPage } from "../pages/ApiTestingLabPage";
import { GitHubExplorerPage } from "../pages/GitHubExplorerPage";
import { ProjectsPage } from "../pages/ProjectsPage";
import { RepositoryEngineeringLabPage } from "../pages/RepositoryEngineeringLabPage";
import { LiveConsolePage, SystemMonitorPage } from "../pages/SystemAndConsolePages";
import type { WsConnectionStatus } from "../services/realtime/connectionManager";
import type {
  CoreVisualState,
  LiveTelemetry,
  ModuleId,
  SentinelState,
  SystemCapabilities,
  UserProfileInfo,
} from "../types/aether";

export interface CognitiveOsWorkspaceProps {
  user: UserProfileInfo;
  activeModule: ModuleId;
  telemetry: LiveTelemetry | null;
  sentinel: SentinelState | null;
  capabilities: SystemCapabilities | null;
  coreState: CoreVisualState;
  wsStatus: WsConnectionStatus;
  commandPaletteOpen: boolean;
  isLocked: boolean;
  lockReason?: string;
  perspective3D: boolean;
  reducedMotion: boolean;
  performanceMode: boolean;
  pendingApprovalsCount?: number;
  specialistsCount?: number;
  activeSessionsCount?: number;
  navigateTo: (mod: ModuleId) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setCoreState: (s: CoreVisualState) => void;
  handleManualLock: () => void;
  handleLogout: () => void;
  handleLockedError: (reason: string) => void;
  handleUpdateUiSettings: (patch: {
    perspective_3d?: boolean;
    reduced_motion?: boolean;
    performance_mode?: boolean;
    display_name?: string;
    callsign?: string;
  }) => Promise<void>;
  onUnlocked: () => void;
}

export default function CognitiveOsWorkspace({
  user,
  activeModule,
  telemetry,
  sentinel,
  capabilities,
  coreState,
  wsStatus,
  commandPaletteOpen,
  isLocked,
  lockReason,
  perspective3D,
  reducedMotion,
  performanceMode,
  pendingApprovalsCount = 0,
  specialistsCount = 5,
  activeSessionsCount = 1,
  navigateTo,
  setCommandPaletteOpen,
  setCoreState,
  handleManualLock,
  handleLogout,
  handleLockedError,
  handleUpdateUiSettings,
  onUnlocked,
}: CognitiveOsWorkspaceProps) {
  const effectiveModule: ModuleId = activeModule === "hud" ? "command-centre" : activeModule;

  return (
    <>
      {isLocked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
          <div className="w-full max-w-5xl">
            <AuthPortal
              mode="locked"
              lockReason={lockReason}
              graceCountdown={sentinel?.remaining_grace_seconds}
              userEmail={user.email}
              onAuthenticated={onUnlocked}
            />
          </div>
        </div>
      )}

      <CommandPaletteOs
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={navigateTo}
        onLockNow={handleManualLock}
      />

      <AetherOsShell
        user={user}
        activeModule={effectiveModule}
        wsStatus={wsStatus}
        pendingApprovalsCount={pendingApprovalsCount}
        specialistsCount={specialistsCount}
        activeSessionsCount={activeSessionsCount}
        sentinel={sentinel}
        onNavigate={navigateTo}
        onOpenPalette={() => setCommandPaletteOpen(true)}
        onLockNow={handleManualLock}
        onLogout={handleLogout}
      >
        {/* 6 Primary Cognitive OS Hubs (Screenshots 01-06) */}
        {effectiveModule === "command-centre" && (
          <OverviewHub
            user={user}
            telemetry={telemetry}
            coreState={coreState}
            reducedMotion={reducedMotion}
            performanceMode={performanceMode}
            onNavigate={navigateTo}
            onLockedError={handleLockedError}
          />
        )}
        {effectiveModule === "agents" && (
          <AgentsHub onNavigate={navigateTo} onLockedError={handleLockedError} />
        )}
        {effectiveModule === "approvals" && <ApprovalsHub onLockedError={handleLockedError} />}
        {effectiveModule === "tasks" && <TasksHub onLockedError={handleLockedError} />}
        {effectiveModule === "schedules" || effectiveModule === "automation" ? (
          <SchedulesHub onLockedError={handleLockedError} />
        ) : null}
        {effectiveModule === "usage" && (
          <UsageHub onNavigate={navigateTo} onLockedError={handleLockedError} />
        )}

        {/* Secondary AETHER Cognitive Workspaces via Command Palette */}
        {effectiveModule === "ai-assistant" && (
          <AiAssistantView onLockedError={handleLockedError} setCoreState={setCoreState} />
        )}
        {effectiveModule === "ai-models" && (
          <div className="space-y-4">
            <AiProvidersPage onLockedError={handleLockedError} onNavigate={navigateTo} />
            <AiModelControlView onLockedError={handleLockedError} />
          </div>
        )}
        {effectiveModule === "api-testing-lab" && (
          <ApiTestingLabPage onLockedError={handleLockedError} />
        )}
        {effectiveModule === "github-explorer" && (
          <GitHubExplorerPage onLockedError={handleLockedError} />
        )}
        {effectiveModule === "repo-engineering-lab" && (
          <RepositoryEngineeringLabPage onLockedError={handleLockedError} />
        )}
        {effectiveModule === "projects" && <ProjectsPage onLockedError={handleLockedError} />}
        {effectiveModule === "voice" && (
          <VoiceIntelligenceView
            onLockedError={handleLockedError}
            setCoreState={setCoreState}
            onNavigate={navigateTo}
            onLockTriggered={handleLockedError}
          />
        )}
        {effectiveModule === "gestures" && (
          <GestureIntelligenceView onLockedError={handleLockedError} onNavigate={navigateTo} />
        )}
        {effectiveModule === "face-recognition" && (
          <FaceRecognitionView onLockedError={handleLockedError} />
        )}
        {effectiveModule === "security" && (
          <SecuritySentinelView
            onLockedError={handleLockedError}
            onLockTriggered={handleLockedError}
            sentinel={sentinel}
          />
        )}
        {effectiveModule === "devices" && <DeviceEcosystemView onLockedError={handleLockedError} />}
        {effectiveModule === "smart-home" && <SmartHomeView onLockedError={handleLockedError} />}
        {effectiveModule === "gmail" && <GmailCommandView onLockedError={handleLockedError} />}
        {effectiveModule === "calendar" && <CalendarCommandView onLockedError={handleLockedError} />}
        {effectiveModule === "integrations" && (
          <DigitalIntegrationsView onLockedError={handleLockedError} />
        )}
        {effectiveModule === "memory" && <PersonalMemoryView onLockedError={handleLockedError} />}
        {effectiveModule === "knowledge" && <KnowledgeLibraryView onLockedError={handleLockedError} />}
        {effectiveModule === "research" && <ResearchWorkspaceView onLockedError={handleLockedError} />}
        {effectiveModule === "files" && <FileIntelligenceView onLockedError={handleLockedError} />}
        {effectiveModule === "browser" && <BrowserControlView onLockedError={handleLockedError} />}
        {effectiveModule === "activity" && <ActivityTimelineView onLockedError={handleLockedError} />}
        {effectiveModule === "live-console" && <LiveConsolePage />}
        {effectiveModule === "analytics" && (
          <SystemMonitorPage
            onLockedError={handleLockedError}
            telemetry={telemetry}
            capabilities={capabilities}
          />
        )}
        {effectiveModule === "settings" && (
          <SettingsAdminView
            user={user}
            perspective3D={perspective3D}
            reducedMotion={reducedMotion}
            performanceMode={performanceMode}
            onUpdateUiSettings={handleUpdateUiSettings}
            onLockedError={handleLockedError}
          />
        )}
      </AetherOsShell>
    </>
  );
}
