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

export type AiRgbMode = "IDLE" | "LISTENING" | "THINKING" | "ALERT" | "CYCLE" | "CUSTOM";

export interface RgbTriplet {
  r: number;
  g: number;
  b: number;
}

export const AI_RGB_PRESETS: Record<Exclude<AiRgbMode, "CYCLE" | "CUSTOM">, RgbTriplet> = {
  IDLE: { r: 63, g: 216, b: 255 },
  LISTENING: { r: 63, g: 216, b: 255 },
  THINKING: { r: 162, g: 123, b: 255 },
  ALERT: { r: 255, g: 71, b: 102 },
};

function rgbToHex({ r, g, b }: RgbTriplet): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function coreToRgbMode(coreState: CoreVisualState): Exclude<AiRgbMode, "CYCLE" | "CUSTOM"> {
  if (coreState === "LISTENING") return "LISTENING";
  if (coreState === "PROCESSING" || coreState === "EXECUTING") return "THINKING";
  if (coreState === "WARNING" || coreState === "LOCKED") return "ALERT";
  return "IDLE";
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
  bg3dEnabled: boolean;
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
  aiRgbMode: AiRgbMode;
  rgbTarget: RgbTriplet;
  rgbSpeed: number;
  glowIntensity: number;
  pointerParallax: { x: number; y: number };
  fpsReadout: number;
  gestureEnabled: boolean;
  gestureReadout: string;
  detectedFingers: number | null;
  preferredChatAgent: string;
  hudStatusLine: string;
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
  setBg3dEnabled: (enabled: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setConsoleOpen: (open: boolean) => void;
  setConsolePaused: (paused: boolean) => void;
  setClock24h: (use24h: boolean) => void;
  setAccentColor: (hex: string) => void;
  setAiRgbMode: (mode: AiRgbMode, customRgb?: RgbTriplet) => void;
  toggleRgbCycle: () => void;
  setGlowIntensity: (val: number) => void;
  setPointerParallax: (x: number, y: number) => void;
  setFpsReadout: (fps: number) => void;
  setGestureState: (enabled: boolean, readout?: string, fingers?: number | null) => void;
  setHudStatusLine: (msg: string) => void;
  setPreferredChatAgent: (slug: string) => void;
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
  bg3dEnabled: true,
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
  accentColor: "#3FD8FF",
  aiRgbMode: "IDLE",
  rgbTarget: AI_RGB_PRESETS.IDLE,
  rgbSpeed: 0.65,
  glowIntensity: 1.0,
  pointerParallax: { x: 0, y: 0 },
  fpsReadout: 60,
  gestureEnabled: false,
  gestureReadout: "Standby",
  detectedFingers: null,
  hudStatusLine: "Currently power level is at 100 percent and holding steady.",
  preferredChatAgent: "",
  realtimeEvents: [],
  consoleEntries: [],
  notifications: [],
  setActiveModule: (activeModule) => set({ activeModule }),
  setCoreState: (coreState) =>
    set((state) => {
      if (state.aiRgbMode === "CYCLE") {
        return { coreState };
      }
      const nextMode = coreToRgbMode(coreState);
      const nextRgb = AI_RGB_PRESETS[nextMode];
      return {
        coreState,
        aiRgbMode: nextMode,
        rgbTarget: nextRgb,
        accentColor: rgbToHex(nextRgb),
        rgbSpeed: nextMode === "IDLE" ? 0.65 : nextMode === "LISTENING" ? 1.4 : nextMode === "THINKING" ? 2.4 : 3.0,
      };
    }),
  setTelemetry: (telemetry) => set({ telemetry }),
  setSentinel: (sentinel) => set({ sentinel }),
  setProviderHealth: (providerHealth) => set({ providerHealth }),
  setQualityTierOverride: (qualityTierOverride) => set({ qualityTierOverride }),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setImmersiveMode: (immersiveMode) => set({ immersiveMode }),
  setBg3dEnabled: (bg3dEnabled) => set({ bg3dEnabled }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setConsoleOpen: (consoleOpen) => set({ consoleOpen }),
  setConsolePaused: (consolePaused) => set({ consolePaused }),
  setClock24h: (clock24h) => set({ clock24h }),
  setAccentColor: (accentColor) => set({ accentColor }),
  setAiRgbMode: (mode, customRgb) =>
    set(() => {
      if (mode === "CYCLE") {
        return { aiRgbMode: "CYCLE", rgbSpeed: 1.8 };
      }
      if (mode === "CUSTOM" && customRgb) {
        return {
          aiRgbMode: "CUSTOM",
          rgbTarget: customRgb,
          accentColor: rgbToHex(customRgb),
          rgbSpeed: 1.1,
        };
      }
      const preset = AI_RGB_PRESETS[mode === "CUSTOM" ? "IDLE" : mode];
      const coreMap: Record<Exclude<AiRgbMode, "CYCLE" | "CUSTOM">, CoreVisualState> = {
        IDLE: "IDLE",
        LISTENING: "LISTENING",
        THINKING: "PROCESSING",
        ALERT: "WARNING",
      };
      return {
        aiRgbMode: mode,
        coreState: mode === "CUSTOM" ? "IDLE" : coreMap[mode],
        rgbTarget: preset,
        accentColor: rgbToHex(preset),
        rgbSpeed: mode === "IDLE" ? 0.65 : mode === "LISTENING" ? 1.4 : mode === "THINKING" ? 2.4 : 3.0,
      };
    }),
  toggleRgbCycle: () =>
    set((state) => {
      const nextCycle = state.aiRgbMode !== "CYCLE";
      return {
        aiRgbMode: nextCycle ? "CYCLE" : "IDLE",
        rgbTarget: nextCycle ? state.rgbTarget : AI_RGB_PRESETS.IDLE,
        accentColor: nextCycle ? state.accentColor : "#3FD8FF",
        rgbSpeed: nextCycle ? 1.8 : 0.65,
      };
    }),
  setGlowIntensity: (val) => set({ glowIntensity: Math.max(0.6, Math.min(2.0, val)) }),
  setPointerParallax: (x, y) => set({ pointerParallax: { x, y } }),
  setFpsReadout: (fpsReadout) => set({ fpsReadout }),
  setGestureState: (gestureEnabled, gestureReadout, detectedFingers) =>
    set((state) => ({
      gestureEnabled,
      gestureReadout: gestureReadout ?? state.gestureReadout,
      detectedFingers: detectedFingers === undefined ? state.detectedFingers : detectedFingers,
    })),
  setHudStatusLine: (hudStatusLine) => set({ hudStatusLine }),
  setPreferredChatAgent: (preferredChatAgent) => set({ preferredChatAgent }),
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
