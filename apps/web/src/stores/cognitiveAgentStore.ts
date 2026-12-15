import { create } from "zustand";

export type AgentState = "idle" | "listening" | "thinking" | "speaking" | "alert" | "error";

export interface AgentEventLogItem {
  id: string;
  timestamp: number;
  moduleIndex: number | null;
  moduleName: string;
  message: string;
  state: AgentState;
}

export interface AgentStoreState {
  state: AgentState;
  audioLevel: number;
  activeModules: Set<number>;
  moduleLitUntil: Record<number, number>;
  lastError: string | null;
  tokenStream: string;
  statusBanner: string;
  terminalOpen: boolean;
  events: AgentEventLogItem[];
  setState: (state: AgentState) => void;
  setAudioLevel: (level: number) => void;
  setStatusBanner: (banner: string) => void;
  setTerminalOpen: (open: boolean) => void;
  appendToken: (chunk: string) => void;
  resetTokenStream: (initial?: string) => void;
  triggerModuleEvent: (moduleIndex: number, moduleName: string, message?: string) => void;
  pruneExpiredModules: (now?: number) => void;
  triggerError: (message: string) => void;
  clearError: () => void;
}

const MODULE_LIT_DURATION_MS = 1500;

export const useAgentStore = create<AgentStoreState>((set, get) => ({
  state: "idle",
  audioLevel: 0,
  activeModules: new Set<number>(),
  moduleLitUntil: {},
  lastError: null,
  tokenStream: "AETHER Cognitive Core online.",
  statusBanner: "Cognitive State Engine nominal.",
  terminalOpen: false,
  events: [],

  setState: (state) => set({ state }),
  setAudioLevel: (level) => set({ audioLevel: Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0)) }),
  setStatusBanner: (statusBanner) => set({ statusBanner }),
  setTerminalOpen: (terminalOpen) => set({ terminalOpen }),
  appendToken: (chunk) => set((s) => ({ tokenStream: `${s.tokenStream}${chunk}`.slice(-2400) })),
  resetTokenStream: (initial = "") => set({ tokenStream: initial }),

  triggerModuleEvent: (moduleIndex, moduleName, message = "Module invoked") => {
    const idx = ((moduleIndex % 52) + 52) % 52;
    const now = Date.now();
    const expiresAt = now + MODULE_LIT_DURATION_MS;
    set((s) => {
      const nextSet = new Set<number>(s.activeModules);
      nextSet.add(idx);
      const item: AgentEventLogItem = {
        id: `${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: now,
        moduleIndex: idx,
        moduleName,
        message,
        state: s.state,
      };
      return {
        activeModules: nextSet,
        moduleLitUntil: { ...s.moduleLitUntil, [idx]: expiresAt },
        statusBanner: `[M${String(idx + 1).padStart(2, "0")}] ${moduleName}: ${message}`,
        events: [item, ...s.events].slice(0, 40),
      };
    });
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        get().pruneExpiredModules();
      }, MODULE_LIT_DURATION_MS + 30);
    }
  },

  pruneExpiredModules: (now = Date.now()) => {
    set((s) => {
      const nextLit: Record<number, number> = {};
      const nextSet = new Set<number>();
      let changed = false;
      for (const [keyStr, until] of Object.entries(s.moduleLitUntil)) {
        const key = Number(keyStr);
        if (until > now) {
          nextLit[key] = until;
          nextSet.add(key);
        } else {
          changed = true;
        }
      }
      if (!changed && nextSet.size === s.activeModules.size) return s;
      return { activeModules: nextSet, moduleLitUntil: nextLit };
    });
  },

  triggerError: (message) => {
    set({ state: "error", lastError: message, statusBanner: `FAULT: ${message}` });
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        if (get().state === "error") set({ state: "idle", lastError: null });
      }, 1200);
    }
  },

  clearError: () => set({ state: "idle", lastError: null }),
}));
