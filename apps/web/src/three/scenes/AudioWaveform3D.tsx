import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { AdaptiveCanvas } from "../shared/AdaptiveCanvas";
import { EnvironmentLighting } from "../shared/EnvironmentLighting";

interface AudioWaveform3DProps {
  bars: number[];
  isActive: boolean;
  performanceMode?: boolean;
}

function BarsMesh({ bars, isActive }: { bars: number[]; isActive: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const count = Math.min(32, bars.length || 32);

  useFrame((_, delta) => {
    if (groupRef.current && isActive) {
      groupRef.current.rotation.y += delta * 0.18;
    }
  });

  return (
    <group ref={groupRef} position={[0, -0.45, 0]}>
      {Array.from({ length: count }).map((_, i) => {
        const val = isActive ? Math.max(0.08, (bars[i] || 6) / 48) : 0.08;
        const x = (i - count / 2) * 0.16;
        return (
          <mesh key={i} position={[x, val / 2, 0]} scale={[1, val, 1]}>
            <boxGeometry args={[0.1, 1, 0.1]} />
            <meshStandardMaterial
              color={isActive ? (i % 4 === 0 ? "#FFB020" : "#00E5FF") : "#1F3B4D"}
              emissive={isActive ? "#00E5FF" : "#000000"}
              emissiveIntensity={isActive ? 0.45 : 0}
            />
          </mesh>
        );
      })}
    </group>
  );
}

export function AudioWaveform3D({ bars, isActive, performanceMode = false }: AudioWaveform3DProps) {
  return (
    <AdaptiveCanvas
      title="3D VOICE SPECTRUM"
      heightClass="h-[150px]"
      cameraPosition={[0, 0.7, 4.4]}
      performanceMode={performanceMode}
      fallbackContent={
        <span className="font-mono-tech text-[10px] text-[#8DA6B8]">
          {isActive ? "MICROPHONE SPECTRUM ACTIVE" : "MICROPHONE IDLE"}
        </span>
      }
    >
      <EnvironmentLighting />
      <BarsMesh bars={bars} isActive={isActive} />
    </AdaptiveCanvas>
  );
}
