import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { QualityTier } from "../../styles/tokens";
import { AdaptiveCanvas } from "../shared/AdaptiveCanvas";
import { EnvironmentLighting } from "../shared/EnvironmentLighting";
import { useThemeColors } from "../shared/useThemeColors";

interface SystemTelemetrySceneProps {
  perCore: number[];
  ramPercent: number;
  qualityOverride?: QualityTier | "AUTO";
  performanceMode?: boolean;
}

function TelemetryColumns({
  perCore,
  ramPercent,
  accent,
  warn,
  crit,
}: {
  perCore: number[];
  ramPercent: number;
  accent: string;
  warn: string;
  crit: string;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const cores = perCore.length > 0 ? perCore.slice(0, 16) : [0, 0, 0, 0];

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.14;
    }
  });

  const ramHeight = Math.max(0.18, (ramPercent / 100) * 1.9);

  return (
    <group ref={groupRef} position={[0, -0.75, 0]}>
      {/* Central Memory Pillar */}
      <mesh position={[0, ramHeight / 2, 0]}>
        <cylinderGeometry args={[0.28, 0.34, ramHeight, 16]} />
        <meshStandardMaterial
          color={ramPercent > 85 ? crit : warn}
          emissive={ramPercent > 85 ? crit : warn}
          emissiveIntensity={0.4}
          transparent
          opacity={0.85}
        />
      </mesh>
      {/* Radial Per-Core CPU Pillars */}
      {cores.map((pct, i) => {
        const angle = (i / cores.length) * Math.PI * 2;
        const radius = 1.4;
        const h = Math.max(0.12, (pct / 100) * 1.75);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const color = pct > 80 ? crit : pct > 55 ? warn : accent;
        return (
          <mesh key={i} position={[x, h / 2, z]}>
            <boxGeometry args={[0.2, h, 0.2]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.38} />
          </mesh>
        );
      })}
    </group>
  );
}

export function SystemTelemetryScene({
  perCore,
  ramPercent,
  qualityOverride = "AUTO",
  performanceMode = false,
}: SystemTelemetrySceneProps) {
  const theme = useThemeColors();
  return (
    <AdaptiveCanvas
      title="3D COMPUTE & MEMORY TOPOLOGY"
      heightClass="h-[200px]"
      cameraPosition={[0, 1.5, 4.35]}
      qualityOverride={qualityOverride}
      performanceMode={performanceMode}
      accentColor={theme.accent}
      fallbackContent={
        <div className="font-mono-tech text-[11px]" style={{ color: theme.accent }}>
          {perCore.length} CORES · RAM {Math.round(ramPercent)}%
        </div>
      }
    >
      <EnvironmentLighting primaryColor={theme.accent} />
      <TelemetryColumns
        perCore={perCore}
        ramPercent={ramPercent}
        accent={theme.accent}
        warn={theme.warn}
        crit={theme.crit}
      />
    </AdaptiveCanvas>
  );
}
