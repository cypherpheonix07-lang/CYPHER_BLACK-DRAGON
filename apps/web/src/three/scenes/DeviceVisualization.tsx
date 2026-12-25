import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { QualityTier } from "../../styles/tokens";
import { AdaptiveCanvas } from "../shared/AdaptiveCanvas";
import { EnvironmentLighting } from "../shared/EnvironmentLighting";
import { useThemeColors } from "../shared/useThemeColors";

export interface SpatialDeviceNode {
  id: string;
  name: string;
  category: string;
  is_online: boolean;
  is_simulated: boolean;
}

interface DeviceVisualizationProps {
  devices: SpatialDeviceNode[];
  selectedDeviceId?: string | null;
  qualityOverride?: QualityTier | "AUTO";
  performanceMode?: boolean;
}

function DeviceClusterMesh({
  devices,
  selectedDeviceId,
  accent,
  warn,
  muted,
}: {
  devices: SpatialDeviceNode[];
  selectedDeviceId?: string | null;
  accent: string;
  warn: string;
  muted: string;
}) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.2;
    }
  });

  const nodes = devices.slice(0, 12);

  return (
    <group ref={groupRef}>
      <mesh>
        <octahedronGeometry args={[0.38, 1]} />
        <meshStandardMaterial color={accent} wireframe emissive={accent} emissiveIntensity={0.4} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.55, 0.015, 10, 64]} />
        <meshBasicMaterial color={accent} transparent opacity={0.35} />
      </mesh>
      {nodes.map((dev, idx) => {
        const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2;
        const radius = 1.55;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const isSelected = dev.id === selectedDeviceId;
        const color = dev.is_online ? (dev.is_simulated ? warn : accent) : muted;
        return (
          <group key={dev.id} position={[x, isSelected ? 0.25 : 0, z]}>
            <mesh>
              <boxGeometry args={[isSelected ? 0.34 : 0.24, isSelected ? 0.34 : 0.24, isSelected ? 0.34 : 0.24]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={dev.is_online ? 0.55 : 0.12}
                metalness={0.5}
                roughness={0.3}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export function DeviceVisualization({
  devices,
  selectedDeviceId = null,
  qualityOverride = "AUTO",
  performanceMode = false,
}: DeviceVisualizationProps) {
  const theme = useThemeColors();
  const onlineCount = devices.filter((d) => d.is_online).length;

  return (
    <AdaptiveCanvas
      title="SPATIAL DEVICE MESH"
      heightClass="h-[190px]"
      cameraPosition={[0, 1.55, 4.1]}
      qualityOverride={qualityOverride}
      performanceMode={performanceMode}
      accentColor={theme.accent}
      fallbackContent={
        <div className="font-mono-tech text-[11px]" style={{ color: theme.accent }}>
          {devices.length} REGISTERED · {onlineCount} ONLINE
        </div>
      }
    >
      <EnvironmentLighting primaryColor={theme.accent} />
      <DeviceClusterMesh
        devices={devices}
        selectedDeviceId={selectedDeviceId}
        accent={theme.accent}
        warn={theme.warn}
        muted={theme.textMuted}
      />
    </AdaptiveCanvas>
  );
}
