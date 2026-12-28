export type QualityTier = "HIGH" | "BALANCED" | "LOW" | "FALLBACK";

export const AETHER_TOKENS = {
  colors: {
    bgPrimary: "#060B14",
    bgSecondary: "#0E1726",
    panelBg: "#0E1726",
    elevatedPanel: "#16243A",
    panelGlass: "rgba(14, 23, 38, 0.80)",
    cyanPrimary: "#3FD8FF",
    cyanSecondary: "#8394B6",
    aiViolet: "#A27BFF",
    secondaryTeal: "#56719C",
    silverHairline: "rgba(86, 113, 156, 0.24)",
    textPrimary: "#EDF3FF",
    textSecondary: "#A9B9D6",
    textMuted: "#8394B6",
    borderSubtle: "rgba(86, 113, 156, 0.24)",
    borderFocus: "#3FD8FF",
    success: "#93E278",
    warning: "#FF9B2A",
    critical: "#FF4766",
    // Compatibility aliases preserved for existing 3D shaders/widgets
    warningAmber: "#FF9B2A",
    tacticalOrange: "#FF9B2A",
    criticalCrimson: "#FF4766",
    successGreen: "#93E278",
  },
  typography: {
    hudDisplay: '"Inter", system-ui, sans-serif',
    monoTech: '"JetBrains Mono", ui-monospace, monospace',
    bodySans: '"Inter", system-ui, -apple-system, sans-serif',
  },
  spacing: {
    panelPadding: "14px",
    gridGap: "14px",
    dockHeight: "88px",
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
    HIGH: { dpr: [1, 1.5] as [number, number], particles: 260, wireframeRings: 4, shadows: true },
    BALANCED: { dpr: [1, 1.25] as [number, number], particles: 140, wireframeRings: 3, shadows: false },
    LOW: { dpr: [0.85, 1] as [number, number], particles: 64, wireframeRings: 2, shadows: false },
    FALLBACK: { dpr: [1, 1] as [number, number], particles: 0, wireframeRings: 0, shadows: false },
  },
} as const;
