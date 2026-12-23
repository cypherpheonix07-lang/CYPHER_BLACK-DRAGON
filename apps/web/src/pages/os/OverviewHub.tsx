import { CommandCentre } from "../../components/command-centre/CommandCentre";
import type { WsConnectionStatus } from "../../services/realtime/connectionManager";
import type {
  CoreVisualState,
  LiveTelemetry,
  ModuleId,
  ProviderHealthSnapshot,
  UserProfileInfo,
} from "../../types/aether";

export function OverviewHub({
  user,
  isAuthenticated = true,
  telemetry,
  coreState,
  wsStatus = "disconnected",
  providerHealth = [],
  onNavigate,
  onLockedError,
  onReplayWelcome,
  onRequestAuth,
  reducedMotion = false,
  performanceMode = false,
}: {
  user: UserProfileInfo | null;
  isAuthenticated?: boolean;
  telemetry: LiveTelemetry | null;
  coreState: CoreVisualState;
  wsStatus?: WsConnectionStatus;
  providerHealth?: ProviderHealthSnapshot[];
  onNavigate: (mod: ModuleId) => void;
  onLockedError: (reason: string) => void;
  onReplayWelcome?: () => void;
  onRequestAuth?: () => void;
  reducedMotion?: boolean;
  performanceMode?: boolean;
}) {
  return (
    <CommandCentre
      user={user}
      isAuthenticated={isAuthenticated}
      telemetry={telemetry}
      coreState={coreState}
      wsStatus={wsStatus}
      providerHealth={providerHealth}
      reducedMotion={reducedMotion}
      performanceMode={performanceMode}
      onNavigate={onNavigate}
      onLockedError={onLockedError}
      onReplayWelcome={onReplayWelcome}
      onRequestAuth={onRequestAuth}
    />
  );
}
