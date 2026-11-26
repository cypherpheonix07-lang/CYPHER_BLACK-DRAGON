import { create } from "zustand";
import type { WsConnectionStatus } from "../services/realtime/connectionManager";
import type { QualityTier } from "../styles/tokens";
import type { CoreVisualState, LiveTelemetry, ModuleId, SentinelState } from "../types/aether";
import type {
  ActionLifecyclePhase,
  AssistantExecutionPhase,
  RealtimeEnvelope,
} from "../types/events";

export interface HudNotification {
  id: string;
  title: string;
  detail: string;
  severity: "info" | "warn" | "critical";
  timestamp: number;
  read: boolean;
}

interface HudStoreState {
  activeModule: ModuleId;
  coreState: CoreVisualState;
  telemetry: LiveTelemetry | null;
  sentinel: SentinelState | null;
  qualityTierOverride: QualityTier | "AUTO";
  sidebarCollapsed: boolean;
  immersiveMode: boolean;
  wsStatus: WsConnectionStatus;
  wsLastUpdatedAt: number | null;
  wsError: string | null;
  assistantPhase: AssistantExecutionPhase;
  actionPhase: ActionLifecyclePhase;
  actionDetail: string;
  realtimeEvents: RealtimeEnvelope[];
  notifications: HudNotification[];
  setActiveModule: (m: ModuleId) => void;
  setCoreState: (s: CoreVisualState) => void;
  setTelemetry: (t: LiveTelemetry | null) => void;
  setSentinel: (s: SentinelState | null) => void;
  setQualityTierOverride: (tier: QualityTier | "AUTO") => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setImmersiveMode: (immersive: boolean) => void;
  setWsConnection: (status: WsConnectionStatus, lastUpdatedAt: number | null, error: string | null) => void;
  setAssistantPhase: (phase: AssistantExecutionPhase) => void;
  setActionLifecycle: (phase: ActionLifecyclePhase, detail?: string) => void;
  pushRealtimeEvent: (ev: RealtimeEnvelope) => void;
  pushNotification: (n: Omit<HudNotification, "id" | "read" | "timestamp"> & { timestamp?: number }) => void;
  markNotificationsRead: () => void;
  clearNotifications: () => void;
}

export const useHudStore = create<HudStoreState>((set) => ({
  activeModule: "command-centre",
  coreState: "IDLE",
  telemetry: null,
  sentinel: null,
  qualityTierOverride: "AUTO",
  sidebarCollapsed: false,
  immersiveMode: false,
  wsStatus: "disconnected",
  wsLastUpdatedAt: null,
  wsError: null,
  assistantPhase: "IDLE",
  actionPhase: "IDLE",
  actionDetail: "",
  realtimeEvents: [],
  notifications: [],
  setActiveModule: (activeModule) => set({ activeModule }),
  setCoreState: (coreState) => set({ coreState }),
  setTelemetry: (telemetry) => set({ telemetry }),
  setSentinel: (sentinel) => set({ sentinel }),
  setQualityTierOverride: (qualityTierOverride) => set({ qualityTierOverride }),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setImmersiveMode: (immersiveMode) => set({ immersiveMode }),
  setWsConnection: (wsStatus, wsLastUpdatedAt, wsError) =>
    set({ wsStatus, wsLastUpdatedAt, wsError }),
  setAssistantPhase: (assistantPhase) => set({ assistantPhase }),
  setActionLifecycle: (actionPhase, actionDetail = "") => set({ actionPhase, actionDetail }),
  pushRealtimeEvent: (ev) =>
    set((state) => ({
      realtimeEvents: [ev, ...state.realtimeEvents].slice(0, 60),
    })),
  pushNotification: (n) =>
    set((state) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const entry: HudNotification = {
        id,
        title: n.title,
        detail: n.detail,
        severity: n.severity,
        timestamp: n.timestamp ?? Date.now(),
        read: false,
      };
      return { notifications: [entry, ...state.notifications].slice(0, 40) };
    }),
  markNotificationsRead: () =>
    set((state) => ({
      notifications: state.notifications.map((x) => ({ ...x, read: true })),
    })),
  clearNotifications: () => set({ notifications: [] }),
}));
