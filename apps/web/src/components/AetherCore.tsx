import { useEffect, useState } from "react";
import { Suspense } from "react";
import { Cpu, Layers, Mic, MicOff, ShieldCheck, Sparkles, Terminal, Wifi } from "lucide-react";
import { motion } from "framer-motion";
import { useHudStore } from "../stores/hudStore";
import type { QualityTier } from "../styles/tokens";
import { LazyAetherCoreScene } from "../three";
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
  performanceMode?: boolean;
  qualityOverride?: QualityTier | "AUTO";
  wireframeOverlay?: boolean;
  onCoreClick?: () => void;
  onNavigate?: (mod: ModuleId) => void;
}

const STATE_PALETTE: Record<
  CoreVisualState,
  { primary: string; secondary: string; glow: string; label: string }
> = {
  OFFLINE: {
    primary: "#64748B",
    secondary: "#334155",
    glow: "rgba(100, 116, 139, 0.25)",
    label: "CORE OFFLINE",
  },
  IDLE: {
    primary: "#00E5FF",
    secondary: "#2563EB",
    glow: "rgba(0, 229, 255, 0.32)",
    label: "STANDBY // ONLINE",
  },
  LISTENING: {
    primary: "#38BDF8",
    secondary: "#00E5FF",
    glow: "rgba(56, 189, 248, 0.48)",
    label: "VOICE LINK ACTIVE",
  },
  PROCESSING: {
    primary: "#FFB020",
    secondary: "#FF5500",
    glow: "rgba(255, 176, 32, 0.45)",
    label: "NEURAL SYNTHESIS",
  },
  RESPONDING: {
    primary: "#00E5FF",
    secondary: "#38BDF8",
    glow: "rgba(0, 229, 255, 0.45)",
    label: "SYNTHESIS OUTPUT",
  },
  EXECUTING: {
    primary: "#2563EB",
    secondary: "#00E5FF",
    glow: "rgba(37, 99, 235, 0.45)",
    label: "ACTION EXECUTING",
  },
  WARNING: {
    primary: "#FF5500",
    secondary: "#FFB020",
    glow: "rgba(255, 85, 0, 0.5)",
    label: "GUARDRAIL ALERT",
  },
  LOCKED: {
    primary: "#FF2A2A",
    secondary: "#B91C1C",
    glow: "rgba(255, 42, 42, 0.52)",
    label: "SENTINEL LOCKED",
  },
};

const HEX_SHORTCUTS: Array<{
  id: string;
  label: string;
  module: ModuleId;
  x: number;
  y: number;
  glyph: "voice" | "agents" | "analytics";
}> = [
  { id: "hx-1", label: "Voice Engine", module: "voice", x: 103, y: 141, glyph: "voice" },
  { id: "hx-2", label: "Agent Command", module: "agents", x: 121, y: 113, glyph: "agents" },
  { id: "hx-3", label: "Analytics", module: "analytics", x: 148, y: 92, glyph: "analytics" },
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
  performanceMode = false,
  qualityOverride = "AUTO",
  wireframeOverlay = true,
  onCoreClick,
  onNavigate,
}: AetherCoreProps) {
  const { immersiveMode, setImmersiveMode } = useHudStore();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const palette = STATE_PALETTE[coreState] ?? STATE_PALETTE.IDLE;
  const isAudioActive = coreState === "LISTENING" || coreState === "RESPONDING";
  const clampedAudio = Math.min(1, Math.max(0, audioLevel));
  const clampedCpu = Math.min(100, Math.max(0, cpuPercent));

  const hours = now.getHours();
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();
  const hhmm = `${hours.toString().padStart(2, "0")} : ${minutes.toString().padStart(2, "0")}`;

  // Clock ring sweep offsets (perimeter C = 2 * pi * r)
  const hourAngle = ((hours % 12) + minutes / 60) * 30 - 90;
  const minAngle = (minutes + seconds / 60) * 6 - 90;
  const secAngle = seconds * 6 - 90;

  const outerTicks = 96;
  const innerVernierTicks = 108;
  const eqBars = 64;

  const describeArc = (cx: number, cy: number, r: number, startDeg: number, endDeg: number) => {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const x1 = cx + r * Math.cos(toRad(startDeg));
    const y1 = cy + r * Math.sin(toRad(startDeg));
    const x2 = cx + r * Math.cos(toRad(endDeg));
    const y2 = cy + r * Math.sin(toRad(endDeg));
    const largeArc = endDeg - startDeg <= 180 ? "0" : "1";
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };

  const renderHexGlyph = (glyph: "voice" | "agents" | "analytics", cx: number, cy: number) => {
    if (glyph === "voice") {
      return (
        <g stroke="#E2F2FF" strokeWidth="1.2" fill="none">
          <rect x={cx - 2.5} y={cy - 5} width="5" height="7" rx="2.5" />
          <path d={`M ${cx - 5} ${cy} A 5 5 0 0 0 ${cx + 5} ${cy}`} />
          <line x1={cx} y1={cy + 5} x2={cx} y2={cy + 7.5} />
        </g>
      );
    }
    if (glyph === "agents") {
      return (
        <g stroke="#E2F2FF" strokeWidth="1.2" fill="none">
          <circle cx={cx} cy={cy - 1} r="3.5" />
          <path d={`M ${cx - 5.5} ${cy + 6} Q ${cx} ${cy + 2} ${cx + 5.5} ${cy + 6}`} />
        </g>
      );
    }
    return (
      <g stroke="#E2F2FF" strokeWidth="1.2" fill="none">
        <line x1={cx - 4.5} y1={cy + 4} x2={cx - 4.5} y2={cy} />
        <line x1={cx} y1={cy + 4} x2={cx} y2={cy - 4.5} />
        <line x1={cx + 4.5} y1={cy + 4} x2={cx + 4.5} y2={cy - 2} />
      </g>
    );
  };

  return (
    <div className="relative flex flex-col items-center justify-center py-1 select-none">
      {/* Slim Orbital Audio / Immersive 3D / Sentinel Strip */}
      <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
        <div className="font-mono-tech flex items-center gap-1.5 rounded border border-[#CBE0F4]/25 bg-[#02050A]/90 px-2.5 py-1 text-[10px] text-[#CBE0F4]">
          {isAudioActive ? (
            <Mic className="h-3 w-3 text-[#00E5FF]" />
          ) : (
            <MicOff className="h-3 w-3 text-[#64748B]" />
          )}
          <span className="tracking-wider">{isAudioActive ? "MIC ACTIVE" : "AUDIO IDLE"}</span>
          <div className="h-1.5 w-10 overflow-hidden rounded-full bg-[#0A1320]">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${isAudioActive ? Math.max(12, Math.round(clampedAudio * 100)) : 0}%`,
                backgroundColor: palette.primary,
              }}
            />
          </div>
        </div>

        <button
          type="button"
          aria-pressed={immersiveMode}
          onClick={() => setImmersiveMode(!immersiveMode)}
          className={`font-mono-tech flex items-center gap-1.5 rounded border px-2.5 py-1 text-[10px] tracking-wider transition ${
            immersiveMode
              ? "border-[#00E5FF] bg-[#2563EB]/25 text-[#EAF7FF] shadow-[0_0_14px_rgba(0,229,255,0.28)]"
              : "border-[#CBE0F4]/25 bg-[#02050A]/90 text-[#A8C8E4] hover:border-[#00E5FF]/60 hover:text-white"
          }`}
        >
          <Layers className="h-3 w-3 text-[#00E5FF]" />
          {immersiveMode ? "EXIT IMMERSIVE 3D" : "ENTER IMMERSIVE 3D"}
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.("security")}
          className="font-mono-tech hidden items-center gap-1 rounded border border-[#CBE0F4]/20 bg-[#02050A]/90 px-2 py-1 text-[10px] text-[#9ED6EC] hover:border-[#00E5FF]/50 sm:flex"
        >
          <ShieldCheck className="h-3 w-3 text-[#00E5FF]" />
          {sentinelState}
        </button>
      </div>

      {/* Main Orbital Compass Stage */}
      {immersiveMode ? (
        <div className="relative w-full max-w-[440px] px-2">
          <Suspense
            fallback={
              <div className="font-mono-tech flex h-[280px] items-center justify-center rounded border border-[#CBE0F4]/25 bg-[#02050A] text-xs text-[#00E5FF]">
                Initializing Three.js Orbital Core...
              </div>
            }
          >
            <LazyAetherCoreScene
              coreState={coreState}
              cpuPercent={clampedCpu}
              audioLevel={clampedAudio}
              qualityOverride={qualityOverride}
              performanceMode={performanceMode}
              activeModel={activeModel}
              deviceCount={deviceCount}
              sentinelState={sentinelState}
            />
          </Suspense>

          <div className="mt-2 flex flex-col items-center text-center">
            <span className="font-mono-tech text-[10px] font-semibold tracking-[0.22em]" style={{ color: palette.primary }}>
              {palette.label}
            </span>
            <div className="font-mono-tech mt-0.5 flex items-center gap-2 text-xs text-[#CFE6F8]">
              <span className="font-hud text-sm font-bold text-white">{Math.round(clampedCpu)}%</span>
              <span>·</span>
              <span className="max-w-[180px] truncate text-[#00E5FF]">{activeModel}</span>
              <span>·</span>
              <span>{deviceCount} DEV</span>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="relative flex w-full max-w-[450px] items-center justify-center sm:max-w-[470px]"
          aria-label="AETHER Orbital Precision Compass Core"
        >
          {/* Ambient radial orbital glow */}
          <div
            className="pointer-events-none absolute h-[74%] w-[74%] rounded-full blur-3xl transition-colors duration-500"
            style={{ backgroundColor: palette.glow, opacity: 0.2 }}
          />

          <svg viewBox="0 0 460 460" className="h-auto w-full overflow-visible">
            <defs>
              <linearGradient id="orbitalBlueCyan" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1D4ED8" />
                <stop offset="55%" stopColor="#00B8FF" />
                <stop offset="100%" stopColor="#00E5FF" />
              </linearGradient>
              <radialGradient id="compassHubSphere" cx="48%" cy="44%" r="54%">
                <stop offset="0%" stopColor="#3B4958" stopOpacity="0.92" />
                <stop offset="48%" stopColor="#111924" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#02050A" stopOpacity="1" />
              </radialGradient>
              <filter id="softGlowCyan" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="2.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* 1. Outermost Compass Graduation Ring + N Cardinal Index */}
            <g className={reducedMotion ? "origin-center" : "origin-center"}>
              <circle
                cx="230"
                cy="230"
                r="214"
                fill="none"
                stroke="#CBE0F4"
                strokeOpacity="0.34"
                strokeWidth="1"
              />
              {wireframeOverlay && (
                <circle
                  cx="230"
                  cy="230"
                  r="196"
                  fill="none"
                  stroke="#CBE0F4"
                  strokeOpacity="0.22"
                  strokeWidth="0.9"
                />
              )}
              {Array.from({ length: outerTicks }).map((_, idx) => {
                const deg = (idx * 360) / outerTicks - 90;
                const rad = (deg * Math.PI) / 180;
                const isCardinal = idx % 24 === 0;
                const isMajor = idx % 6 === 0;
                const rOut = 214;
                const rIn = isCardinal ? 193 : isMajor ? 198 : 205;
                return (
                  <line
                    key={idx}
                    x1={230 + Math.cos(rad) * rIn}
                    y1={230 + Math.sin(rad) * rIn}
                    x2={230 + Math.cos(rad) * rOut}
                    y2={230 + Math.sin(rad) * rOut}
                    stroke={isCardinal ? "#FFFFFF" : isMajor ? "#E2F1FF" : "#8FAEC7"}
                    strokeOpacity={isCardinal ? 0.95 : isMajor ? 0.65 : 0.35}
                    strokeWidth={isCardinal ? 1.8 : isMajor ? 1.2 : 0.75}
                  />
                );
              })}

              {/* Top North Cardinal Indicator */}
              <polygon points="230,27 226,35 234,35" fill="#FFFFFF" opacity="0.92" />
              <text
                x="230"
                y="45"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="10"
                fontWeight="700"
                fontFamily="Orbitron, sans-serif"
                letterSpacing="1.5"
              >
                N
              </text>
            </g>

            {/* 2. Tilted Upper-Left Digital Clock Readout (HH : MM) */}
            <g transform="translate(115, 58) rotate(-32)">
              <rect
                x="-38"
                y="-13"
                width="76"
                height="24"
                rx="3"
                fill="#02050A"
                fillOpacity="0.94"
                stroke="#CBE0F4"
                strokeOpacity="0.35"
                strokeWidth="0.9"
              />
              <text
                x="0"
                y="3"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="13.5"
                fontWeight="700"
                fontFamily="Orbitron, JetBrains Mono, monospace"
                letterSpacing="1.2"
              >
                {hhmm}
              </text>
            </g>

            {/* 3. Sweeping Right/Bottom Outer Silver & Cyan Orbital Brackets */}
            <g className={reducedMotion ? "origin-center" : "origin-center spin-slow"}>
              <path
                d={describeArc(230, 230, 224, -42, 62)}
                fill="none"
                stroke="#E2F1FF"
                strokeOpacity="0.52"
                strokeWidth="2.2"
              />
              <path
                d={describeArc(230, 230, 219, 86, 178)}
                fill="none"
                stroke="#00E5FF"
                strokeOpacity="0.68"
                strokeWidth="2.6"
                filter="url(#softGlowCyan)"
              />
              <path
                d={describeArc(230, 230, 184, -75, 22)}
                fill="none"
                stroke="#2563EB"
                strokeOpacity="0.65"
                strokeWidth="2.2"
              />
            </g>

            {/* 4. Three Upper-Left Beveled Hexagonal Quick-Action Nodes (~10 o'clock) */}
            {HEX_SHORTCUTS.map((hex) => {
              const pts = Array.from({ length: 6 })
                .map((_, i) => {
                  const a = ((i * 60 - 30) * Math.PI) / 180;
                  return `${(hex.x + 15 * Math.cos(a)).toFixed(1)},${(hex.y + 15 * Math.sin(a)).toFixed(1)}`;
                })
                .join(" ");
              return (
                <g
                  key={hex.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Quick open ${hex.label}`}
                  onClick={() => onNavigate?.(hex.module)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onNavigate?.(hex.module);
                    }
                  }}
                  className="cursor-pointer transition-opacity hover:opacity-100"
                >
                  <polygon
                    points={pts}
                    fill="#07111F"
                    stroke="#9CC7EB"
                    strokeWidth="1.25"
                    strokeOpacity="0.88"
                  />
                  {renderHexGlyph(hex.glyph, hex.x, hex.y)}
                </g>
              );
            })}

            {/* 5. Cobalt-to-Cyan Radial Equalizer / Compute Bar Ring */}
            <g>
              {Array.from({ length: eqBars }).map((_, i) => {
                const deg = (i * 360) / eqBars - 90;
                const rad = (deg * Math.PI) / 180;
                const wave = Math.abs(Math.sin(i * 0.72 + (isAudioActive ? clampedAudio * 14 : seconds * 0.15)));
                const barLen = isAudioActive
                  ? 8 + wave * (18 + clampedAudio * 20)
                  : 5 + (clampedCpu / 100) * 16 + (i % 4 === 0 ? 4 : 0);
                const r1 = 148;
                const r2 = r1 + barLen;
                const strokeCol =
                  i % 8 === 0 ? "#E2F1FF" : i % 3 === 0 ? palette.primary : "#2563EB";
                return (
                  <line
                    key={i}
                    x1={230 + Math.cos(rad) * r1}
                    y1={230 + Math.sin(rad) * r1}
                    x2={230 + Math.cos(rad) * r2}
                    y2={230 + Math.sin(rad) * r2}
                    stroke={strokeCol}
                    strokeWidth="2.4"
                    strokeOpacity={isAudioActive || i % 2 === 0 ? 0.9 : 0.62}
                  />
                );
              })}
            </g>

            {/* 6. Inner High-Density Silver Vernier Track (double bordered) */}
            <g className={reducedMotion ? "origin-center" : "origin-center spin-rev"}>
              <circle cx="230" cy="230" r="142" fill="none" stroke="#E2F1FF" strokeOpacity="0.65" strokeWidth="1" />
              <circle cx="230" cy="230" r="127" fill="none" stroke="#E2F1FF" strokeOpacity="0.72" strokeWidth="1.1" />
              {Array.from({ length: innerVernierTicks }).map((_, idx) => {
                const rad = (((idx * 360) / innerVernierTicks) * Math.PI) / 180;
                const bold = idx % 9 === 0;
                return (
                  <line
                    key={idx}
                    x1={230 + Math.cos(rad) * 128.5}
                    y1={230 + Math.sin(rad) * 128.5}
                    x2={230 + Math.cos(rad) * 140.5}
                    y2={230 + Math.sin(rad) * 140.5}
                    stroke="#FFFFFF"
                    strokeOpacity={bold ? 0.92 : 0.44}
                    strokeWidth={bold ? 1.3 : 0.7}
                  />
                );
              })}
            </g>

            {/* 7. Concentric HOUR / MIN / SEC Steel & Cobalt Timing Rings */}
            <g>
              <circle cx="230" cy="230" r="118" fill="none" stroke="#1E3A5F" strokeOpacity="0.48" strokeWidth="10" />
              <path
                d={describeArc(230, 230, 118, hourAngle - 45, hourAngle + 35)}
                fill="none"
                stroke="#38BDF8"
                strokeOpacity="0.75"
                strokeWidth="9"
              />
              <circle cx="230" cy="230" r="102" fill="none" stroke="#152840" strokeOpacity="0.62" strokeWidth="10" />
              <path
                d={describeArc(230, 230, 102, minAngle - 38, minAngle + 28)}
                fill="none"
                stroke="#2563EB"
                strokeOpacity="0.88"
                strokeWidth="9"
              />
              <circle cx="230" cy="230" r="86" fill="none" stroke="#0E1D30" strokeOpacity="0.78" strokeWidth="8" />
              <path
                d={describeArc(230, 230, 86, secAngle - 24, secAngle + 18)}
                fill="none"
                stroke={palette.primary}
                strokeWidth="7"
              />

              {/* Subtle Ring Labels (HOUR / MIN / SEC) */}
              <text x="230" y="116" textAnchor="middle" fill="#CBE0F4" fontSize="6.5" fontFamily="JetBrains Mono, monospace">
                HOUR
              </text>
              <text x="230" y="131" textAnchor="middle" fill="#93C5FD" fontSize="6.5" fontFamily="JetBrains Mono, monospace">
                MIN
              </text>
              <text x="230" y="147" textAnchor="middle" fill="#00E5FF" fontSize="6.5" fontFamily="JetBrains Mono, monospace">
                SEC
              </text>
            </g>

            {/* 8. Central Spherical Compass Sphere & Crosshair Needles */}
            <g>
              <circle
                cx="230"
                cy="230"
                r="74"
                fill="url(#compassHubSphere)"
                stroke="#CBE0F4"
                strokeOpacity="0.45"
                strokeWidth="1.2"
              />
              <circle
                cx="230"
                cy="230"
                r="62"
                fill="none"
                stroke={palette.primary}
                strokeOpacity="0.32"
                strokeWidth="0.9"
                strokeDasharray="6 6"
              />
              {/* 4-Way Crosshair Needles */}
              <line x1="230" y1="164" x2="230" y2="296" stroke="#E2F1FF" strokeOpacity="0.34" strokeWidth="1" />
              <line x1="164" y1="230" x2="296" y2="230" stroke="#E2F1FF" strokeOpacity="0.34" strokeWidth="1" />
              {/* Crisp cardinal needle diamonds */}
              <polygon points="230,159 226,167 234,167" fill="#FFFFFF" />
              <polygon points="230,301 226,293 234,293" fill="#FFFFFF" />
              <polygon points="159,230 167,226 167,234" fill="#FFFFFF" />
              <polygon points="301,230 293,226 293,234" fill="#FFFFFF" />
            </g>
          </svg>

          {/* Interactive 4-Quadrant Hub Overlay + Central Status Core */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative flex h-[44%] w-[44%] flex-col items-center justify-center rounded-full">
              {/* Top Hub Mode Label (paralleling template quadrant axis) */}
              <button
                type="button"
                onClick={() => (onCoreClick ? onCoreClick() : onNavigate?.("voice"))}
                className="font-hud pointer-events-auto rounded px-2 py-0.5 text-[9.5px] font-bold tracking-[0.2em] text-white transition hover:text-[#00E5FF]"
                title="Activate Voice / Core Interaction"
              >
                COMMAND
              </button>

              {/* Central Interactive Readout Button */}
              <motion.button
                type="button"
                aria-label="AETHER Core Telemetry Hub"
                onClick={() => (onCoreClick ? onCoreClick() : onNavigate?.("command-centre"))}
                whileHover={reducedMotion ? undefined : { scale: 1.03 }}
                whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                className="pointer-events-auto my-0.5 flex flex-col items-center justify-center rounded-full px-3 py-1 text-center focus:outline-none"
              >
                <span
                  className="font-mono-tech text-[8.5px] font-semibold tracking-[0.18em]"
                  style={{ color: palette.primary }}
                >
                  {palette.label}
                </span>
                <span className="font-hud text-xl font-bold tracking-wider text-white sm:text-2xl">
                  {Math.round(clampedCpu)}%
                </span>
                <span className="font-mono-tech max-w-[116px] truncate text-[9.5px] text-[#BAE6FD]">
                  {activeModel}
                </span>
                <span className="font-mono-tech mt-0.5 rounded border border-[#CBE0F4]/25 bg-[#02050A]/85 px-1.5 py-0.5 text-[8px] text-[#94B8D4]">
                  {deviceCount} DEV · {sentinelState}
                </span>
              </motion.button>

              {/* Lower & Side Quick Quadrant Controls */}
              <div className="pointer-events-auto mt-0.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate?.("ai-assistant")}
                  className="font-mono-tech flex items-center gap-0.5 rounded border border-[#CBE0F4]/20 bg-[#02050A]/85 px-1.5 py-0.5 text-[8px] text-[#CBE0F4] hover:border-[#00E5FF] hover:text-[#00E5FF]"
                  title="Open AI Assistant"
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  AI
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.("devices")}
                  className="font-mono-tech flex items-center gap-0.5 rounded border border-[#CBE0F4]/20 bg-[#02050A]/85 px-1.5 py-0.5 text-[8px] text-[#CBE0F4] hover:border-[#00E5FF] hover:text-[#00E5FF]"
                  title="Open Device Ecosystem"
                >
                  <Wifi className="h-2.5 w-2.5" />
                  DEV
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.("ai-models")}
                  className="font-mono-tech flex items-center gap-0.5 rounded border border-[#CBE0F4]/20 bg-[#02050A]/85 px-1.5 py-0.5 text-[8px] text-[#CBE0F4] hover:border-[#00E5FF] hover:text-[#00E5FF]"
                  title="Open AI Models"
                >
                  <Cpu className="h-2.5 w-2.5" />
                  LLM
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Holographic Projection Axis + Task Ticker */}
      <div className="mt-1 flex flex-col items-center">
        <div
          className="h-2.5 w-56 rounded-full border border-[#00E5FF]/40 opacity-75 blur-[0.4px]"
          style={{
            transform: "perspective(320px) rotateX(68deg)",
            boxShadow: `0 0 22px ${palette.glow}`,
          }}
        />
        <div className="font-mono-tech mt-1.5 flex items-center gap-2 rounded border border-[#CBE0F4]/20 bg-[#03070D]/90 px-3 py-1 text-[10.5px] text-[#CBE0F4]">
          <Terminal className="h-3 w-3 shrink-0 text-[#00E5FF]" />
          <span className="max-w-[300px] truncate sm:max-w-[360px]">{taskTitle}</span>
        </div>
      </div>
    </div>
  );
}
