import { create } from "zustand";

export type AetherPaletteId = "holo" | "cyan" | "titanium" | "obsidian" | "ember" | "light";

export interface PaletteSpec {
  id: AetherPaletteId;
  label: string;
  swatchHex: string;
  isLight: boolean;
  accentRgb: string;
  accentSecRgb: string;
  aiRgb: string;
  warnRgb: string;
  critRgb: string;
  okRgb: string;
  borderRgb: string;
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  onAccent: string;
  gridLine: string;
  shadow: string;
}

export const AETHER_PALETTES: Record<AetherPaletteId, PaletteSpec> = {
  holo: {
    id: "holo", label: "HOLO", swatchHex: "#3FD8FF", isLight: false,
    accentRgb: "63 216 255", accentSecRgb: "131 148 182", aiRgb: "162 123 255",
    okRgb: "147 226 120", warnRgb: "255 155 42", critRgb: "255 71 102",
    borderRgb: "86 113 156",
    bgCanvas: "#060B14", bgSurface: "#0E1726", bgElevated: "#16243A",
    textPrimary: "#EDF3FF", textSecondary: "#A9B9D6", textMuted: "#8394B6",
    onAccent: "#060B14", gridLine: "rgba(63, 216, 255, 0.045)",
    shadow: "0 14px 38px rgba(0, 0, 0, 0.6)",
  },
  cyan: {
    id: "cyan", label: "CYAN", swatchHex: "#00E5FF", isLight: false,
    accentRgb: "0 229 255", accentSecRgb: "142 164 184", aiRgb: "162 123 255",
    warnRgb: "245 166 35", critRgb: "244 91 105", okRgb: "46 230 166",
    borderRgb: "92 146 172",
    bgCanvas: "#03060A", bgSurface: "#080E16", bgElevated: "#0D1622",
    textPrimary: "#EAF2F8", textSecondary: "#9CB2C5", textMuted: "#60778C",
    onAccent: "#03060A", gridLine: "rgba(0, 229, 255, 0.048)",
    shadow: "0 14px 38px rgba(0, 0, 0, 0.62)",
  },
  titanium: {
    id: "titanium", label: "TITANIUM", swatchHex: "#C5D2DE", isLight: false,
    accentRgb: "197 210 222", accentSecRgb: "130 148 164", aiRgb: "162 123 255",
    warnRgb: "245 166 35", critRgb: "244 91 105", okRgb: "46 230 166",
    borderRgb: "120 134 148",
    bgCanvas: "#06080B", bgSurface: "#0D1116", bgElevated: "#141A21",
    textPrimary: "#F0F4F8", textSecondary: "#A7B5C2", textMuted: "#697785",
    onAccent: "#07090C", gridLine: "rgba(197, 210, 222, 0.045)",
    shadow: "0 14px 38px rgba(0, 0, 0, 0.58)",
  },
  obsidian: {
    id: "obsidian", label: "OBSIDIAN", swatchHex: "#5BC8FF", isLight: false,
    accentRgb: "91 200 255", accentSecRgb: "90 120 145", aiRgb: "162 123 255",
    warnRgb: "245 166 35", critRgb: "244 91 105", okRgb: "46 230 166",
    borderRgb: "74 102 126",
    bgCanvas: "#040507", bgSurface: "#0A0D12", bgElevated: "#11161F",
    textPrimary: "#E6EEF5", textSecondary: "#95A8B8", textMuted: "#5E7182",
    onAccent: "#040507", gridLine: "rgba(91, 200, 255, 0.042)",
    shadow: "0 14px 38px rgba(0, 0, 0, 0.65)",
  },
  ember: {
    id: "ember", label: "EMBER", swatchHex: "#E5A15A", isLight: false,
    accentRgb: "229 161 90", accentSecRgb: "190 120 68", aiRgb: "178 140 232",
    warnRgb: "238 172 84", critRgb: "210 91 69", okRgb: "150 184 130",
    borderRgb: "169 119 78",
    bgCanvas: "#090807", bgSurface: "#13100D", bgElevated: "#211810",
    textPrimary: "#F1E7D8", textSecondary: "#C0AD98", textMuted: "#887A6A",
    onAccent: "#17100A", gridLine: "rgba(190, 135, 88, 0.055)",
    shadow: "0 12px 32px rgba(0, 0, 0, 0.48)",
  },
  light: {
    id: "light", label: "LIGHT", swatchHex: "#007A94", isLight: true,
    accentRgb: "0 122 148", accentSecRgb: "64 90 112", aiRgb: "106 66 204",
    warnRgb: "184 108 16", critRgb: "190 46 62", okRgb: "22 128 92",
    borderRgb: "110 132 150",
    bgCanvas: "#EFF3F6", bgSurface: "#FAFCFD", bgElevated: "#E2E9EE",
    textPrimary: "#0E1721", textSecondary: "#3E5266", textMuted: "#607488",
    onAccent: "#FFFFFF", gridLine: "rgba(14, 52, 74, 0.06)",
    shadow: "0 8px 24px rgba(10, 26, 40, 0.09)",
  },
};

const STORAGE_KEY = "aether_os_palette";

function readInitialPalette(): AetherPaletteId {
  if (typeof window === "undefined") return "holo";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as AetherPaletteId | null;
    if (raw && raw in AETHER_PALETTES) return raw;
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
  return "holo";
}

export function applyPaletteToDocument(id: AetherPaletteId): void {
  if (typeof document === "undefined") return;
  const spec = AETHER_PALETTES[id];
  const root = document.documentElement;
  root.style.setProperty("--os-accent-rgb", spec.accentRgb);
  root.style.setProperty("--os-accent-sec-rgb", spec.accentSecRgb);
  root.style.setProperty("--os-ai-rgb", spec.aiRgb);
  root.style.setProperty("--os-warn-rgb", spec.warnRgb);
  root.style.setProperty("--os-crit-rgb", spec.critRgb);
  root.style.setProperty("--os-ok-rgb", spec.okRgb);
  root.style.setProperty("--os-border-rgb", spec.borderRgb);
  root.style.setProperty("--os-bg-canvas", spec.bgCanvas);
  root.style.setProperty("--os-bg-surface", spec.bgSurface);
  root.style.setProperty("--os-bg-elevated", spec.bgElevated);
  root.style.setProperty("--os-text-primary", spec.textPrimary);
  root.style.setProperty("--os-text-secondary", spec.textSecondary);
  root.style.setProperty("--os-text-muted", spec.textMuted);
  root.style.setProperty("--os-on-accent", spec.onAccent);
  root.style.setProperty("--os-grid-line", spec.gridLine);
  root.style.setProperty("--os-panel-shadow", spec.shadow);
  root.dataset.aetherTheme = id;
}

interface AetherThemeState {
  palette: AetherPaletteId;
  lastDarkPalette: Exclude<AetherPaletteId, "light">;
  setPalette: (id: AetherPaletteId) => void;
  toggleLightMode: () => void;
}

export const useAetherThemeStore = create<AetherThemeState>((set, get) => ({
  palette: readInitialPalette(),
  lastDarkPalette: "holo",
  setPalette: (id) => {
    applyPaletteToDocument(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Storage may be unavailable in restricted browser contexts.
    }
    set((state) => ({
      palette: id,
      lastDarkPalette: id === "light" ? state.lastDarkPalette : id,
    }));
  },
  toggleLightMode: () => {
    const current = get().palette;
    const next: AetherPaletteId = current === "light" ? get().lastDarkPalette : "light";
    get().setPalette(next);
  },
}));
