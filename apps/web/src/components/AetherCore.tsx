import { Suspense, useState } from "react";
import { motion } from "framer-motion";
import { Box, Eye } from "lucide-react";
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

const CALLOUT_LEFT: Array<{ label: string; module: ModuleId }> = [
  { label: "VOICE ENGINE", module: "voice" },
  { label: "MOTION STUDIO", module: "gestures" },
  { label: "MEMORY VAULT", module: "memory" },
  { label: "FILE INTEL", module: "files" },
];

const CALLOUT_RIGHT: Array<{ label: string; module: ModuleId }> = [
  { label: "GMAIL CMD", module: "gmail" },
  { label: "CALENDAR", module: "calendar" },
  { label: "DEVICES", module: "devices" },
  { label: "SENTINEL", module: "security" },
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
  showWireframeBust = true,
  onNavigate,
  onToggleListening,
}: AetherCoreProps) {
  const { immersiveMode, setImmersiveMode } = useHudStore();
  const [wireframeOverlay, setWireframeOverlay] = useState(showWireframeBust);
  const palette = STATE_COLOR[coreState];
  const tickCount = 60;
  const eqCount = 44;
  const isAudioActive = coreState === "LISTENING" || coreState === "RESPONDING" || audioLevel > 0.01;

  return (
    <div className="relative flex w-full flex-col items-center justify-center select-none">
      {/* Core Mode Switcher + Honest Audio Activity Meter (Ref 02 + Ref 04 schematic toggle) */}
      <div className="mb-2 flex w-full max-w-[520px] flex-wrap items-center justify-between gap-2">
        <div className="flex items-end gap-1 opacity-85" aria-label={isAudioActive ? "Audio spectrum active" : "Audio idle"}>
          {Array.from({ length: 24 }).map((_, i) => {
            const dist = Math.abs(i - 11.5) / 12;
            const wave = isAudioActive ? Math.sin(i * 0.65 + audioLevel * 10) * 0.5 + 0.5 : 0;
            const h = isAudioActive
              ? Math.max(4, Math.round((1 - dist * 0.6) * (6 + wave * 16 + audioLevel * 16)))
              : 3;
            return (
              <span
                key={i}
                style={{
                  height: `${h}px`,
                  backgroundColor: isAudioActive ? (i % 5 === 0 ? "#FFB020" : palette.primary) : "#1F3B4D",
                }}
                className="w-1 rounded-t-xs transition-all duration-150"
              />
            );
          })}
          <span className="font-mono-tech ml-2 text-[9px] text-[#6D93A8]">
            {isAudioActive ? "MIC ACTIVE" : "AUDIO IDLE"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={immersiveMode}
            onClick={() => setImmersiveMode(!immersiveMode)}
            className={`font-mono-tech inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] hover:border-[#00E5FF] ${
              immersiveMode
                ? "border-[#00E5FF] bg-[#00E5FF]/20 text-[#00E5FF]"
                : "border-[#00E5FF]/35 bg-[#08101C] text-[#9ED6EC]"
            }`}
          >
            <Box className="h-3 w-3" /> {immersiveMode ? "EXIT IMMERSIVE 3D" : "ENTER IMMERSIVE 3D"}
          </button>
          <button
            type="button"
            onClick={() => setWireframeOverlay((v) => !v)}
            className="font-mono-tech inline-flex items-center gap-1 rounded border border-[#00E5FF]/25 bg-[#04070D] px-2 py-0.5 text-[10px] text-[#8DA6B8] hover:text-[#00E5FF]"
          >
            <Eye className="h-3 w-3" /> {wireframeOverlay ? "CHASSIS ON" : "CHASSIS OFF"}
          </button>
        </div>
      </div>

      {/* Main radial core + callout circuit stage */}
      <div className="relative flex w-full max-w-[680px] items-center justify-center">
        {/* Left Circuit Callout Leader Nodes (Ref 06 motif) */}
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

        {/* Center Reactor: Standard SVG Schematic (Default Safe Mode) or Optional Immersive 3D Bust Core */}
        {immersiveMode && !reducedMotion ? (
          <div className="relative w-[300px] sm:w-[340px]">
            <Suspense
              fallback={
                <div className="font-mono-tech flex h-[280px] items-center justify-center text-[11px] text-[#00E5FF]">
                  MOUNTING IMMERSIVE 3D REACTOR...
                </div>
              }
            >
              <LazyAetherCoreScene
                coreState={coreState}
                cpuPercent={cpuPercent}
                audioLevel={isAudioActive ? audioLevel : 0}
                qualityOverride={qualityOverride}
                performanceMode={performanceMode}
                activeModel={activeModel}
                deviceCount={deviceCount}
                sentinelState={sentinelState}
              />
            </Suspense>

            {/* Accessible interactive HUD overlay outside WebGL canvas */}
            <button
              type="button"
              onClick={onToggleListening}
              aria-label="AETHER Core — click to toggle voice command capture"
              className="font-mono-tech mt-1.5 flex w-full items-center justify-between rounded border border-[#00E5FF]/30 bg-[#04070D]/90 px-3 py-1.5 text-[10px] text-[#B7EEFF] hover:border-[#00E5FF]"
            >
              <span style={{ color: palette.primary }}>{palette.label}</span>
              <span className="font-hud text-xs font-bold text-white">CPU {Math.round(cpuPercent)}%</span>
              <span className="truncate max-w-[115px] text-[#8DA6B8]">{activeModel}</span>
            </button>
          </div>
        ) : (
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
            className="relative flex h-[280px] w-[280px] cursor-pointer items-center justify-center focus:outline-none sm:h-[316px] sm:w-[316px]"
          >
            <div
              className="pointer-events-none absolute inset-4 rounded-full blur-2xl transition-colors duration-500"
              style={{ background: `radial-gradient(circle, ${palette.glow} 0%, transparent 72%)` }}
            />

            <svg viewBox="0 0 360 360" className="h-full w-full overflow-visible">
              {/* Schematic Wireframe Synthetic Bust & Hexagonal Telemetry Clusters */}
              {wireframeOverlay && (
                <g opacity="0.28" stroke={palette.primary} strokeWidth="0.9" fill="none">
                  <path d="M150 62 L180 48 L210 62 L214 102 L198 122 L162 122 L146 102 Z" />
                  <path d="M160 80 L175 84 M200 80 L185 84" stroke="#00E5FF" strokeWidth="1.5" />
                  <path d="M162 122 L112 138 L94 184 L118 228 L142 210 L146 270 L214 270 L218 210 L242 228 L266 184 L248 138 L198 122" />
                  <path d="M148 136 L180 156 L212 136" stroke="#FF2A2A" strokeWidth="1" />
                  {/* Upper Hexagonal Motifs */}
                  <polygon points="74,90 86,83 98,90 98,104 86,111 74,104" strokeOpacity="0.65" />
                  <polygon points="98,104 110,97 122,104 122,118 110,125 98,118" strokeOpacity="0.45" />
                  <polygon points="262,90 274,83 286,90 286,104 274,111 262,104" strokeOpacity="0.65" />
                  <polygon points="238,104 250,97 262,104 262,118 250,125 238,118" strokeOpacity="0.45" />
                </g>
              )}

              {/* Outer precision dial ring (Ref 05 & Ref 07) */}
              <g className={reducedMotion ? "origin-center" : "origin-center spin-slow"}>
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

              <g className={reducedMotion ? "origin-center" : "origin-center spin-rev"}>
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

              {/* Radial CPU / Audio Equalizer Ring (honest: calm when idle) */}
              <g>
                {Array.from({ length: eqCount }).map((_, i) => {
                  const angle = (i * 360) / eqCount;
                  const rad = (angle * Math.PI) / 180;
                  const amp = isAudioActive
                    ? 8 + Math.abs(Math.sin(i * 0.9 + audioLevel * 12)) * (14 + audioLevel * 18)
                    : 4 + (cpuPercent / 100) * 12;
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

              {/* Octagonal reticle + Arc Reactor Triangle (Ref 03) */}
              <polygon
                points="180,90 244,116 270,180 244,244 180,270 116,244 90,180 116,116"
                fill="rgba(4,7,13,0.72)"
                stroke={palette.primary}
                strokeOpacity="0.45"
                strokeWidth="1.2"
              />
              <circle cx="180" cy="180" r="72" fill="rgba(0, 229, 255, 0.04)" stroke={palette.primary} strokeWidth="1.8" />
              <polygon points="180,120 232,212 128,212" fill="none" stroke={palette.primary} strokeOpacity="0.6" strokeWidth="1.8" />
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
              <span className="font-mono-tech text-[9px] font-semibold tracking-[0.22em]" style={{ color: palette.primary }}>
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
        )}

        {/* Right Circuit Callout Leader Nodes (Ref 06 motif) */}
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

      {/* Bottom Holographic Volumetric Dais Ring + Task Ticker (Ref 01 & Ref 03) */}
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
