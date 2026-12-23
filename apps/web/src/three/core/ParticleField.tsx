import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CoreStateProfile } from "./coreStates";

interface ParticleFieldProps {
  count: number;
  profile: CoreStateProfile;
  motionEnabled: boolean;
  assemblyRef: React.MutableRefObject<number>;
  audioLevelRef: React.MutableRefObject<number>;
}

interface ParticleSeed {
  radius: number;
  theta: number;
  phi: number;
  speed: number;
  size: number;
  phase: number;
}

function createSeeds(count: number): ParticleSeed[] {
  const seeds: ParticleSeed[] = [];
  for (let i = 0; i < count; i++) {
    // Deterministic pseudo-random distribution for consistent SSR/build visuals
    const s1 = Math.sin(i * 12.9898) * 43758.5453;
    const s2 = Math.sin(i * 78.233 + 1.4) * 43758.5453;
    const s3 = Math.sin(i * 39.425 + 3.1) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const r2 = s2 - Math.floor(s2);
    const r3 = s3 - Math.floor(s3);
    seeds.push({
      radius: 1.18 + r1 * 1.65,
      theta: r2 * Math.PI * 2,
      phi: Math.acos(2 * r3 - 1),
      speed: 0.14 + (r1 * 0.34),
      size: 0.008 + r3 * 0.014,
      phase: r2 * Math.PI * 2,
    });
  }
  return seeds;
}

export function ParticleField({
  count,
  profile,
  motionEnabled,
  assemblyRef,
  audioLevelRef,
}: ParticleFieldProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(() => createSeeds(count), [count]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh || count === 0) return;

    const t = motionEnabled ? clock.elapsedTime : 0;
    const assembly = assemblyRef.current;
    const audio = audioLevelRef.current;
    const radialExpand = (1.55 - 0.55 * assembly) * profile.particleRadius + audio * 0.18;

    for (let i = 0; i < seeds.length; i++) {
      const p = seeds[i];
      const theta = p.theta + t * p.speed * profile.particleSpeed;
      const phi = p.phi + Math.sin(t * 0.4 + p.phase) * 0.12;
      const r = p.radius * radialExpand + Math.sin(t * 1.8 + p.phase) * (0.04 + audio * 0.12);

      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.cos(phi) * 0.85;
      const z = r * Math.sin(phi) * Math.sin(theta);

      dummy.position.set(x, y, z);
      const s = p.size * (0.75 + 0.35 * Math.sin(t * 2.2 + p.phase) + audio * 0.7);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (count <= 0) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial
        color={profile.primaryHex}
        transparent
        opacity={profile.state === "OFFLINE" ? 0.25 : 0.72}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </instancedMesh>
  );
}
