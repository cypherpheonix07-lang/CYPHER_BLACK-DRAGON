export type QualityTier = "HIGH" | "BALANCED" | "LOW" | "FALLBACK";

export const AETHER_TOKENS = {
  colors: {
    bgPrimary: "#000000",
    bgSecondary: "#03070D",
    panelBg: "#050B14",
    panelGlass: "rgba(5, 11, 20, 0.84)",
    cyanPrimary: "#00E5FF",
    cyanSecondary: "#2563EB",
    silverHairline: "rgba(203, 224, 244, 0.34)",
    textPrimary: "#F0F8FF",
    textSecondary: "#94B3C9",
    warningAmber: "#FFB020",
    tacticalOrange: "#FF5500",
    criticalCrimson: "#FF2A2A",
    successGreen: "#22C55E",
    borderSubtle: "rgba(186, 222, 248, 0.2)",
    borderFocus: "rgba(0, 229, 255, 0.65)",
  },
  typography: {
    hudDisplay: '"Orbitron", "JetBrains Mono", sans-serif',
    monoTech: '"JetBrains Mono", ui-monospace, monospace',
    bodySans: '"Inter", system-ui, -apple-system, sans-serif',
  },
  spacing: {
    panelPadding: "14px",
    gridGap: "16px",
    dockHeight: "64px",
  },
  radius: {
    panel: "2px",
    control: "3px",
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
