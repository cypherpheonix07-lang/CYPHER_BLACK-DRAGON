import { create } from "zustand";

export type AetherPaletteId = "ember" | "titanium" | "obsidian" | "light";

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
  ember: {
    id: "ember", label: "EMBER", swatchHex: "#E5A15A", isLight: false,
    accentRgb: "229 161 90", accentSecRgb: "190 120 68", warnRgb: "238 172 84",
    critRgb: "210 91 69", okRgb: "150 184 130", borderRgb: "169 119 78",
    bgCanvas: "#090807", bgSurface: "#13100D", bgElevated: "#211810",
    textPrimary: "#F1E7D8", textSecondary: "#C0AD98", textMuted: "#887A6A",
    onAccent: "#17100A", gridLine: "rgba(190, 135, 88, 0.055)",
    shadow: "0 12px 32px rgba(0, 0, 0, 0.48)",
  },
  titanium: {
    id: "titanium", label: "TITANIUM", swatchHex: "#C7BDAE", isLight: false,
    accentRgb: "199 189 174", accentSecRgb: "159 145 126", warnRgb: "225 162 82",
    critRgb: "205 86 69", okRgb: "150 184 130", borderRgb: "143 132 118",
    bgCanvas: "#080808", bgSurface: "#121212", bgElevated: "#1C1B19",
    textPrimary: "#F0EDE7", textSecondary: "#B8B1A6", textMuted: "#858078",
    onAccent: "#11100E", gridLine: "rgba(190, 180, 164, 0.05)",
    shadow: "0 12px 32px rgba(0, 0, 0, 0.48)",
  },
  obsidian: {
    id: "obsidian", label: "OBSIDIAN", swatchHex: "#B8784D", isLight: false,
    accentRgb: "184 120 77", accentSecRgb: "139 83 51", warnRgb: "220 151 69",
    critRgb: "205 86 69", okRgb: "150 184 130", borderRgb: "135 88 58",
    bgCanvas: "#060606", bgSurface: "#10100F", bgElevated: "#1A1714",
    textPrimary: "#F0E8DE", textSecondary: "#B5A391", textMuted: "#827568",
    onAccent: "#120D08", gridLine: "rgba(184, 120, 77, 0.045)",
    shadow: "0 12px 32px rgba(0, 0, 0, 0.5)",
  },
  light: {
    id: "light", label: "LIGHT", swatchHex: "#A66A3F", isLight: true,
    accentRgb: "151 91 48", accentSecRgb: "174 119 78", warnRgb: "164 103 36",
    critRgb: "160 54 42", okRgb: "52 112 76", borderRgb: "160 136 111",
    bgCanvas: "#F0EBE3", bgSurface: "#FAF8F4", bgElevated: "#E7DFD4",
    textPrimary: "#25201B", textSecondary: "#51483E", textMuted: "#776B5D",
    onAccent: "#FFFFFF", gridLine: "rgba(96, 73, 51, 0.07)",
    shadow: "0 8px 22px rgba(36, 27, 18, 0.1)",
  },
};

const STORAGE_KEY = "aether_os_palette";

function readInitialPalette(): AetherPaletteId {
  if (typeof window === "undefined") return "ember";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as AetherPaletteId | null;
    if (raw && raw in AETHER_PALETTES) return raw;
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
  return "ember";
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
      // Storage may be unavailable in restricted browser contexts.
    }
    set({ palette: id });
  },
  toggleLightMode: () => {
    const next: AetherPaletteId = get().palette === "light" ? "ember" : "light";
    get().setPalette(next);
  },
}));
