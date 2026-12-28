import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { QualityTier } from "../../styles/tokens";
import { AdaptiveCanvas } from "../shared/AdaptiveCanvas";
import { EnvironmentLighting } from "../shared/EnvironmentLighting";
import { useThemeColors } from "../shared/useThemeColors";

export interface NeuralNodeInfo {
  slug: string;
  health_status: string;
  is_active?: boolean;
}

interface NeuralNetworkSceneProps {
  providers: NeuralNodeInfo[];
  activeAgent?: string;
  qualityOverride?: QualityTier | "AUTO";
  performanceMode?: boolean;
}

function NeuralMesh({
  providers,
  accent,
  ai,
  ok,
  muted,
}: {
  providers: NeuralNodeInfo[];
  accent: string;
  ai: string;
  ok: string;
  muted: string;
}) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.22;
    }
  });

  const nodes = providers.length > 0 ? providers.slice(0, 8) : [{ slug: "local_offline", health_status: "ready" }];

  return (
    <group ref={groupRef}>
      <mesh>
        <icosahedronGeometry args={[0.42, 1]} />
        <meshStandardMaterial color={ai} wireframe emissive={ai} emissiveIntensity={0.5} />
      </mesh>
      {nodes.map((node, idx) => {
        const angle = (idx / nodes.length) * Math.PI * 2;
        const r = 1.45;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle * 2) * 0.35;
        const z = Math.sin(angle) * r;
        const ready = node.health_status === "ready" || node.health_status === "configured";
        const color = node.is_active ? ok : ready ? accent : muted;
        return (
          <group key={node.slug}>
            <mesh position={[x, y, z]}>
              <octahedronGeometry args={[node.is_active ? 0.24 : 0.17, 0]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={ready ? 0.5 : 0.15} />
            </mesh>
            <mesh position={[x / 2, y / 2, z / 2]}>
              <sphereGeometry args={[0.035, 8, 8]} />
              <meshBasicMaterial color={color} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export function NeuralNetworkScene({
  providers,
  activeAgent = "ORCHESTRATOR",
  qualityOverride = "AUTO",
  performanceMode = false,
}: NeuralNetworkSceneProps) {
  const theme = useThemeColors();
  return (
    <AdaptiveCanvas
      title="NEURAL PROVIDER & AGENT MESH"
      heightClass="h-[190px]"
      cameraPosition={[0, 0.8, 4.1]}
      qualityOverride={qualityOverride}
      performanceMode={performanceMode}
      accentColor={theme.ai}
      fallbackContent={
        <div className="font-mono-tech text-[11px]" style={{ color: theme.accent }}>
          {activeAgent} · {providers.length} PROVIDERS
        </div>
      }
    >
      <EnvironmentLighting primaryColor={theme.ai} />
      <NeuralMesh providers={providers} accent={theme.accent} ai={theme.ai} ok={theme.ok} muted={theme.textMuted} />
    </AdaptiveCanvas>
  );
}
