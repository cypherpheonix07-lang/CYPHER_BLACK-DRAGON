import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { QualityTier } from "../../styles/tokens";
import { AdaptiveCanvas } from "../shared/AdaptiveCanvas";
import { EnvironmentLighting } from "../shared/EnvironmentLighting";
import { useThemeColors } from "../shared/useThemeColors";

interface InteractiveDataGlobeProps {
  downloadKbps: number;
  uploadKbps: number;
  connectedCount: number;
  qualityOverride?: QualityTier | "AUTO";
  performanceMode?: boolean;
}

function GlobeMesh({
  downloadKbps,
  uploadKbps,
  connectedCount,
  accent,
  ai,
  ok,
  muted,
}: {
  downloadKbps: number;
  uploadKbps: number;
  connectedCount: number;
  accent: string;
  ai: string;
  ok: string;
  muted: string;
}) {
  const globeRef = useRef<THREE.Mesh>(null);
  const orbitARef = useRef<THREE.Mesh>(null);
  const orbitBRef = useRef<THREE.Mesh>(null);

  const activityFactor = Math.min(2.5, 0.35 + (downloadKbps + uploadKbps) / 1800);

  useFrame((_, delta) => {
    if (globeRef.current) globeRef.current.rotation.y += delta * 0.25 * activityFactor;
    if (orbitARef.current) orbitARef.current.rotation.z += delta * 0.4 * activityFactor;
    if (orbitBRef.current) orbitBRef.current.rotation.z -= delta * 0.3 * activityFactor;
  });

  const linkNodes = Math.max(1, Math.min(8, connectedCount || 1));

  return (
    <group>
      <mesh ref={globeRef}>
        <sphereGeometry args={[1.05, 20, 14]} />
        <meshStandardMaterial color={accent} wireframe transparent opacity={0.58} emissive={accent} emissiveIntensity={0.35} />
      </mesh>
      <mesh ref={orbitARef} rotation={[Math.PI * 0.36, 0.25, 0]}>
        <torusGeometry args={[1.38, 0.014, 8, 64]} />
        <meshBasicMaterial color={accent} transparent opacity={0.5} />
      </mesh>
      <mesh ref={orbitBRef} rotation={[-Math.PI * 0.28, -0.4, 0]}>
        <torusGeometry args={[1.54, 0.012, 8, 64]} />
        <meshBasicMaterial color={ai} transparent opacity={0.42} />
      </mesh>
      {Array.from({ length: linkNodes }).map((_, i) => {
        const phi = (i / linkNodes) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(phi) * 1.38, Math.sin(phi) * 0.45, Math.sin(phi) * 1.25]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshBasicMaterial color={connectedCount > 0 ? ok : muted} />
          </mesh>
        );
      })}
    </group>
  );
}

export function InteractiveDataGlobe({
  downloadKbps,
  uploadKbps,
  connectedCount,
  qualityOverride = "AUTO",
  performanceMode = false,
}: InteractiveDataGlobeProps) {
  const theme = useThemeColors();
  return (
    <AdaptiveCanvas
      title="GLOBAL TELEMETRY & CONNECTIVITY GLOBE"
      heightClass="h-[220px]"
      cameraPosition={[0, 0.25, 4.2]}
      qualityOverride={qualityOverride}
      performanceMode={performanceMode}
      accentColor={theme.accent}
      fallbackContent={
        <div className="font-mono-tech text-[11px]" style={{ color: theme.accent }}>
          DL {Math.round(downloadKbps)} KB/s · UL {Math.round(uploadKbps)} KB/s · {connectedCount} LINKS
        </div>
      }
    >
      <EnvironmentLighting primaryColor={theme.accent} />
      <GlobeMesh
        downloadKbps={downloadKbps}
        uploadKbps={uploadKbps}
        connectedCount={connectedCount}
        accent={theme.accent}
        ai={theme.ai}
        ok={theme.ok}
        muted={theme.textMuted}
      />
    </AdaptiveCanvas>
  );
}
