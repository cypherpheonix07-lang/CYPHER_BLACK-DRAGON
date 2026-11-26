import { create } from "zustand";
import type { CoreVisualState, LiveTelemetry, ModuleId, SentinelState } from "../types/aether";

interface HudStoreState {
  activeModule: ModuleId;
  coreState: CoreVisualState;
  telemetry: LiveTelemetry | null;
  sentinel: SentinelState | null;
  setActiveModule: (m: ModuleId) => void;
  setCoreState: (s: CoreVisualState) => void;
  setTelemetry: (t: LiveTelemetry | null) => void;
  setSentinel: (s: SentinelState | null) => void;
}

export const useHudStore = create<HudStoreState>((set) => ({
  activeModule: "command-centre",
  coreState: "IDLE",
  telemetry: null,
  sentinel: null,
  setActiveModule: (activeModule) => set({ activeModule }),
  setCoreState: (coreState) => set({ coreState }),
  setTelemetry: (telemetry) => set({ telemetry }),
  setSentinel: (sentinel) => set({ sentinel }),
}));
