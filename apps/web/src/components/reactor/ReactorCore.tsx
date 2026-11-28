import { Suspense, useEffect, useState } from "react";
import { Layers, Mic, MicOff, Radar, ShieldCheck, Terminal } from "lucide-react";
import { motion } from "framer-motion";
import { useHudStore } from "../../stores/hudStore";
import type { QualityTier } from "../../styles/tokens";
import { LazyAetherCoreScene } from "../../three";
import type { CoreVisualState, ModuleId } from "../../types/aether";
import { RadialLauncher } from "./RadialLauncher";

export interface ReactorCoreProps {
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
  OFFLINE: { primary: "#506471", secondary: "#263944", glow: "rgba(80, 100, 113, 0.25)", label: "CORE OFFLINE" },
  IDLE: { primary: "#00D9F5", secondary: "#168BFF", glow: "rgba(0, 217, 245, 0.34)", label: "STANDBY // ONLINE" },
  LISTENING: { primary: "#00D9F5", secondary: "#00B9C7", glow: "rgba(0, 217, 245, 0.52)", label: "VOICE LINK ACTIVE" },
  PROCESSING: { primary: "#F3B34C", secondary: "#168BFF", glow: "rgba(243, 179, 76, 0.44)", label: "NEURAL SYNTHESIS" },
  RESPONDING: { primary: "#00D9F5", secondary: "#168BFF", glow: "rgba(0, 217, 245, 0.45)", label: "SYNTHESIS OUTPUT" },
  EXECUTING: { primary: "#168BFF", secondary: "#00D9F5", glow: "rgba(22, 139, 255, 0.48)", label: "ACTION EXECUTING" },
  WARNING: { primary: "#F3B34C", secondary: "#FF515B", glow: "rgba(243, 179, 76, 0.48)", label: "GUARDRAIL ALERT" },
  LOCKED: { primary: "#FF515B", secondary: "#991B1B", glow: "rgba(255, 81, 91, 0.52)", label: "SENTINEL LOCKED" },
};

const RADIAL_SEGMENTS: Array<{ label: string; short: string; module: ModuleId }> = [
  { label: "Command Centre", short: "CMD", module: "command-centre" },
  { label: "AI Providers", short: "PRV", module: "ai-models" },
  { label: "API Testing Lab", short: "LAB", module: "api-testing-lab" },
  { label: "AI Assistant", short: "AST", module: "ai-assistant" },
  { label: "GitHub Explorer", short: "GIT", module: "github-explorer" },
  { label: "Repo Engineering Lab", short: "ENG", module: "repo-engineering-lab" },
  { label: "Project Workspace", short: "PRJ", module: "projects" },
  { label: "Automation Studio", short: "AUT", module: "automation" },
  { label: "System Monitor", short: "MON", module: "analytics" },
  { label: "Live Console", short: "CON", module: "live-console" },
  { label: "Security Sentinel", short: "SEC", module: "security" },
  { label: "Device Ecosystem", short: "DEV", module: "devices" },
  { label: "Voice Engine", short: "VOX", module: "voice" },
  { label: "Gesture Studio", short: "GST", module: "gestures" },
  { label: "Personal Memory", short: "MEM", module: "memory" },
  { label: "Settings", short: "SET", module: "settings" },
];

export function ReactorCore({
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
}: ReactorCoreProps) {
  const { activeModule, immersiveMode, setImmersiveMode, setCommandPaletteOpen } = useHudStore();
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [secHand, setSecHand] = useState(() => new Date().getSeconds());

  useEffect(() => {
    const id = setInterval(() => setSecHand(new Date().getSeconds()), 1000);
    return () => clearInterval(id);
  }, []);

  const palette = STATE_PALETTE[coreState] ?? STATE_PALETTE.IDLE;
  const isAudioActive = coreState === "LISTENING" || coreState === "RESPONDING";
  const clampedAudio = Math.min(1, Math.max(0, audioLevel));
  const clampedCpu = Math.min(100, Math.max(0, cpuPercent));

  const describeRingSlice = (
    cx: number,
    cy: number,
    rIn: number,
    rOut: number,
    startDeg: number,
    endDeg: number
  ) => {
    const rad = (d: number) => (d * Math.PI) / 180;
    const x1 = cx + rOut * Math.cos(rad(startDeg));
    const y1 = cy + rOut * Math.sin(rad(startDeg));
    const x2 = cx + rOut * Math.cos(rad(endDeg));
    const y2 = cy + rOut * Math.sin(rad(endDeg));
    const x3 = cx + rIn * Math.cos(rad(endDeg));
    const y3 = cy + rIn * Math.sin(rad(endDeg));
    const x4 = cx + rIn * Math.cos(rad(startDeg));
    const y4 = cy + rIn * Math.sin(rad(startDeg));
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rOut} ${rOut} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} A ${rIn} ${rIn} 0 0 0 ${x4.toFixed(1)} ${y4.toFixed(1)} Z`;
  };

  const secDeg = secHand * 6 - 90;
  const activeSegment =
    hoveredIdx !== null
      ? RADIAL_SEGMENTS[hoveredIdx]
      : RADIAL_SEGMENTS.find((s) => s.module === activeModule) ?? RADIAL_SEGMENTS[focusedIdx];

  const handleSegmentKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      setFocusedIdx((idx + 1) % RADIAL_SEGMENTS.length);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      setFocusedIdx((idx - 1 + RADIAL_SEGMENTS.length) % RADIAL_SEGMENTS.length);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onNavigate?.(RADIAL_SEGMENTS[idx].module);
    }
  };

  return (
    <div className="relative flex flex-col items-center justify-center py-1 select-none">
      {/* Top Reactor Utility Strip */}
      <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
        <div className="font-mono-tech flex items-center gap-1.5 rounded-[2px] border border-[#263944] bg-[#101820]/90 px-2.5 py-1 text-[10px] text-[#EAF7FC]">
          {isAudioActive ? (
            <Mic className="h-3 w-3 text-[#00D9F5]" />
          ) : (
            <MicOff className="h-3 w-3 text-[#506471]" />
          )}
          <span className="tracking-wider">{isAudioActive ? "MIC ACTIVE" : "AUDIO IDLE"}</span>
          <div className="h-1.5 w-10 overflow-hidden rounded-full bg-[#05080D]">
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
          aria-pressed={launcherOpen}
          onClick={() => setLauncherOpen((v) => !v)}
          className={`font-mono-tech flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 text-[10px] tracking-wider transition ${
            launcherOpen
              ? "border-[#00D9F5] bg-[#168BFF]/25 text-white"
              : "border-[#263944] bg-[#101820]/90 text-[#8BA4B3] hover:border-[#00D9F5] hover:text-[#EAF7FC]"
          }`}
        >
          <Radar className="h-3 w-3 text-[#00D9F5]" />
          {launcherOpen ? "CLOSE RADIAL" : "RADIAL LAUNCHER"}
        </button>

        <button
          type="button"
          aria-pressed={immersiveMode}
          onClick={() => setImmersiveMode(!immersiveMode)}
          className={`font-mono-tech flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 text-[10px] tracking-wider transition ${
            immersiveMode
              ? "border-[#00D9F5] bg-[#168BFF]/25 text-white shadow-[0_0_14px_rgba(0,217,245,0.28)]"
              : "border-[#263944] bg-[#101820]/90 text-[#8BA4B3] hover:border-[#00D9F5] hover:text-[#EAF7FC]"
          }`}
        >
          <Layers className="h-3 w-3 text-[#00D9F5]" />
          {immersiveMode ? "EXIT IMMERSIVE 3D" : "ENTER IMMERSIVE 3D"}
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.("security")}
          className="font-mono-tech hidden items-center gap-1 rounded-[2px] border border-[#263944] bg-[#101820]/90 px-2 py-1 text-[10px] text-[#23D99A] hover:border-[#00D9F5] sm:flex"
        >
          <ShieldCheck className="h-3 w-3" />
          {sentinelState}
        </button>
      </div>

      {/* Main Circular Reactor Stage */}
      {immersiveMode ? (
        <div className="relative w-full max-w-[440px] px-2">
          <Suspense
            fallback={
              <div className="font-mono-tech flex h-[280px] items-center justify-center rounded-[2px] border border-[#263944] bg-[#101820] text-xs text-[#00D9F5]">
                Initializing Three.js Reactor Scene...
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
            <span className="font-mono-tech text-[10px] font-semibold tracking-[0.2em]" style={{ color: palette.primary }}>
              {palette.label}
            </span>
            <div className="font-mono-tech mt-0.5 flex items-center gap-2 text-xs text-[#EAF7FC]">
              <span className="font-hud text-sm font-bold">{Math.round(clampedCpu)}%</span>
              <span>·</span>
              <span className="max-w-[180px] truncate text-[#00D9F5]">{activeModel}</span>
              <span>·</span>
              <span>{deviceCount} DEV</span>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="relative flex w-full max-w-[430px] items-center justify-center sm:max-w-[460px]"
          aria-label="AETHER Multi-Ring Circular Reactor"
        >
          <div
            className="pointer-events-none absolute h-[76%] w-[76%] rounded-full blur-3xl transition-colors duration-500"
            style={{ backgroundColor: palette.glow, opacity: 0.2 }}
          />

          <svg viewBox="0 0 460 460" className="h-auto w-full overflow-visible">
            <defs>
              <radialGradient id="reactorHubSphere" cx="50%" cy="46%" r="54%">
                <stop offset="0%" stopColor="#1D2E3F" stopOpacity="0.95" />
                <stop offset="56%" stopColor="#101820" stopOpacity="0.98" />
                <stop offset="100%" stopColor="#05080D" stopOpacity="1" />
              </radialGradient>
              <linearGradient id="reactorCyanArc" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#00D9F5" />
                <stop offset="100%" stopColor="#168BFF" />
              </linearGradient>
              <filter id="reactorGlow" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="2.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Layer 1: Outer Perimeter Graduation Ticks */}
            <g className={reducedMotion ? "origin-center" : "origin-center spin-slow"}>
              <circle cx="230" cy="230" r="214" fill="none" stroke="#263944" strokeWidth="1.2" />
              {wireframeOverlay && (
                <circle cx="230" cy="230" r="204" fill="none" stroke="#8BA4B3" strokeOpacity="0.32" strokeWidth="0.8" strokeDasharray="3 5" />
              )}
              {Array.from({ length: 72 }).map((_, i) => {
                const deg = (i * 360) / 72 - 90;
                const r = (deg * Math.PI) / 180;
                const major = i % 6 === 0;
                const rIn = major ? 196 : 206;
                return (
                  <line
                    key={i}
                    x1={230 + Math.cos(r) * rIn}
                    y1={230 + Math.sin(r) * rIn}
                    x2={230 + Math.cos(r) * 214}
                    y2={230 + Math.sin(r) * 214}
                    stroke={major ? "#00D9F5" : "#506471"}
                    strokeOpacity={major ? 0.85 : 0.45}
                    strokeWidth={major ? 1.5 : 0.8}
                  />
                );
              })}
            </g>

            {/* Layer 2: Interactive 16-Plate Segmented Ring (Image 3 Dark Graphite Plates) */}
            <g role="group" aria-label="Reactor Module Ring">
              {RADIAL_SEGMENTS.map((seg, idx) => {
                const step = 360 / RADIAL_SEGMENTS.length;
                const start = idx * step - 90 + 1.8;
                const end = (idx + 1) * step - 90 - 1.8;
                const midRad = (((start + end) / 2) * Math.PI) / 180;
                const tx = 230 + 174 * Math.cos(midRad);
                const ty = 230 + 174 * Math.sin(midRad);
                const isSelected = activeModule === seg.module;
                const isHovered = hoveredIdx === idx;
                return (
                  <g
                    key={seg.module}
                    role="button"
                    tabIndex={0}
                    aria-label={`Reactor segment: ${seg.label}`}
                    onClick={() => onNavigate?.(seg.module)}
                    onKeyDown={(e) => handleSegmentKeyDown(e, idx)}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer focus:outline-none"
                  >
                    <path
                      d={describeRingSlice(230, 230, 158, 190, start, end)}
                      fill={isSelected ? "#168BFF" : isHovered ? "#151F29" : "#101820"}
                      fillOpacity={isSelected ? 0.52 : 0.92}
                      stroke={isSelected || isHovered ? "#00D9F5" : "#263944"}
                      strokeWidth={isSelected || isHovered ? 1.5 : 1}
                    />
                    <text
                      x={tx}
                      y={ty + 2.5}
                      textAnchor="middle"
                      fill={isSelected || isHovered ? "#EAF7FC" : "#8BA4B3"}
                      fontSize="6.5"
                      fontWeight={isSelected ? "700" : "500"}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {seg.short}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Layer 3: Bright Cyan Sawtooth Turbine Ring (Image 3 & Image 2 signature) */}
            <g className={reducedMotion ? "origin-center" : "origin-center spin-rev"}>
              <circle cx="230" cy="230" r="149" fill="none" stroke="#00D9F5" strokeOpacity="0.65" strokeWidth="1.6" />
              <circle cx="230" cy="230" r="126" fill="none" stroke="#168BFF" strokeOpacity="0.7" strokeWidth="1.5" />
              {Array.from({ length: 48 }).map((_, i) => {
                const deg = (i * 360) / 48;
                const r = (deg * Math.PI) / 180;
                const pulse = isAudioActive ? 6 + Math.abs(Math.sin(i + clampedAudio * 10)) * 12 : 10 + (clampedCpu / 100) * 8;
                const r1 = 128;
                const r2 = Math.min(147, r1 + pulse);
                return (
                  <line
                    key={i}
                    x1={230 + Math.cos(r) * r1}
                    y1={230 + Math.sin(r) * r1}
                    x2={230 + Math.cos(r) * r2}
                    y2={230 + Math.sin(r) * r2}
                    stroke={i % 4 === 0 ? "#EAF7FC" : palette.primary}
                    strokeWidth="2.8"
                    strokeOpacity={isAudioActive || i % 2 === 0 ? 0.92 : 0.68}
                    filter={i % 6 === 0 ? "url(#reactorGlow)" : undefined}
                  />
                );
              })}
            </g>

            {/* Layer 4: Inner Animated Arcs + Live Second Marker */}
            <g>
              <circle cx="230" cy="230" r="112" fill="none" stroke="#151F29" strokeWidth="8" />
              <path
                d={describeRingSlice(230, 230, 108, 116, secDeg - 38, secDeg + 22)}
                fill="url(#reactorCyanArc)"
                opacity="0.92"
              />
              <circle cx="230" cy="230" r="96" fill="none" stroke="#263944" strokeWidth="1.2" strokeDasharray="10 6" />
            </g>

            {/* Layer 5: Central Spherical Core Reticle */}
            <g>
              <circle
                cx="230"
                cy="230"
                r="82"
                fill="url(#reactorHubSphere)"
                stroke={palette.primary}
                strokeOpacity="0.6"
                strokeWidth="1.4"
              />
              <circle cx="230" cy="230" r="70" fill="none" stroke="#263944" strokeWidth="0.9" />
              <line x1="230" y1="154" x2="230" y2="168" stroke="#00D9F5" strokeWidth="1.5" />
              <line x1="230" y1="292" x2="230" y2="306" stroke="#00D9F5" strokeWidth="1.5" />
              <line x1="154" y1="230" x2="168" y2="230" stroke="#00D9F5" strokeWidth="1.5" />
              <line x1="292" y1="230" x2="306" y2="230" stroke="#00D9F5" strokeWidth="1.5" />
            </g>
          </svg>

          {/* Optional Image-1 Radial Quick-Access Ring */}
          <RadialLauncher
            open={launcherOpen}
            activeModule={activeModule}
            onSelect={(id) => onNavigate?.(id)}
            onClose={() => setLauncherOpen(false)}
          />

          {/* Central Interactive Reactor Core Control */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <motion.button
              type="button"
              aria-label="AETHER Central Reactor Control — Open Command Panel"
              onClick={() => (onCoreClick ? onCoreClick() : setCommandPaletteOpen(true))}
              whileHover={reducedMotion ? undefined : { scale: 1.03 }}
              whileTap={reducedMotion ? undefined : { scale: 0.97 }}
              className="pointer-events-auto flex h-[136px] w-[136px] flex-col items-center justify-center rounded-full px-3 text-center focus:ring-2 focus:ring-[#00D9F5] focus:outline-none"
            >
              <span
                className="font-mono-tech text-[8.5px] font-semibold tracking-[0.18em]"
                style={{ color: palette.primary }}
              >
                {palette.label}
              </span>
              <span className="font-hud mt-0.5 text-2xl font-bold tracking-wider text-[#EAF7FC]">
                {Math.round(clampedCpu)}%
              </span>
              <span className="font-mono-tech max-w-[116px] truncate text-[9.5px] text-[#00D9F5]">
                {activeModel}
              </span>
              <span className="font-mono-tech mt-1 rounded-[2px] border border-[#263944] bg-[#090F16]/90 px-1.5 py-0.5 text-[8px] text-[#8BA4B3]">
                {deviceCount} DEV · {sentinelState}
              </span>
            </motion.button>
          </div>
        </div>
      )}

      {/* Active Segment Tooltip & Recent Task Status Strip */}
      <div className="mt-1.5 flex flex-col items-center gap-1">
        {activeSegment && (
          <div className="font-mono-tech text-[9.5px] tracking-wider text-[#00D9F5]">
            SEGMENT TARGET: {activeSegment.label.toUpperCase()}
          </div>
        )}
        <div className="font-mono-tech flex items-center gap-2 rounded-[2px] border border-[#263944] bg-[#101820]/90 px-3 py-1 text-[10.5px] text-[#EAF7FC]">
          <Terminal className="h-3 w-3 shrink-0 text-[#00D9F5]" />
          <span className="max-w-[300px] truncate sm:max-w-[360px]">{taskTitle}</span>
        </div>
      </div>
    </div>
  );
}
