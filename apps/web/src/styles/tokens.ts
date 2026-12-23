export type QualityTier = "HIGH" | "BALANCED" | "LOW" | "FALLBACK";

export const AETHER_TOKENS = {
  colors: {
    bgPrimary: "#03060A",
    bgSecondary: "#080E16",
    panelBg: "#0A121C",
    elevatedPanel: "#0F1B29",
    panelGlass: "rgba(8, 14, 22, 0.9)",
    cyanPrimary: "#00E5FF",
    cyanSecondary: "#5BC8FF",
    secondaryTeal: "#1A7F9B",
    silverHairline: "rgba(142, 164, 184, 0.3)",
    textPrimary: "#EAF2F8",
    textSecondary: "#9CB2C5",
    textMuted: "#60778C",
    borderSubtle: "#1C3246",
    borderFocus: "#00E5FF",
    success: "#2EE6A6",
    warning: "#F5A623",
    critical: "#F45B69",
    // Compatibility aliases preserved for existing 3D shaders/widgets
    warningAmber: "#F5A623",
    tacticalOrange: "#E59830",
    criticalCrimson: "#F45B69",
    successGreen: "#2EE6A6",
  },
  typography: {
    hudDisplay: '"Space Grotesk", system-ui, sans-serif',
    monoTech: '"JetBrains Mono", ui-monospace, monospace',
    bodySans: '"IBM Plex Sans", "Space Grotesk", system-ui, -apple-system, sans-serif',
  },
  spacing: {
    panelPadding: "14px",
    gridGap: "14px",
    dockHeight: "64px",
  },
  radius: {
    panel: "2px",
    control: "2px",
    pill: "9999px",
  },
  breakpoints: {
    mobileMax: 767,
    tabletMax: 1179,
    desktopMin: 1180,
  },
  transitions: {
    fastMs: 160,
    normalMs: 280,
    spatialMs: 420,
  },
  sceneBudgets: {
    HIGH: { dpr: [1, 1.75] as [number, number], particles: 320, wireframeRings: 4, shadows: true },
    BALANCED: { dpr: [1, 1.25] as [number, number], particles: 160, wireframeRings: 3, shadows: false },
    LOW: { dpr: [0.85, 1] as [number, number], particles: 64, wireframeRings: 2, shadows: false },
    FALLBACK: { dpr: [1, 1] as [number, number], particles: 0, wireframeRings: 0, shadows: false },
  },
} as const;
