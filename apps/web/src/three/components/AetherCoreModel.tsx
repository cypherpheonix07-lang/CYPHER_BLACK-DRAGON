import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CoreVisualState } from "../../types/aether";
import {
  CORE_ENERGY_FRAGMENT,
  CORE_ENERGY_VERTEX,
  HOLO_FLOOR_FRAGMENT,
  HOLO_FLOOR_VERTEX,
} from "../shaders/aetherShaders";

interface AetherCoreModelProps {
  coreState: CoreVisualState;
  cpuPercent: number;
  audioLevel: number;
}

const STATE_HEX: Record<CoreVisualState, [string, string, number]> = {
  OFFLINE: ["#5E7385", "#1F2933", 0.2],
  IDLE: ["#00E5FF", "#005577", 0.7],
  LISTENING: ["#22C55E", "#008855", 1.15],
  PROCESSING: ["#FFB020", "#FF5500", 1.35],
  RESPONDING: ["#00E5FF", "#00AFCB", 1.25],
  EXECUTING: ["#FF5500", "#00E5FF", 1.45],
  WARNING: ["#FFB020", "#FF2A2A", 1.5],
  LOCKED: ["#FF2A2A", "#660000", 1.6],
};

export function AetherCoreModel({ coreState, cpuPercent, audioLevel }: AetherCoreModelProps) {
  const outerRingRef = useRef<THREE.Mesh>(null);
  const midRingRef = useRef<THREE.Mesh>(null);
  const cageRef = useRef<THREE.Mesh>(null);

  const [primaryHex, secondaryHex, baseIntensity] = STATE_HEX[coreState];

  const shaderUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPrimaryColor: { value: new THREE.Color(primaryHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
      uIntensity: { value: baseIntensity },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const floorUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(primaryHex) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const dynamicIntensity = baseIntensity + (cpuPercent / 100) * 0.3 + audioLevel * 0.5;
    shaderUniforms.uTime.value = t;
    shaderUniforms.uPrimaryColor.value.set(primaryHex);
    shaderUniforms.uSecondaryColor.value.set(secondaryHex);
    shaderUniforms.uIntensity.value = dynamicIntensity;

    floorUniforms.uTime.value = t;
    floorUniforms.uColor.value.set(primaryHex);

    const spinRate = coreState === "LOCKED" ? 0.12 : coreState === "PROCESSING" ? 1.1 : 0.35;
    if (outerRingRef.current) {
      outerRingRef.current.rotation.z += delta * spinRate;
      outerRingRef.current.rotation.x = Math.sin(t * 0.6) * 0.16;
    }
    if (midRingRef.current) {
      midRingRef.current.rotation.z -= delta * spinRate * 1.4;
      midRingRef.current.rotation.y = Math.cos(t * 0.5) * 0.22;
    }
    if (cageRef.current) {
      cageRef.current.rotation.y += delta * 0.25;
      cageRef.current.rotation.x += delta * 0.12;
    }
  });

  return (
    <group>
      {/* GLSL Holographic Energy Core */}
      <mesh>
        <icosahedronGeometry args={[0.88, 4]} />
        <shaderMaterial
          vertexShader={CORE_ENERGY_VERTEX}
          fragmentShader={CORE_ENERGY_FRAGMENT}
          uniforms={shaderUniforms}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* PBR Metallic Octagonal / Geodesic Wireframe Cage (Ref 03 & 04) */}
      <mesh ref={cageRef}>
        <octahedronGeometry args={[1.18, 1]} />
        <meshStandardMaterial
          color={primaryHex}
          wireframe
          metalness={0.82}
          roughness={0.2}
          emissive={primaryHex}
          emissiveIntensity={0.45}
        />
      </mesh>

      {/* Segmented Outer Calibrated Torus Rings (Ref 05 & 07) */}
      <mesh ref={outerRingRef}>
        <torusGeometry args={[1.62, 0.032, 16, 72]} />
        <meshStandardMaterial color={primaryHex} metalness={0.9} roughness={0.18} emissive={primaryHex} emissiveIntensity={0.5} />
      </mesh>

      <mesh ref={midRingRef}>
        <torusGeometry args={[1.38, 0.022, 12, 64, Math.PI * 1.55]} />
        <meshStandardMaterial color={secondaryHex} metalness={0.85} roughness={0.25} emissive={secondaryHex} emissiveIntensity={0.6} />
      </mesh>

      {/* Holographic Dais Projection Ring on Floor (Ref 01 & 03) */}
      <mesh position={[0, -1.7, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 4.4]} />
        <shaderMaterial
          vertexShader={HOLO_FLOOR_VERTEX}
          fragmentShader={HOLO_FLOOR_FRAGMENT}
          uniforms={floorUniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}
