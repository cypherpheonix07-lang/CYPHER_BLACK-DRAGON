import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SCAN_RING_FRAGMENT, SCAN_RING_VERTEX } from "./coreShaders";
import type { CoreStateProfile } from "./coreStates";

interface OrbitalSystemProps {
  profile: CoreStateProfile;
  motionEnabled: boolean;
  assemblyRef: React.MutableRefObject<number>;
  audioLevelRef: React.MutableRefObject<number>;
}

const TICK_COUNT = 120;
const NODE_COUNT = 12;

export function OrbitalSystem({
  profile,
  motionEnabled,
  assemblyRef,
  audioLevelRef,
}: OrbitalSystemProps) {
  const outerRingGroup = useRef<THREE.Group>(null);
  const midRingGroup = useRef<THREE.Group>(null);
  const innerRingGroup = useRef<THREE.Group>(null);
  const outerMatRef = useRef<THREE.ShaderMaterial>(null);
  const innerMatRef = useRef<THREE.ShaderMaterial>(null);
  const ticksRef = useRef<THREE.InstancedMesh>(null);
  const nodesRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const targetColor = useMemo(() => new THREE.Color(profile.primaryHex), [profile.primaryHex]);
  const accentColor = useMemo(() => new THREE.Color(profile.accentHex), [profile.accentHex]);

  const scanUniformsOuter = useMemo(
    () => ({
      uTime: { value: 0 },
      uScanSpeed: { value: profile.scanSpeed },
      uOpacity: { value: 0.72 },
      uColor: { value: new THREE.Color(profile.primaryHex) },
      uSegments: { value: 24.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const scanUniformsInner = useMemo(
    () => ({
      uTime: { value: 0 },
      uScanSpeed: { value: -profile.scanSpeed * 1.3 },
      uOpacity: { value: 0.56 },
      uColor: { value: new THREE.Color(profile.accentHex) },
      uSegments: { value: 12.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Build radial measurement tick marks using InstancedMesh
  useEffect(() => {
    if (!ticksRef.current) return;
    const radius = 1.62;
    for (let i = 0; i < TICK_COUNT; i++) {
      const angle = (i / TICK_COUNT) * Math.PI * 2;
      const isMajor = i % 10 === 0;
      const isMid = i % 5 === 0;
      const len = isMajor ? 0.14 : isMid ? 0.085 : 0.045;
      dummy.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      dummy.rotation.set(0, 0, angle);
      dummy.scale.set(len, isMajor ? 1.5 : 0.8, 1);
      dummy.updateMatrix();
      ticksRef.current.setMatrixAt(i, dummy.matrix);
    }
    ticksRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  // Build orbital technical satellite nodes
  useEffect(() => {
    if (!nodesRef.current) return;
    const radius = 1.44;
    for (let i = 0; i < NODE_COUNT; i++) {
      const angle = (i / NODE_COUNT) * Math.PI * 2;
      const zOff = Math.sin(angle * 3) * 0.14;
      dummy.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, zOff);
      dummy.rotation.set(0, 0, angle);
      const scale = i % 3 === 0 ? 1.35 : 0.78;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      nodesRef.current.setMatrixAt(i, dummy.matrix);
    }
    nodesRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    const assembly = assemblyRef.current;
    const audio = audioLevelRef.current;

    const outerMat = outerMatRef.current;
    if (outerMat) {
      outerMat.uniforms.uTime.value = motionEnabled ? t : 0;
      outerMat.uniforms.uScanSpeed.value = profile.scanSpeed;
      outerMat.uniforms.uOpacity.value = (0.28 + 0.46 * assembly) * (profile.state === "OFFLINE" ? 0.45 : 1);
      outerMat.uniforms.uColor.value.lerp(targetColor, dt * 4);
    }

    const innerMat = innerMatRef.current;
    if (innerMat) {
      innerMat.uniforms.uTime.value = motionEnabled ? t : 0;
      innerMat.uniforms.uScanSpeed.value = -profile.scanSpeed * 1.25;
      innerMat.uniforms.uOpacity.value = (0.2 + 0.4 * assembly) * (profile.state === "OFFLINE" ? 0.4 : 1);
      innerMat.uniforms.uColor.value.lerp(accentColor, dt * 4);
    }

    const spreadScale = 1.42 - 0.42 * assembly + audio * 0.04;

    if (outerRingGroup.current) {
      outerRingGroup.current.scale.setScalar(
        THREE.MathUtils.lerp(outerRingGroup.current.scale.x, spreadScale, dt * 5)
      );
      if (motionEnabled) {
        outerRingGroup.current.rotation.z += dt * profile.ringSpeed * 0.12;
      }
    }

    if (midRingGroup.current) {
      const midScale = 1.28 - 0.28 * assembly + audio * 0.03;
      midRingGroup.current.scale.setScalar(
        THREE.MathUtils.lerp(midRingGroup.current.scale.x, midScale, dt * 5)
      );
      if (motionEnabled) {
        midRingGroup.current.rotation.y += dt * profile.ringSpeed * 0.28;
        midRingGroup.current.rotation.x = 0.58 + Math.sin(t * 0.28) * 0.08;
      }
    }

    if (innerRingGroup.current) {
      const innerScale = 0.6 + 0.4 * assembly + audio * 0.05;
      innerRingGroup.current.scale.setScalar(
        THREE.MathUtils.lerp(innerRingGroup.current.scale.x, innerScale, dt * 6)
      );
      if (motionEnabled) {
        innerRingGroup.current.rotation.x -= dt * profile.ringSpeed * 0.36;
        innerRingGroup.current.rotation.z += dt * profile.ringSpeed * 0.22;
      }
    }
  });

  return (
    <group>
      {/* Outer calibrated measurement plane & scanning radar arc */}
      <group ref={outerRingGroup}>
        <mesh>
          <planeGeometry args={[3.9, 3.9]} />
          <shaderMaterial
            ref={outerMatRef}
            vertexShader={SCAN_RING_VERTEX}
            fragmentShader={SCAN_RING_FRAGMENT}
            uniforms={scanUniformsOuter}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Fine radial measurement ticks */}
        <instancedMesh ref={ticksRef} args={[undefined, undefined, TICK_COUNT]}>
          <boxGeometry args={[1, 0.012, 0.01]} />
          <meshBasicMaterial
            color={profile.primaryHex}
            transparent
            opacity={0.55}
            depthWrite={false}
          />
        </instancedMesh>

        {/* Thin outer titanium chassis ring */}
        <mesh>
          <torusGeometry args={[1.76, 0.009, 8, 160]} />
          <meshStandardMaterial
            color="#9BB0C2"
            metalness={0.92}
            roughness={0.22}
            emissive={profile.primaryHex}
            emissiveIntensity={0.22}
          />
        </mesh>
      </group>

      {/* Mid inclined holographic gyroscope ring + technical nodes */}
      <group ref={midRingGroup} rotation={[0.58, 0.22, 0]}>
        <mesh>
          <torusGeometry args={[1.44, 0.014, 10, 144]} />
          <meshStandardMaterial
            color="#C4D4E2"
            metalness={0.94}
            roughness={0.2}
            emissive={profile.primaryHex}
            emissiveIntensity={0.45}
            transparent
            opacity={0.86}
          />
        </mesh>

        <mesh rotation={[0, 0, Math.PI / 6]}>
          <torusGeometry args={[1.34, 0.006, 8, 128, Math.PI * 1.45]} />
          <meshBasicMaterial
            color={profile.primaryHex}
            transparent
            opacity={0.5}
            depthWrite={false}
          />
        </mesh>

        <instancedMesh ref={nodesRef} args={[undefined, undefined, NODE_COUNT]}>
          <octahedronGeometry args={[0.042, 0]} />
          <meshBasicMaterial
            color={profile.accentHex}
            transparent
            opacity={0.88}
            toneMapped={false}
          />
        </instancedMesh>
      </group>

      {/* Inner tilted computational gimbal ring */}
      <group ref={innerRingGroup} rotation={[-0.42, 0.65, 0.18]}>
        <mesh>
          <planeGeometry args={[2.6, 2.6]} />
          <shaderMaterial
            ref={innerMatRef}
            vertexShader={SCAN_RING_VERTEX}
            fragmentShader={SCAN_RING_FRAGMENT}
            uniforms={scanUniformsInner}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>

        <mesh>
          <torusGeometry args={[1.09, 0.012, 8, 120]} />
          <meshStandardMaterial
            color="#A9BDD0"
            metalness={0.95}
            roughness={0.18}
            emissive={profile.primaryHex}
            emissiveIntensity={0.55}
            transparent
            opacity={0.82}
          />
        </mesh>

        {/* Secondary orthogonal arc segments */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.14, 0.006, 6, 96, Math.PI * 0.65]} />
          <meshBasicMaterial color={profile.accentHex} transparent opacity={0.62} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, Math.PI]}>
          <torusGeometry args={[1.14, 0.006, 6, 96, Math.PI * 0.65]} />
          <meshBasicMaterial color={profile.accentHex} transparent opacity={0.62} />
        </mesh>
      </group>
    </group>
  );
}
