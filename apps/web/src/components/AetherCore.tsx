import { motion } from "framer-motion";
import type { CoreVisualState, ModuleId } from "../types/aether";

interface AetherCoreProps {
  coreState: CoreVisualState;
  activeModel: string;
  taskTitle: string;
  deviceCount: number;
  cpuPercent: number;
  audioLevel: number;
  sentinelState: string;
  reducedMotion?: boolean;
  showWireframeBust?: boolean;
  onNavigate?: (mod: ModuleId) => void;
  onToggleListening?: () => void;
}

const STATE_COLOR: Record<CoreVisualState, { primary: string; glow: string; label: string }> = {
  OFFLINE: { primary: "#5E7385", glow: "rgba(94,115,133,0.28)", label: "OFFLINE" },
  IDLE: { primary: "#00E5FF", glow: "rgba(0,229,255,0.42)", label: "STANDBY // ONLINE" },
  LISTENING: { primary: "#00FFA3", glow: "rgba(0,255,163,0.52)", label: "VOICE LISTENING" },
  PROCESSING: { primary: "#FFB020", glow: "rgba(255,176,32,0.5)", label: "NEURAL PROCESSING" },
  RESPONDING: { primary: "#00E5FF", glow: "rgba(0,229,255,0.62)", label: "SYNTHESIZING RESPONSE" },
  EXECUTING: { primary: "#FF5500", glow: "rgba(255,85,0,0.55)", label: "TASK EXECUTION" },
  WARNING: { primary: "#FF5500", glow: "rgba(255,85,0,0.62)", label: "SENTINEL WARNING" },
  LOCKED: { primary: "#FF2A2A", glow: "rgba(255,42,42,0.65)", label: "SYSTEM LOCKED" },
};

const CALLOUT_LEFT: Array<{ label: string; module: ModuleId; y: number }> = [
  { label: "VOICE ENGINE", module: "voice", y: 66 },
  { label: "MOTION STUDIO", module: "gestures", y: 122 },
  { label: "MEMORY VAULT", module: "memory", y: 178 },
  { label: "FILE INTEL", module: "files", y: 234 },
];

const CALLOUT_RIGHT: Array<{ label: string; module: ModuleId; y: number }> = [
  { label: "GMAIL CMD", module: "gmail", y: 66 },
  { label: "CALENDAR", module: "calendar", y: 122 },
  { label: "DEVICES", module: "devices", y: 178 },
  { label: "SENTINEL", module: "security", y: 234 },
];

export function AetherCore({
  coreState,
  activeModel,
  taskTitle,
  deviceCount,
  cpuPercent,
  audioLevel,
  sentinelState,
  reducedMotion = false,
  showWireframeBust = true,
  onNavigate,
  onToggleListening,
}: AetherCoreProps) {
  const palette = STATE_COLOR[coreState];
  const tickCount = 60;
  const eqCount = 44;

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      {/* Top horizontal spectrum bar (Image 2 motif) */}
      <div className="mb-2 flex h-7 items-end gap-1 opacity-85">
        {Array.from({ length: 28 }).map((_, i) => {
          const dist = Math.abs(i - 13.5) / 14;
          const wave = Math.sin(i * 0.65 + audioLevel * 8) * 0.5 + 0.5;
          const h = Math.max(4, Math.round((1 - dist * 0.65) * (6 + wave * 18 + audioLevel * 14)));
          return (
            <span
              key={i}
              style={{ height: `${h}px`, backgroundColor: i % 5 === 0 ? "#FFB020" : palette.primary }}
              className="w-1 rounded-t-xs transition-all duration-150"
            />
          );
        })}
      </div>

      {/* Main radial core + callout circuit stage */}
      <div className="relative flex w-full max-w-[660px] items-center justify-center">
        {/* Left Circuit Callout Leader Nodes (Image 6 motif) */}
        <div className="hidden w-36 flex-col gap-3 pr-2 sm:flex">
          {CALLOUT_LEFT.map((c) => (
            <button
              key={c.module}
              type="button"
              onClick={() => onNavigate?.(c.module)}
              className="group flex items-center justify-end gap-2 text-right transition hover:translate-x-0.5"
            >
              <span className="font-mono-tech text-[10px] tracking-wider text-[#90C7DC] group-hover:text-[#00E5FF]">
                {c.label}
              </span>
              <span className="h-[1px] w-7 bg-[#00E5FF]/40 group-hover:w-9 group-hover:bg-[#00E5FF]" />
              <span className="h-2 w-2 rounded-full border border-[#00E5FF] bg-[#04070D] group-hover:bg-[#00E5FF]" />
            </button>
          ))}
        </div>

        {/* Center Multi-Ring SVG Reactor */}
        <motion.button
          type="button"
          onClick={onToggleListening}
          aria-label="AETHER Core — click to toggle voice command capture"
          animate={
            reducedMotion
              ? undefined
              : {
                  scale: coreState === "LISTENING" ? [1, 1.025, 1] : coreState === "PROCESSING" ? [1, 1.015, 1] : 1,
                }
          }
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          className="relative flex h-[286px] w-[286px] cursor-pointer items-center justify-center focus:outline-none sm:h-[324px] sm:w-[324px]"
        >
          {/* Ambient radial aura */}
          <div
            className="pointer-events-none absolute inset-4 rounded-full blur-2xl transition-colors duration-500"
            style={{ background: `radial-gradient(circle, ${palette.glow} 0%, transparent 72%)` }}
          />

          <svg viewBox="0 0 360 360" className="h-full w-full overflow-visible">
            {/* Holographic suit / schematic wireframe silhouette behind core (Images 2, 4, 7) */}
            {showWireframeBust && (
              <g opacity="0.24" stroke={palette.primary} strokeWidth="0.9" fill="none">
                <path d="M150 62 L180 48 L210 62 L214 102 L198 122 L162 122 L146 102 Z" />
                <path d="M160 80 L175 84 M200 80 L185 84" stroke="#00E5FF" strokeWidth="1.5" />
                <path d="M162 122 L112 138 L94 184 L118 228 L142 210 L146 270 L214 270 L218 210 L242 228 L266 184 L248 138 L198 122" />
                <path d="M148 136 L180 156 L212 136" stroke="#FF2A2A" strokeWidth="1" />
              </g>
            )}

            {/* Outer degree tick ring (Images 5 & 7) */}
            <g className="origin-center spin-slow">
              <circle
                cx="180"
                cy="180"
                r="168"
                fill="none"
                stroke={palette.primary}
                strokeOpacity="0.22"
                strokeWidth="1"
                strokeDasharray="6 6"
              />
              {Array.from({ length: tickCount }).map((_, idx) => {
                const angle = (idx * 360) / tickCount;
                const major = idx % 5 === 0;
                const r1 = major ? 156 : 161;
                const r2 = 168;
                const rad = (angle * Math.PI) / 180;
                return (
                  <line
                    key={idx}
                    x1={180 + Math.cos(rad) * r1}
                    y1={180 + Math.sin(rad) * r1}
                    x2={180 + Math.cos(rad) * r2}
                    y2={180 + Math.sin(rad) * r2}
                    stroke={major ? "#FFB020" : palette.primary}
                    strokeOpacity={major ? 0.8 : 0.38}
                    strokeWidth={major ? 1.8 : 1}
                  />
                );
              })}
            </g>

            {/* Counter-rotating segmented telemetry arc ring (Image 5) */}
            <g className="origin-center spin-rev">
              <circle
                cx="180"
                cy="180"
                r="138"
                fill="none"
                stroke={palette.primary}
                strokeWidth="5"
                strokeOpacity="0.48"
                strokeDasharray="46 18 18 14 70 22"
              />
              <circle
                cx="180"
                cy="180"
                r="128"
                fill="none"
                stroke="#FF5500"
                strokeWidth="2"
                strokeOpacity="0.5"
                strokeDasharray="28 52 12 38"
              />
            </g>

            {/* Radial audio/activity equalizer bars (Images 2 & 7) */}
            <g>
              {Array.from({ length: eqCount }).map((_, i) => {
                const angle = (i * 360) / eqCount;
                const rad = (angle * Math.PI) / 180;
                const amp =
                  coreState === "LISTENING" || coreState === "RESPONDING"
                    ? 8 + Math.abs(Math.sin(i * 0.9 + audioLevel * 12)) * (14 + audioLevel * 18)
                    : 5 + (cpuPercent / 100) * 10 * (0.4 + 0.6 * Math.abs(Math.sin(i * 0.7)));
                const rIn = 104;
                const rOut = rIn + amp;
                return (
                  <line
                    key={i}
                    x1={180 + Math.cos(rad) * rIn}
                    y1={180 + Math.sin(rad) * rIn}
                    x2={180 + Math.cos(rad) * rOut}
                    y2={180 + Math.sin(rad) * rOut}
                    stroke={i % 4 === 0 ? "#FFB020" : palette.primary}
                    strokeWidth="2.1"
                    strokeOpacity="0.82"
                  />
                );
              })}
            </g>

            {/* Octagonal reticle + Arc Reactor Triangle (Image 3) */}
            <polygon
              points="180,90 244,116 270,180 244,244 180,270 116,244 90,180 116,116"
              fill="rgba(4,7,13,0.72)"
              stroke={palette.primary}
              strokeOpacity="0.45"
              strokeWidth="1.2"
            />
            <circle
              cx="180"
              cy="180"
              r="72"
              fill="rgba(0, 229, 255, 0.04)"
              stroke={palette.primary}
              strokeWidth="1.8"
            />
            <polygon
              points="180,120 232,212 128,212"
              fill="none"
              stroke={palette.primary}
              strokeOpacity="0.6"
              strokeWidth="1.8"
            />
          </svg>

          {/* Core Telemetry Hub Text */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
            <span
              className="font-mono-tech text-[9px] font-semibold tracking-[0.22em]"
              style={{ color: palette.primary }}
            >
              {palette.label}
            </span>
            <span className="font-hud mt-1 text-2xl font-bold tracking-wider text-white">
              {Math.round(cpuPercent)}%
            </span>
            <span className="font-mono-tech mt-0.5 max-w-[130px] truncate text-[10px] text-[#9ED6EC]">
              {activeModel}
            </span>
            <span className="font-mono-tech mt-1 rounded border border-[#00E5FF]/30 bg-[#04070D]/80 px-2 py-0.5 text-[9px] text-[#7DA7BE]">
              {deviceCount} DEV · {sentinelState}
            </span>
          </div>
        </motion.button>

        {/* Right Circuit Callout Leader Nodes (Image 6 motif) */}
        <div className="hidden w-36 flex-col gap-3 pl-2 sm:flex">
          {CALLOUT_RIGHT.map((c) => (
            <button
              key={c.module}
              type="button"
              onClick={() => onNavigate?.(c.module)}
              className="group flex items-center gap-2 text-left transition hover:-translate-x-0.5"
            >
              <span className="h-2 w-2 rounded-full border border-[#00E5FF] bg-[#04070D] group-hover:bg-[#00E5FF]" />
              <span className="h-[1px] w-7 bg-[#00E5FF]/40 group-hover:w-9 group-hover:bg-[#00E5FF]" />
              <span className="font-mono-tech text-[10px] tracking-wider text-[#90C7DC] group-hover:text-[#00E5FF]">
                {c.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Holographic Floor Ring + Task Ticker (Images 1 & 3) */}
      <div className="mt-1 flex flex-col items-center">
        <div
          className="h-3 w-64 rounded-full border border-[#00E5FF]/45 opacity-75 blur-[0.5px]"
          style={{
            transform: "perspective(300px) rotateX(68deg)",
            boxShadow: `0 0 24px ${palette.glow}`,
          }}
        />
        <div className="font-mono-tech mt-2 flex items-center gap-2 rounded border border-[#00E5FF]/20 bg-[#08101C]/75 px-3 py-1 text-[11px] text-[#9ED6EC]">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: palette.primary, boxShadow: `0 0 8px ${palette.primary}` }}
          />
          <span className="max-w-[360px] truncate">{taskTitle}</span>
        </div>
      </div>
    </div>
  );
}
