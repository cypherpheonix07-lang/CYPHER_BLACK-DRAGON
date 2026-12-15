import { create } from "zustand";

export type AetherPaletteId = "cyan" | "blue" | "ember" | "ice" | "light";

export interface PaletteSpec {
  id: AetherPaletteId;
  label: string;
  swatchHex: string;
  isLight: boolean;
  accentRgb: string;
  accentSecRgb: string;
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
  cyan: {
    id: "cyan",
    label: "CYAN",
    swatchHex: "#22d3ee",
    isLight: false,
    accentRgb: "34 211 238",
    accentSecRgb: "56 189 248",
    warnRgb: "245 158 11",
    critRgb: "244 63 94",
    okRgb: "35 217 154",
    borderRgb: "56 189 248",
    bgCanvas: "#02060b",
    bgSurface: "#040a12",
    bgElevated: "#081320",
    textPrimary: "#e6f4fa",
    textSecondary: "#96b3c6",
    textMuted: "#738fa1",
    onAccent: "#02060b",
    gridLine: "rgba(56, 189, 248, 0.055)",
    shadow: "0 10px 30px rgba(0, 0, 0, 0.45)",
  },
  blue: {
    id: "blue",
    label: "BLUE",
    swatchHex: "#3b82f6",
    isLight: false,
    accentRgb: "59 130 246",
    accentSecRgb: "96 165 250",
    warnRgb: "245 158 11",
    critRgb: "244 63 94",
    okRgb: "35 217 154",
    borderRgb: "59 130 246",
    bgCanvas: "#02050e",
    bgSurface: "#050c1b",
    bgElevated: "#0b1730",
    textPrimary: "#e8f0fe",
    textSecondary: "#9bb7e0",
    textMuted: "#7491bd",
    onAccent: "#02050e",
    gridLine: "rgba(59, 130, 246, 0.06)",
    shadow: "0 10px 30px rgba(0, 0, 0, 0.45)",
  },
  ember: {
    id: "ember",
    label: "EMBER",
    swatchHex: "#f97316",
    isLight: false,
    accentRgb: "249 115 22",
    accentSecRgb: "251 191 36",
    warnRgb: "251 191 36",
    critRgb: "239 68 68",
    okRgb: "52 211 153",
    borderRgb: "249 115 22",
    bgCanvas: "#090503",
    bgSurface: "#120b07",
    bgElevated: "#1c120c",
    textPrimary: "#fff2e6",
    textSecondary: "#d4ae96",
    textMuted: "#9e7e6a",
    onAccent: "#090503",
    gridLine: "rgba(249, 115, 22, 0.055)",
    shadow: "0 10px 30px rgba(0, 0, 0, 0.48)",
  },
  ice: {
    id: "ice",
    label: "ICE",
    swatchHex: "#e2e8f0",
    isLight: false,
    accentRgb: "226 232 240",
    accentSecRgb: "148 163 184",
    warnRgb: "245 158 11",
    critRgb: "248 113 113",
    okRgb: "52 211 153",
    borderRgb: "148 163 184",
    bgCanvas: "#030508",
    bgSurface: "#090d12",
    bgElevated: "#111821",
    textPrimary: "#f8fafc",
    textSecondary: "#a7b8cc",
    textMuted: "#7d90a6",
    onAccent: "#030508",
    gridLine: "rgba(148, 163, 184, 0.055)",
    shadow: "0 10px 30px rgba(0, 0, 0, 0.45)",
  },
  light: {
    id: "light",
    label: "LIGHT",
    swatchHex: "#0369a1",
    isLight: true,
    accentRgb: "3 105 161",
    accentSecRgb: "29 78 216",
    warnRgb: "180 83 9",
    critRgb: "185 28 28",
    okRgb: "4 120 87",
    borderRgb: "100 116 139",
    bgCanvas: "#f1f5f9",
    bgSurface: "#ffffff",
    bgElevated: "#e2e8f0",
    textPrimary: "#0f172a",
    textSecondary: "#334155",
    textMuted: "#475569",
    onAccent: "#ffffff",
    gridLine: "rgba(15, 23, 42, 0.05)",
    shadow: "0 6px 18px rgba(15, 23, 42, 0.08)",
  },
};

const STORAGE_KEY = "aether_os_palette";

function readInitialPalette(): AetherPaletteId {
  if (typeof window === "undefined") return "cyan";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as AetherPaletteId | null;
    if (raw && raw in AETHER_PALETTES) return raw;
  } catch {
    // ignore storage restriction
  }
  return "cyan";
}

export function applyPaletteToDocument(id: AetherPaletteId): void {
  if (typeof document === "undefined") return;
  const spec = AETHER_PALETTES[id];
  const root = document.documentElement;
  root.style.setProperty("--os-accent-rgb", spec.accentRgb);
  root.style.setProperty("--os-accent-sec-rgb", spec.accentSecRgb);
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
  setPalette: (id: AetherPaletteId) => void;
  toggleLightMode: () => void;
}

export const useAetherThemeStore = create<AetherThemeState>((set, get) => ({
  palette: readInitialPalette(),
  setPalette: (id) => {
    applyPaletteToDocument(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // ignore
    }
    set({ palette: id });
  },
  toggleLightMode: () => {
    const cur = get().palette;
    const next: AetherPaletteId = cur === "light" ? "cyan" : "light";
    get().setPalette(next);
  },
}));
