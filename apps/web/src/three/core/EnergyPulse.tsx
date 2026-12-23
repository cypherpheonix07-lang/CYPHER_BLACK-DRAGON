import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PULSE_WAVE_FRAGMENT, PULSE_WAVE_VERTEX } from "./coreShaders";
import type { CoreStateProfile } from "./coreStates";

interface EnergyPulseProps {
  profile: CoreStateProfile;
  pulseKey: number;
  motionEnabled: boolean;
}

export function EnergyPulse({ profile, pulseKey, motionEnabled }: EnergyPulseProps) {
  const lastKeyRef = useRef<number>(pulseKey);
  const progressRef = useRef<number>(0);
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(profile.primaryHex) },
      uOpacity: { value: 0.72 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const targetColor = useMemo(() => new THREE.Color(profile.primaryHex), [profile.primaryHex]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (pulseKey !== lastKeyRef.current) {
      lastKeyRef.current = pulseKey;
      progressRef.current = 0;
    }

    if (motionEnabled) {
      const rate = profile.state === "INITIALISING" || profile.state === "COMPLETED" ? 0.85 : 0.42;
      progressRef.current = (progressRef.current + dt * rate) % 1;
    }

    const mat = matRef.current;
    if (mat) {
      mat.uniforms.uProgress.value = progressRef.current;
      mat.uniforms.uColor.value.lerp(targetColor, dt * 4);
      mat.uniforms.uOpacity.value =
        profile.state === "OFFLINE"
          ? 0.14
          : profile.state === "SPEAKING" || profile.state === "LISTENING"
            ? 0.86
            : 0.62;
    }
  });

  return (
    <mesh position={[0, 0, -0.05]}>
      <planeGeometry args={[4.4, 4.4]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={PULSE_WAVE_VERTEX}
        fragmentShader={PULSE_WAVE_FRAGMENT}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
