import { useRef } from "react";
import { Sparkles } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CoreVisualState } from "../../types/aether";
import { AdaptiveCanvas } from "./AdaptiveCanvas";

function ReactorAssembly({
  motionEnabled,
  coreState,
}: {
  motionEnabled: boolean;
  coreState: CoreVisualState;
}) {
  const assemblyRef = useRef<THREE.Group>(null);
  const innerRingRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const isAlert = coreState === "WARNING" || coreState === "LOCKED";
  const coreTone = isAlert ? "#D66A4A" : "#E7A45C";

  useFrame(({ clock }, delta) => {
    if (!motionEnabled) return;
    if (assemblyRef.current) {
      assemblyRef.current.rotation.y += delta * 0.105;
      assemblyRef.current.rotation.x = Math.sin(clock.elapsedTime * 0.18) * 0.045;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z -= delta * 0.17;
      innerRingRef.current.rotation.x = 0.22 + Math.sin(clock.elapsedTime * 0.24) * 0.035;
    }
    if (coreRef.current) {
      const pulse = 1 + Math.sin(clock.elapsedTime * (isAlert ? 3.4 : 1.8)) * (isAlert ? 0.055 : 0.025);
      coreRef.current.scale.setScalar(pulse);
    }
  });

  return (
    <>
      <ambientLight intensity={0.72} color="#D7C4AC" />
      <directionalLight position={[4, 5, 5]} intensity={1.25} color="#F4E5D0" />
      <pointLight position={[-2.5, 1.5, 2.5]} intensity={2.1} distance={9} color={coreTone} />
      <pointLight position={[2.6, -1.8, -2]} intensity={1.2} distance={8} color="#A9653C" />

      <group ref={assemblyRef}>
        <mesh>
          <torusGeometry args={[1.48, 0.018, 10, 180]} />
          <meshStandardMaterial color="#9B7554" metalness={0.92} roughness={0.28} emissive="#7B4B2D" emissiveIntensity={0.18} />
        </mesh>
        <mesh rotation={[Math.PI / 2.4, 0.18, 0.1]}>
          <torusGeometry args={[1.22, 0.026, 12, 160]} />
          <meshStandardMaterial color="#C5A27D" metalness={0.96} roughness={0.22} emissive="#B87842" emissiveIntensity={0.32} />
        </mesh>
        <mesh rotation={[0.42, 0.72, 0.2]}>
          <torusGeometry args={[0.96, 0.018, 10, 140]} />
          <meshStandardMaterial color="#A9A196" metalness={0.98} roughness={0.2} emissive="#9A653B" emissiveIntensity={0.22} />
        </mesh>

        {Array.from({ length: 32 }, (_, index) => {
          const angle = (index / 32) * Math.PI * 2;
          const radius = 1.55;
          return (
            <mesh key={index} position={[Math.cos(angle) * radius, Math.sin(angle) * radius, 0]} rotation={[0, 0, -angle]}>
              <boxGeometry args={[0.045, index % 4 === 0 ? 0.16 : 0.09, 0.035]} />
              <meshStandardMaterial color={index % 4 === 0 ? "#D8B18A" : "#6E6257"} metalness={0.94} roughness={0.27} />
            </mesh>
          );
        })}

        <group ref={innerRingRef}>
          <mesh rotation={[Math.PI / 2, 0.1, 0]}>
            <torusGeometry args={[0.76, 0.034, 12, 128]} />
            <meshStandardMaterial color="#D7B48C" metalness={0.98} roughness={0.19} emissive="#C47D43" emissiveIntensity={0.55} />
          </mesh>
          <mesh rotation={[0.35, 0, Math.PI / 2]}>
            <torusGeometry args={[0.59, 0.014, 10, 120]} />
            <meshStandardMaterial color="#9A7658" metalness={0.95} roughness={0.23} />
          </mesh>
          {Array.from({ length: 12 }, (_, index) => {
            const angle = (index / 12) * Math.PI * 2;
            return (
              <mesh key={index} position={[Math.cos(angle) * 0.88, Math.sin(angle) * 0.88, 0.02]}>
                <octahedronGeometry args={[0.055, 0]} />
                <meshStandardMaterial color="#E5A45D" emissive="#B66B37" emissiveIntensity={0.5} metalness={0.8} roughness={0.25} />
              </mesh>
            );
          })}
        </group>

        <mesh ref={coreRef}>
          <icosahedronGeometry args={[0.49, 2]} />
          <meshPhysicalMaterial color="#D8B88F" metalness={0.78} roughness={0.2} clearcoat={1} clearcoatRoughness={0.14} emissive={coreTone} emissiveIntensity={0.7} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.265, 32, 32]} />
          <meshBasicMaterial color="#FFE3B8" />
        </mesh>

        {Array.from({ length: 6 }, (_, index) => {
          const angle = (index / 6) * Math.PI * 2;
          return (
            <group key={index} position={[Math.cos(angle) * 1.1, Math.sin(angle) * 1.1, 0.14]}>
              <mesh>
                <octahedronGeometry args={[0.105, 0]} />
                <meshStandardMaterial color="#B88355" metalness={0.92} roughness={0.24} emissive="#87502E" emissiveIntensity={0.3} />
              </mesh>
              <mesh position={[0, 0, 0.12]}>
                <sphereGeometry args={[0.035, 12, 12]} />
                <meshBasicMaterial color="#FFE1B4" />
              </mesh>
            </group>
          );
        })}
      </group>

      <Sparkles count={72} scale={[4.6, 3.8, 3.2]} size={1.35} speed={0.12} opacity={0.56} color="#DFA05F" />
    </>
  );
}

export function AetherCoreReactor({
  coreState,
  reducedMotion = false,
  performanceMode = false,
}: {
  coreState: CoreVisualState;
  reducedMotion?: boolean;
  performanceMode?: boolean;
}) {
  return (
    <AdaptiveCanvas
      title="AETHER COGNITIVE REACTOR"
      heightClass="h-full min-h-[300px]"
      cameraPosition={[0, 0, 4.7]}
      fov={40}
      performanceMode={performanceMode}
      accentColor="#E2A05C"
      fallbackContent={<div className="font-mono-tech text-[10px] tracking-[0.18em] text-[#E2A05C]">REACTOR GEOMETRY / 2D FALLBACK</div>}
    >
      <ReactorAssembly motionEnabled={!reducedMotion && !performanceMode} coreState={coreState} />
    </AdaptiveCanvas>
  );
}
