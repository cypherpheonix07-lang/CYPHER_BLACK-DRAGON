import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CoreStateProfile } from "./coreStates";

interface CoreLightingProps {
  profile: CoreStateProfile;
  audioLevelRef: React.MutableRefObject<number>;
}

export function CoreLighting({ profile, audioLevelRef }: CoreLightingProps) {
  const coreLightRef = useRef<THREE.PointLight>(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (coreLightRef.current) {
      const target = profile.coreIntensity * 2.2 + audioLevelRef.current * 1.4;
      coreLightRef.current.intensity = THREE.MathUtils.lerp(
        coreLightRef.current.intensity,
        target,
        dt * 6
      );
    }
  });

  return (
    <>
      <ambientLight intensity={0.48} color="#8BA6BA" />
      <directionalLight position={[4, 5, 6]} intensity={1.3} color="#EAF3FA" />
      <directionalLight position={[-5, -2, -4]} intensity={0.6} color="#1B5A7A" />
      <pointLight
        ref={coreLightRef}
        position={[0, 0, 1.2]}
        intensity={2.2}
        distance={10}
        color={profile.primaryHex}
      />
      <pointLight
        position={[3, -2, 2.5]}
        intensity={0.85}
        distance={8}
        color="#A6C2D6"
      />
    </>
  );
}
