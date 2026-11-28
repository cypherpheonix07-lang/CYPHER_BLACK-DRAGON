export type QualityTier = "HIGH" | "BALANCED" | "LOW" | "FALLBACK";

export const AETHER_TOKENS = {
  colors: {
    bgPrimary: "#05080D",
    bgSecondary: "#090F16",
    panelBg: "#101820",
    elevatedPanel: "#151F29",
    panelGlass: "rgba(16, 24, 32, 0.88)",
    cyanPrimary: "#00D9F5",
    cyanSecondary: "#168BFF",
    secondaryTeal: "#00B9C7",
    silverHairline: "rgba(139, 164, 179, 0.36)",
    textPrimary: "#EAF7FC",
    textSecondary: "#8BA4B3",
    textMuted: "#506471",
    borderSubtle: "#263944",
    borderFocus: "#00D9F5",
    success: "#23D99A",
    warning: "#F3B34C",
    critical: "#FF515B",
    // Compatibility aliases preserved for existing 3D shaders/widgets
    warningAmber: "#F3B34C",
    tacticalOrange: "#FF5500",
    criticalCrimson: "#FF515B",
    successGreen: "#23D99A",
  },
  typography: {
    hudDisplay: '"Space Grotesk", "Orbitron", sans-serif',
    monoTech: '"JetBrains Mono", ui-monospace, monospace',
    bodySans: '"Inter", system-ui, -apple-system, sans-serif',
  },
  spacing: {
    panelPadding: "14px",
    gridGap: "16px",
    dockHeight: "60px",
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
