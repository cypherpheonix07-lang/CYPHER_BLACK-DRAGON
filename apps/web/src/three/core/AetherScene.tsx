import { useEffect, useId, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import * as THREE from "three";
import { AETHER_TOKENS, type QualityTier } from "../../styles/tokens";
import { detectGraphicsCapabilities, resolveQualityTier } from "../gpuDetect";
import { ModelLoadingBoundary } from "../shared/ModelLoadingBoundary";
import { useThemeColors } from "../shared/useThemeColors";
import { AetherCore } from "./AetherCore";
import { CoreLighting } from "./CoreLighting";
import { EnergyPulse } from "./EnergyPulse";
import { OrbitalSystem } from "./OrbitalSystem";
import { ParticleField } from "./ParticleField";
import { CORE_STATE_PROFILES, type AetherCoreState, type CoreStateProfile } from "./coreStates";

export interface AetherSceneProps {
  coreState: AetherCoreState;
  audioLevel?: number;
  reducedMotion?: boolean;
  performanceMode?: boolean;
  qualityOverride?: QualityTier | "AUTO";
  bootPhase?: number; // 0..1 assembly progress during welcome sequence
  pulseKey?: number;
  interactive?: boolean;
  className?: string;
  showTierBadge?: boolean;
}

function SceneRig({
  profile,
  audioLevelRef,
  particleCount,
  motionEnabled,
  enableBloom,
  bootPhaseRef,
  pulseKey,
  pointerRef,
}: {
  profile: CoreStateProfile;
  audioLevelRef: React.MutableRefObject<number>;
  particleCount: number;
  motionEnabled: boolean;
  enableBloom: boolean;
  bootPhaseRef: React.MutableRefObject<number>;
  pulseKey: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const rigRef = useRef<THREE.Group>(null);
  const assemblyRef = useRef<number>(1);
  const initializedRef = useRef<boolean>(false);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!initializedRef.current) {
      assemblyRef.current = bootPhaseRef.current;
      initializedRef.current = true;
    } else {
      assemblyRef.current = THREE.MathUtils.lerp(assemblyRef.current, bootPhaseRef.current, dt * 4.2);
    }

    if (rigRef.current && motionEnabled) {
      const targetRotY = pointerRef.current.x * 0.24;
      const targetRotX = -pointerRef.current.y * 0.16;
      rigRef.current.rotation.y = THREE.MathUtils.lerp(rigRef.current.rotation.y, targetRotY, dt * 3.5);
      rigRef.current.rotation.x = THREE.MathUtils.lerp(rigRef.current.rotation.x, targetRotX, dt * 3.5);
    }
  });

  return (
    <>
      <CoreLighting profile={profile} audioLevelRef={audioLevelRef} />
      <group ref={rigRef}>
        <OrbitalSystem
          profile={profile}
          motionEnabled={motionEnabled}
          assemblyRef={assemblyRef}
          audioLevelRef={audioLevelRef}
        />
        <AetherCore
          profile={profile}
          audioLevelRef={audioLevelRef}
          motionEnabled={motionEnabled}
          assemblyRef={assemblyRef}
        />
        <ParticleField
          count={particleCount}
          profile={profile}
          motionEnabled={motionEnabled}
          assemblyRef={assemblyRef}
          audioLevelRef={audioLevelRef}
        />
        <EnergyPulse profile={profile} pulseKey={pulseKey} motionEnabled={motionEnabled} />
      </group>
      {enableBloom && (
        <EffectComposer multisampling={0}>
          <Bloom
            mipmapBlur
            luminanceThreshold={1}
            intensity={profile.bloomIntensity * 0.6}
            radius={0.55}
          />
        </EffectComposer>
      )}
    </>
  );
}

/** High-precision SVG holographic core used when WebGL is unavailable, paused, or in reduced-motion mode. */
function HolographicFallbackCore({
  profile,
  reducedMotion,
  subtitle,
  onRetry3D,
}: {
  profile: CoreStateProfile;
  reducedMotion: boolean;
  subtitle?: string;
  onRetry3D?: () => void;
}) {
  const glowId = useId();
  const color = profile.primaryHex;
  const ticks = Array.from({ length: 36 }, (_, i) => i);

  return (
    <div
      role="img"
      aria-label={`AETHER AI Core — ${profile.label}`}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden"
    >
      <svg
        viewBox="0 0 360 360"
        className="h-full max-h-[380px] w-full max-w-[380px]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={profile.accentHex} stopOpacity="0.88" />
            <stop offset="28%" stopColor={color} stopOpacity="0.48" />
            <stop offset="68%" stopColor={profile.secondaryHex} stopOpacity="0.16" />
            <stop offset="100%" stopColor="#03060A" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="180" cy="180" r="150" fill={`url(#${glowId})`} />

        {/* Outer calibration ring */}
        <g className={reducedMotion ? "" : "aether-spin-slow"} style={{ transformOrigin: "180px 180px" }}>
          <circle cx="180" cy="180" r="144" fill="none" stroke={color} strokeOpacity="0.3" strokeWidth="1" strokeDasharray="8 6" />
          {ticks.map((i) => {
            const rad = (i * 10 * Math.PI) / 180;
            const r1 = i % 3 === 0 ? 128 : 134;
            const r2 = 140;
            return (
              <line
                key={i}
                x1={180 + Math.cos(rad) * r1}
                y1={180 + Math.sin(rad) * r1}
                x2={180 + Math.cos(rad) * r2}
                y2={180 + Math.sin(rad) * r2}
                stroke={i % 3 === 0 ? profile.accentHex : color}
                strokeOpacity={i % 3 === 0 ? "0.75" : "0.35"}
                strokeWidth={i % 3 === 0 ? "1.6" : "0.9"}
              />
            );
          })}
        </g>

        {/* Inner counter-rotating ring */}
        <g className={reducedMotion ? "" : "aether-spin-rev"} style={{ transformOrigin: "180px 180px" }}>
          <circle cx="180" cy="180" r="108" fill="none" stroke={color} strokeOpacity="0.55" strokeWidth="1.2" strokeDasharray="42 18 14 14" />
          <circle cx="180" cy="180" r="88" fill="none" stroke={profile.accentHex} strokeOpacity="0.4" strokeWidth="0.9" strokeDasharray="4 6" />
        </g>

        {/* Geometric diamond core */}
        <polygon points="180,126 226,180 180,234 134,180" fill={color} fillOpacity="0.1" stroke={color} strokeOpacity="0.85" strokeWidth="1.2" />
        <circle cx="180" cy="180" r="36" fill={color} fillOpacity="0.2" stroke={profile.accentHex} strokeWidth="1.2" />
        <circle cx="180" cy="180" r="14" fill={profile.accentHex} />
      </svg>
      {subtitle && (
        <div className="aether-mono absolute bottom-2 flex items-center gap-2 text-[9px] tracking-[0.16em]" style={{ color: "var(--os-text-muted)" }}>
          <span>{subtitle}</span>
          {onRetry3D && (
            <button
              type="button"
              onClick={onRetry3D}
              className="aether-os-focus border px-1.5 py-0.5 text-[8px] transition hover:opacity-100"
              style={{
                borderColor: "rgb(var(--os-accent-rgb) / 0.45)",
                color: "rgb(var(--os-accent-rgb))",
              }}
            >
              RETRY 3D
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function AetherScene({
  coreState,
  audioLevel = 0,
  reducedMotion = false,
  performanceMode = false,
  qualityOverride = "AUTO",
  bootPhase = 1,
  pulseKey = 0,
  interactive = true,
  className = "h-full w-full",
  showTierBadge = false,
}: AetherSceneProps) {
  const [caps, setCaps] = useState(() => detectGraphicsCapabilities());
  const [contextLost, setContextLost] = useState(false);
  const [pageVisible, setPageVisible] = useState(
    () => (typeof document === "undefined" ? true : document.visibilityState === "visible")
  );
  const audioLevelRef = useRef(audioLevel);
  const bootPhaseRef = useRef(bootPhase);
  const pointerRef = useRef({ x: 0, y: 0 });
  const canvasCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      canvasCleanupRef.current?.();
      canvasCleanupRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioLevelRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    bootPhaseRef.current = bootPhase;
  }, [bootPhase]);

  useEffect(() => {
    const onResize = () => setCaps(detectGraphicsCapabilities());
    const onVisibility = () => setPageVisible(document.visibilityState === "visible");
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const theme = useThemeColors();
  const baseProfile = CORE_STATE_PROFILES[coreState] ?? CORE_STATE_PROFILES.IDLE;
  const profile: CoreStateProfile =
    baseProfile.state === "PROCESSING" ||
    baseProfile.state === "THINKING" ||
    baseProfile.state === "SPEAKING" ||
    baseProfile.state === "EXECUTING"
      ? { ...baseProfile, primaryHex: theme.ai, accentHex: theme.textPrimary, secondaryHex: theme.elevated }
      : baseProfile.state === "COMPLETED"
        ? { ...baseProfile, primaryHex: theme.ok, accentHex: theme.textPrimary, secondaryHex: theme.elevated }
        : baseProfile.state === "ERROR"
          ? { ...baseProfile, primaryHex: theme.crit, accentHex: theme.textPrimary, secondaryHex: theme.elevated }
          : baseProfile.state === "OFFLINE"
            ? { ...baseProfile, primaryHex: theme.textMuted, accentHex: theme.textSecondary, secondaryHex: theme.surface }
            : { ...baseProfile, primaryHex: theme.accent, accentHex: theme.textPrimary, secondaryHex: theme.elevated };
  const tier = resolveQualityTier(caps, qualityOverride, performanceMode || reducedMotion);
  const motionEnabled = !reducedMotion && !performanceMode && pageVisible;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !motionEnabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerRef.current.x = Math.max(-1, Math.min(1, nx));
    pointerRef.current.y = Math.max(-1, Math.min(1, ny));
  };

  const handlePointerLeave = () => {
    pointerRef.current.x = 0;
    pointerRef.current.y = 0;
  };

  if (tier === "FALLBACK" || contextLost) {
    return (
      <div className={className}>
        <HolographicFallbackCore
          profile={profile}
          reducedMotion={reducedMotion || performanceMode}
          onRetry3D={contextLost ? () => setContextLost(false) : undefined}
          subtitle={
            contextLost
              ? "WEBGL CONTEXT LOST · 2D HOLOGRAPHIC FALLBACK"
              : performanceMode
                ? "LOW-POWER MODE · 2D CORE"
                : reducedMotion
                  ? "REDUCED MOTION · STATIC CORE"
                  : undefined
          }
        />
      </div>
    );
  }

  const budget = AETHER_TOKENS.sceneBudgets[tier];
  const particleCount = tier === "HIGH" ? 220 : tier === "BALANCED" ? 130 : 60;
  const enableBloom = tier === "HIGH" || tier === "BALANCED";

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <ModelLoadingBoundary fallbackTitle="AETHER CORE" accentColor={profile.primaryHex}>
        <Canvas
          flat
          dpr={budget.dpr}
          camera={{ position: [0, 0, 4.9], fov: 42 }}
          frameloop={pageVisible ? "always" : "demand"}
          gl={{
            antialias: tier !== "LOW",
            alpha: true,
            powerPreference: "high-performance",
          }}
          onCreated={({ gl }) => {
            canvasCleanupRef.current?.();
            const canvas = gl.domElement;
            const onLost = (ev: Event) => {
              ev.preventDefault();
              setContextLost(true);
            };
            const onRestored = () => {
              setContextLost(false);
            };
            canvas.addEventListener("webglcontextlost", onLost);
            canvas.addEventListener("webglcontextrestored", onRestored);
            canvasCleanupRef.current = () => {
              canvas.removeEventListener("webglcontextlost", onLost);
              canvas.removeEventListener("webglcontextrestored", onRestored);
            };
          }}
        >
          <SceneRig
            profile={profile}
            audioLevelRef={audioLevelRef}
            particleCount={particleCount}
            motionEnabled={motionEnabled}
            enableBloom={enableBloom}
            bootPhaseRef={bootPhaseRef}
            pulseKey={pulseKey}
            pointerRef={pointerRef}
          />
        </Canvas>
      </ModelLoadingBoundary>

      {showTierBadge && (
        <span
          className="aether-mono pointer-events-none absolute right-2 bottom-2 border px-1.5 py-0.5 text-[9px] tracking-[0.12em]"
          style={{
            borderColor: "rgb(var(--os-border-rgb) / 0.25)",
            backgroundColor: "rgb(3 6 10 / 0.78)",
            color: "var(--os-text-muted)",
          }}
        >
          WEBGL · {tier}
        </span>
      )}
    </div>
  );
}
