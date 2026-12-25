import { AuthPortal } from "../components/auth/AuthPortal";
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
  ProviderHealthSnapshot,
  SentinelState,
  SystemCapabilities,
  UserProfileInfo,
} from "../types/aether";

export interface CognitiveOsWorkspaceProps {
  user: UserProfileInfo;
  isAuthenticated: boolean;
  activeModule: ModuleId;
  telemetry: LiveTelemetry | null;
  sentinel: SentinelState | null;
  capabilities: SystemCapabilities | null;
  providerHealth?: ProviderHealthSnapshot[];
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
  onReplayWelcome?: () => void;
  onRequestAuth?: () => void;
  onUnlocked: () => void;
}

export default function CognitiveOsWorkspace({
  user,
  isAuthenticated,
  activeModule,
  telemetry,
  sentinel,
  capabilities,
  providerHealth = [],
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
  onReplayWelcome,
  onRequestAuth,
  onUnlocked,
}: CognitiveOsWorkspaceProps) {
  const effectiveModule: ModuleId = activeModule === "hud" ? "command-centre" : activeModule;

  return (
    <>
      {isLocked && isAuthenticated && (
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
        onReplayWelcome={onReplayWelcome}
      />

      <AetherOsShell
        user={user}
        isAuthenticated={isAuthenticated}
        activeModule={effectiveModule}
        wsStatus={wsStatus}
        pendingApprovalsCount={pendingApprovalsCount}
        specialistsCount={specialistsCount}
        activeSessionsCount={activeSessionsCount}
        sentinel={sentinel}
        providerHealth={providerHealth}
        onNavigate={navigateTo}
        onOpenPalette={() => setCommandPaletteOpen(true)}
        onReplayWelcome={onReplayWelcome}
        onRequestAuth={onRequestAuth}
        onLockNow={handleManualLock}
        onLogout={handleLogout}
      >
        {/* Command Centre & Primary Hubs */}
        {effectiveModule === "command-centre" && (
          <OverviewHub
            user={user}
            isAuthenticated={isAuthenticated}
            telemetry={telemetry}
            coreState={coreState}
            wsStatus={wsStatus}
            providerHealth={providerHealth}
            reducedMotion={reducedMotion}
            performanceMode={performanceMode}
            onNavigate={navigateTo}
            onLockedError={handleLockedError}
            onReplayWelcome={onReplayWelcome}
            onRequestAuth={onRequestAuth}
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

        {/* Secondary AETHER Cognitive Workspaces */}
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
