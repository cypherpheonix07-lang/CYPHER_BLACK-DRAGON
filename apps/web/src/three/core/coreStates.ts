export type AetherCoreState =
  | "INITIALISING"
  | "IDLE"
  | "LISTENING"
  | "PROCESSING"
  | "THINKING"
  | "SPEAKING"
  | "EXECUTING"
  | "COMPLETED"
  | "ERROR"
  | "OFFLINE";

export interface CoreStateProfile {
  state: AetherCoreState;
  label: string;
  sublabel: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  coreIntensity: number;
  ringSpeed: number;
  innerSpeed: number;
  particleSpeed: number;
  particleRadius: number;
  pulseFrequency: number;
  pulseAmplitude: number;
  scanSpeed: number;
  bloomIntensity: number;
  wireframeOpacity: number;
  tone: "accent" | "ok" | "warn" | "crit" | "muted";
}

export const CORE_STATE_PROFILES: Record<AetherCoreState, CoreStateProfile> = {
  INITIALISING: {
    state: "INITIALISING",
    label: "INITIALISING",
    sublabel: "ASSEMBLING COGNITIVE MATRIX",
    primaryHex: "#3FD8FF",
    secondaryHex: "#16243A",
    accentHex: "#EDF3FF",
    coreIntensity: 1.35,
    ringSpeed: 1.65,
    innerSpeed: 2.2,
    particleSpeed: 2.4,
    particleRadius: 1.15,
    pulseFrequency: 3.1,
    pulseAmplitude: 0.06,
    scanSpeed: 2.4,
    bloomIntensity: 0.65,
    wireframeOpacity: 0.42,
    tone: "accent",
  },
  IDLE: {
    state: "IDLE",
    label: "STANDBY",
    sublabel: "CORE NOMINAL · AWAITING DIRECTIVE",
    primaryHex: "#3FD8FF",
    secondaryHex: "#16243A",
    accentHex: "#EDF3FF",
    coreIntensity: 0.92,
    ringSpeed: 0.38,
    innerSpeed: 0.46,
    particleSpeed: 0.32,
    particleRadius: 1.0,
    pulseFrequency: 1.25,
    pulseAmplitude: 0.022,
    scanSpeed: 0.55,
    bloomIntensity: 0.42,
    wireframeOpacity: 0.26,
    tone: "accent",
  },
  LISTENING: {
    state: "LISTENING",
    label: "LISTENING",
    sublabel: "AUDIO INPUT ACTIVE · CAPTURE OPEN",
    primaryHex: "#3FD8FF",
    secondaryHex: "#16243A",
    accentHex: "#EDF3FF",
    coreIntensity: 1.22,
    ringSpeed: 0.85,
    innerSpeed: 1.05,
    particleSpeed: 0.95,
    particleRadius: 1.12,
    pulseFrequency: 2.8,
    pulseAmplitude: 0.055,
    scanSpeed: 1.5,
    bloomIntensity: 0.58,
    wireframeOpacity: 0.38,
    tone: "accent",
  },
  PROCESSING: {
    state: "PROCESSING",
    label: "PROCESSING",
    sublabel: "DISPATCHING PIPELINE & TOOLS",
    primaryHex: "#A27BFF",
    secondaryHex: "#1E1938",
    accentHex: "#EDF3FF",
    coreIntensity: 1.32,
    ringSpeed: 1.75,
    innerSpeed: 2.1,
    particleSpeed: 1.95,
    particleRadius: 0.88,
    pulseFrequency: 3.4,
    pulseAmplitude: 0.048,
    scanSpeed: 2.25,
    bloomIntensity: 0.62,
    wireframeOpacity: 0.44,
    tone: "accent",
  },
  THINKING: {
    state: "THINKING",
    label: "THINKING",
    sublabel: "LAYERED REASONING & SYNTHESIS",
    primaryHex: "#A27BFF",
    secondaryHex: "#1E1938",
    accentHex: "#EDF3FF",
    coreIntensity: 1.18,
    ringSpeed: 1.28,
    innerSpeed: -1.65,
    particleSpeed: 1.4,
    particleRadius: 0.94,
    pulseFrequency: 2.1,
    pulseAmplitude: 0.036,
    scanSpeed: 1.85,
    bloomIntensity: 0.54,
    wireframeOpacity: 0.4,
    tone: "accent",
  },
  SPEAKING: {
    state: "SPEAKING",
    label: "SPEAKING",
    sublabel: "VOCAL SYNTHESIS SYNCHRONISED",
    primaryHex: "#A27BFF",
    secondaryHex: "#1E1938",
    accentHex: "#EDF3FF",
    coreIntensity: 1.38,
    ringSpeed: 0.96,
    innerSpeed: 1.2,
    particleSpeed: 1.1,
    particleRadius: 1.08,
    pulseFrequency: 4.2,
    pulseAmplitude: 0.072,
    scanSpeed: 1.4,
    bloomIntensity: 0.64,
    wireframeOpacity: 0.36,
    tone: "accent",
  },
  EXECUTING: {
    state: "EXECUTING",
    label: "EXECUTING",
    sublabel: "ACTION PATHWAY ACTIVE",
    primaryHex: "#A27BFF",
    secondaryHex: "#1E1938",
    accentHex: "#EDF3FF",
    coreIntensity: 1.28,
    ringSpeed: 1.55,
    innerSpeed: 1.9,
    particleSpeed: 1.75,
    particleRadius: 0.9,
    pulseFrequency: 3.0,
    pulseAmplitude: 0.044,
    scanSpeed: 2.1,
    bloomIntensity: 0.52,
    wireframeOpacity: 0.42,
    tone: "accent",
  },
  COMPLETED: {
    state: "COMPLETED",
    label: "COMPLETED",
    sublabel: "OPERATION VERIFIED",
    primaryHex: "#93E278",
    secondaryHex: "#162A20",
    accentHex: "#EDF3FF",
    coreIntensity: 1.24,
    ringSpeed: 0.65,
    innerSpeed: 0.72,
    particleSpeed: 0.6,
    particleRadius: 1.18,
    pulseFrequency: 1.8,
    pulseAmplitude: 0.05,
    scanSpeed: 0.95,
    bloomIntensity: 0.55,
    wireframeOpacity: 0.34,
    tone: "ok",
  },
  ERROR: {
    state: "ERROR",
    label: "ALERT",
    sublabel: "FAULT OR LOCK CONDITION DETECTED",
    primaryHex: "#FF4766",
    secondaryHex: "#3A1420",
    accentHex: "#EDF3FF",
    coreIntensity: 1.08,
    ringSpeed: 0.65,
    innerSpeed: -0.75,
    particleSpeed: 0.55,
    particleRadius: 1.04,
    pulseFrequency: 1.5,
    pulseAmplitude: 0.028,
    scanSpeed: 1.0,
    bloomIntensity: 0.42,
    wireframeOpacity: 0.4,
    tone: "crit",
  },
  OFFLINE: {
    state: "OFFLINE",
    label: "OFFLINE",
    sublabel: "BACKEND LINK DISCONNECTED",
    primaryHex: "#8394B6",
    secondaryHex: "#0E1726",
    accentHex: "#A9B9D6",
    coreIntensity: 0.55,
    ringSpeed: 0.14,
    innerSpeed: 0.18,
    particleSpeed: 0.1,
    particleRadius: 1.06,
    pulseFrequency: 0.65,
    pulseAmplitude: 0.01,
    scanSpeed: 0.24,
    bloomIntensity: 0.18,
    wireframeOpacity: 0.22,
    tone: "muted",
  },
};
