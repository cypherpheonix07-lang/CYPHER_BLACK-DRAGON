import { create } from "zustand";
import type { WsConnectionStatus } from "../services/realtime/connectionManager";
import type { QualityTier } from "../styles/tokens";
import type {
  CoreVisualState,
  LiveTelemetry,
  ModuleId,
  ProviderHealthSnapshot,
  SentinelState,
} from "../types/aether";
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

export interface ConsoleLogEntry {
  id: string;
  timestamp: number;
  source: string;
  severity: "info" | "warn" | "error";
  event: string;
  message: string;
}

interface HudStoreState {
  activeModule: ModuleId;
  coreState: CoreVisualState;
  telemetry: LiveTelemetry | null;
  sentinel: SentinelState | null;
  providerHealth: ProviderHealthSnapshot[];
  qualityTierOverride: QualityTier | "AUTO";
  sidebarCollapsed: boolean;
  immersiveMode: boolean;
  commandPaletteOpen: boolean;
  consoleOpen: boolean;
  consolePaused: boolean;
  wsStatus: WsConnectionStatus;
  wsLastUpdatedAt: number | null;
  wsError: string | null;
  assistantPhase: AssistantExecutionPhase;
  actionPhase: ActionLifecyclePhase;
  actionDetail: string;
  clock24h: boolean;
  accentColor: string;
  realtimeEvents: RealtimeEnvelope[];
  consoleEntries: ConsoleLogEntry[];
  notifications: HudNotification[];
  setActiveModule: (m: ModuleId) => void;
  setCoreState: (s: CoreVisualState) => void;
  setTelemetry: (t: LiveTelemetry | null) => void;
  setSentinel: (s: SentinelState | null) => void;
  setProviderHealth: (items: ProviderHealthSnapshot[]) => void;
  setQualityTierOverride: (tier: QualityTier | "AUTO") => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setImmersiveMode: (immersive: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setConsoleOpen: (open: boolean) => void;
  setConsolePaused: (paused: boolean) => void;
  setClock24h: (use24h: boolean) => void;
  setAccentColor: (hex: string) => void;
  setWsConnection: (status: WsConnectionStatus, lastUpdatedAt: number | null, error: string | null) => void;
  setAssistantPhase: (phase: AssistantExecutionPhase) => void;
  setActionLifecycle: (phase: ActionLifecyclePhase, detail?: string) => void;
  pushRealtimeEvent: (ev: RealtimeEnvelope) => void;
  clearConsoleEntries: () => void;
  pushNotification: (n: Omit<HudNotification, "id" | "read" | "timestamp"> & { timestamp?: number }) => void;
  markNotificationsRead: () => void;
  clearNotifications: () => void;
}

export const useHudStore = create<HudStoreState>((set) => ({
  activeModule: "command-centre",
  coreState: "IDLE",
  telemetry: null,
  sentinel: null,
  providerHealth: [],
  qualityTierOverride: "AUTO",
  sidebarCollapsed: false,
  immersiveMode: false,
  commandPaletteOpen: false,
  consoleOpen: false,
  consolePaused: false,
  wsStatus: "disconnected",
  wsLastUpdatedAt: null,
  wsError: null,
  assistantPhase: "IDLE",
  actionPhase: "IDLE",
  actionDetail: "",
  clock24h: false,
  accentColor: "#00D9F5",
  realtimeEvents: [],
  consoleEntries: [],
  notifications: [],
  setActiveModule: (activeModule) => set({ activeModule }),
  setCoreState: (coreState) => set({ coreState }),
  setTelemetry: (telemetry) => set({ telemetry }),
  setSentinel: (sentinel) => set({ sentinel }),
  setProviderHealth: (providerHealth) => set({ providerHealth }),
  setQualityTierOverride: (qualityTierOverride) => set({ qualityTierOverride }),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setImmersiveMode: (immersiveMode) => set({ immersiveMode }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setConsoleOpen: (consoleOpen) => set({ consoleOpen }),
  setConsolePaused: (consolePaused) => set({ consolePaused }),
  setClock24h: (clock24h) => set({ clock24h }),
  setAccentColor: (accentColor) => set({ accentColor }),
  setWsConnection: (wsStatus, wsLastUpdatedAt, wsError) =>
    set({ wsStatus, wsLastUpdatedAt, wsError }),
  setAssistantPhase: (assistantPhase) => set({ assistantPhase }),
  setActionLifecycle: (actionPhase, actionDetail = "") => set({ actionPhase, actionDetail }),
  pushRealtimeEvent: (ev) =>
    set((state) => {
      const nextEvents = [ev, ...state.realtimeEvents].slice(0, 60);
      if (state.consolePaused) {
        return { realtimeEvents: nextEvents };
      }
      const severity: "info" | "warn" | "error" =
        ev.event.includes("failed") || ev.event.includes("lock.activated") || ev.event.includes("alert")
          ? "error"
          : ev.event.includes("grace") || ev.event.includes("unknown")
            ? "warn"
            : "info";
      const summary =
        ev.event === "system.telemetry.updated"
          ? `Host CPU ${(ev.payload.telemetry as { cpu?: { percent?: number } })?.cpu?.percent ?? 0}% · RAM ${(ev.payload.telemetry as { memory?: { percent?: number } })?.memory?.percent ?? 0}%`
          : JSON.stringify(ev.payload).slice(0, 140);
      const entry: ConsoleLogEntry = {
        id: ev.event_id,
        timestamp: ev.timestamp,
        source: ev.source,
        severity,
        event: ev.event,
        message: summary,
      };
      return {
        realtimeEvents: nextEvents,
        consoleEntries: [entry, ...state.consoleEntries].slice(0, 150),
      };
    }),
  clearConsoleEntries: () => set({ consoleEntries: [] }),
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
