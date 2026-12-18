export type QualityTier = "HIGH" | "BALANCED" | "LOW" | "FALLBACK";

export const AETHER_TOKENS = {
  colors: {
    bgPrimary: "#080807",
    bgSecondary: "#100E0C",
    panelBg: "#17130F",
    elevatedPanel: "#211A14",
    panelGlass: "rgba(23, 19, 15, 0.9)",
    cyanPrimary: "#E5A15A",
    cyanSecondary: "#BE7844",
    secondaryTeal: "#9E6844",
    silverHairline: "rgba(181, 157, 132, 0.32)",
    textPrimary: "#F1E7D8",
    textSecondary: "#C0AD98",
    textMuted: "#887A6A",
    borderSubtle: "#403329",
    borderFocus: "#00D9F5",
    success: "#96B882",
    warning: "#EEAC54",
    critical: "#D25B45",
    // Compatibility aliases preserved for existing 3D shaders/widgets
    warningAmber: "#F3B34C",
    tacticalOrange: "#BE7844",
    criticalCrimson: "#FF515B",
    successGreen: "#23D99A",
  },
  typography: {
    hudDisplay: '"Space Grotesk", "Orbitron", sans-serif',
    monoTech: '"DM Mono", "JetBrains Mono", ui-monospace, monospace',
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
