import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { QualityTier } from "../../styles/tokens";
import { AdaptiveCanvas } from "../shared/AdaptiveCanvas";
import { EnvironmentLighting } from "../shared/EnvironmentLighting";
import { useThemeColors } from "../shared/useThemeColors";

function SentinelPerimeter({
  stateName,
  remainingGrace,
  accent,
  warn,
  crit,
}: {
  stateName: string;
  remainingGrace: number;
  accent: string;
  warn: string;
  crit: string;
}) {
  const sweepRef = useRef<THREE.Mesh>(null);
  const shieldRef = useRef<THREE.Mesh>(null);

  const isAlert = stateName === "GRACE_PERIOD" || stateName === "LOCKED" || stateName === "UNKNOWN_FACE" || stateName === "SECURITY_ALERT";
  const color = stateName === "LOCKED" || stateName === "SECURITY_ALERT" ? crit : isAlert ? warn : accent;

  useFrame((_, delta) => {
    if (sweepRef.current) sweepRef.current.rotation.z -= delta * (isAlert ? 2.4 : 0.85);
    if (shieldRef.current) shieldRef.current.rotation.y += delta * 0.35;
  });

  const radiusScale = stateName === "GRACE_PERIOD" ? Math.max(0.45, remainingGrace / 8) : 1;

  return (
    <group>
      <mesh ref={shieldRef} scale={[radiusScale, radiusScale, radiusScale]}>
        <icosahedronGeometry args={[0.85, 1]} />
        <meshStandardMaterial color={color} wireframe emissive={color} emissiveIntensity={0.45} />
      </mesh>
      <mesh ref={sweepRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.85, 0]}>
        <ringGeometry args={[1.2, 1.45, 48, 1, 0, Math.PI * 0.45]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} transparent opacity={0.65} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.86, 0]}>
        <ringGeometry args={[1.44, 1.48, 64]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} transparent opacity={0.35} />
      </mesh>
    </group>
  );
}

export function SecurityVisualization({
  sentinelState,
  remainingGrace,
  qualityOverride = "AUTO",
  performanceMode = false,
}: {
  sentinelState: string;
  remainingGrace: number;
  qualityOverride?: QualityTier | "AUTO";
  performanceMode?: boolean;
}) {
  const theme = useThemeColors();
  const primary = sentinelState === "LOCKED" ? theme.crit : theme.accent;
  return (
    <AdaptiveCanvas
      title="SENTINEL PERIMETER 3D"
      heightClass="h-[190px]"
      cameraPosition={[0, 1.4, 3.6]}
      qualityOverride={qualityOverride}
      performanceMode={performanceMode}
      accentColor={primary}
      fallbackContent={<span className="font-mono-tech text-xs" style={{ color: primary }}>{sentinelState}</span>}
    >
      <EnvironmentLighting primaryColor={primary} />
      <SentinelPerimeter stateName={sentinelState} remainingGrace={remainingGrace} accent={theme.accent} warn={theme.warn} crit={theme.crit} />
    </AdaptiveCanvas>
  );
}
