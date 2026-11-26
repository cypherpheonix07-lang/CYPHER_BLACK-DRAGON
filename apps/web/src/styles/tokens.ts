export type QualityTier = "HIGH" | "BALANCED" | "LOW" | "FALLBACK";

export const AETHER_TOKENS = {
  colors: {
    bgPrimary: "#04070D",
    bgSecondary: "#080F18",
    panelBg: "#0B1420",
    panelGlass: "rgba(11, 20, 32, 0.72)",
    cyanPrimary: "#00E5FF",
    cyanSecondary: "#00AFCB",
    textPrimary: "#EAF7FF",
    textSecondary: "#8DA6B8",
    warningAmber: "#FFB020",
    tacticalOrange: "#FF5500",
    criticalCrimson: "#FF2A2A",
    successGreen: "#22C55E",
    borderSubtle: "rgba(0, 229, 255, 0.18)",
    borderFocus: "rgba(0, 229, 255, 0.55)",
  },
  typography: {
    hudDisplay: '"Orbitron", "JetBrains Mono", sans-serif',
    monoTech: '"JetBrains Mono", ui-monospace, monospace',
    bodySans: '"Inter", system-ui, -apple-system, sans-serif',
  },
  spacing: {
    panelPadding: "14px",
    gridGap: "16px",
    dockHeight: "68px",
  },
  radius: {
    panel: "4px",
    control: "4px",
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
