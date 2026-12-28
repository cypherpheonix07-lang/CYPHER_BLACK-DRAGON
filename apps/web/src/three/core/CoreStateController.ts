import type { WsConnectionStatus } from "../../services/realtime/connectionManager";
import type { AgentState } from "../../stores/cognitiveAgentStore";
import type { CoreVisualState } from "../../types/aether";
import { CORE_STATE_PROFILES, type AetherCoreState, type CoreStateProfile } from "./coreStates";

export interface ResolveCoreStateInput {
  isBooting?: boolean;
  coreState?: CoreVisualState;
  agentState?: AgentState;
  wsStatus?: WsConnectionStatus;
  voiceMode?: "idle" | "listening" | "processing" | "speaking";
  assistantEngaged?: boolean;
  pendingApprovalsCount?: number;
  interrupted?: boolean;
  recentlyCompleted?: boolean;
  hasError?: boolean;
  isOffline?: boolean;
}

export function resolveAetherCoreState(input: ResolveCoreStateInput): AetherCoreState {
  if (input.isBooting) return "INITIALISING";
  if (input.hasError || input.agentState === "error") return "ERROR";
  if (input.coreState === "LOCKED" || input.coreState === "WARNING" || input.agentState === "alert") {
    return "ERROR";
  }
  if (input.interrupted) return "INTERRUPTED";
  if (input.voiceMode === "listening" || input.coreState === "LISTENING" || input.agentState === "listening") {
    return "LISTENING";
  }
  if (input.voiceMode === "speaking" || input.coreState === "RESPONDING" || input.agentState === "speaking") {
    return "SPEAKING";
  }
  if (input.coreState === "EXECUTING") return "EXECUTING";
  if (input.agentState === "thinking") return "THINKING";
  if (input.voiceMode === "processing" || input.coreState === "PROCESSING") return "PROCESSING";
  if ((input.pendingApprovalsCount ?? 0) > 0) return "APPROVAL_REQUIRED";
  if (input.recentlyCompleted) return "COMPLETED";
  if (input.isOffline || input.coreState === "OFFLINE" || input.wsStatus === "error") return "OFFLINE";
  if (input.assistantEngaged) return "READY";
  return "IDLE";
}

export function getCoreStateProfile(state: AetherCoreState): CoreStateProfile {
  return CORE_STATE_PROFILES[state] ?? CORE_STATE_PROFILES.IDLE;
}
