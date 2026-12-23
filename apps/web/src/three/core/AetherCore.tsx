import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { AETHER_CORE_FRAGMENT, AETHER_CORE_VERTEX } from "./coreShaders";
import type { CoreStateProfile } from "./coreStates";

interface AetherCoreProps {
  profile: CoreStateProfile;
  audioLevelRef: React.MutableRefObject<number>;
  motionEnabled: boolean;
  assemblyRef: React.MutableRefObject<number>;
}

export function AetherCore({
  profile,
  audioLevelRef,
  motionEnabled,
  assemblyRef,
}: AetherCoreProps) {
  const rootRef = useRef<THREE.Group>(null);
  const latticeRef = useRef<THREE.Mesh>(null);
  const innerPolyRef = useRef<THREE.Mesh>(null);
  const equatorialRef = useRef<THREE.Mesh>(null);
  const shaderMatRef = useRef<THREE.ShaderMaterial>(null);

  const primaryTarget = useMemo(() => new THREE.Color(profile.primaryHex), [profile.primaryHex]);
  const secondaryTarget = useMemo(() => new THREE.Color(profile.secondaryHex), [profile.secondaryHex]);
  const accentTarget = useMemo(() => new THREE.Color(profile.accentHex), [profile.accentHex]);

  const shaderUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uAudio: { value: 0 },
      uIntensity: { value: profile.coreIntensity },
      uPulseAmp: { value: profile.pulseAmplitude },
      uPulseFreq: { value: profile.pulseFrequency },
      uPrimaryColor: { value: new THREE.Color(profile.primaryHex) },
      uSecondaryColor: { value: new THREE.Color(profile.secondaryHex) },
      uAccentColor: { value: new THREE.Color(profile.accentHex) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    const audio = audioLevelRef.current;
    const assembly = assemblyRef.current;

    const mat = shaderMatRef.current;
    if (mat) {
      mat.uniforms.uTime.value = motionEnabled ? t : 0;
      mat.uniforms.uAudio.value = THREE.MathUtils.lerp(mat.uniforms.uAudio.value, audio, dt * 10);
      mat.uniforms.uIntensity.value = THREE.MathUtils.lerp(
        mat.uniforms.uIntensity.value,
        profile.coreIntensity * (0.3 + 0.7 * assembly),
        dt * 4
      );
      mat.uniforms.uPulseAmp.value = THREE.MathUtils.lerp(
        mat.uniforms.uPulseAmp.value,
        profile.pulseAmplitude,
        dt * 4
      );
      mat.uniforms.uPulseFreq.value = THREE.MathUtils.lerp(
        mat.uniforms.uPulseFreq.value,
        profile.pulseFrequency,
        dt * 4
      );
      mat.uniforms.uPrimaryColor.value.lerp(primaryTarget, dt * 4);
      mat.uniforms.uSecondaryColor.value.lerp(secondaryTarget, dt * 4);
      mat.uniforms.uAccentColor.value.lerp(accentTarget, dt * 4);
    }

    if (rootRef.current) {
      const targetScale = 0.25 + 0.75 * assembly + audio * 0.06;
      const breath = motionEnabled
        ? 1 + Math.sin(t * profile.pulseFrequency) * (profile.pulseAmplitude * 0.45)
        : 1;
      rootRef.current.scale.setScalar(
        THREE.MathUtils.lerp(rootRef.current.scale.x, targetScale * breath, dt * 6)
      );
    }

    if (!motionEnabled) return;

    if (latticeRef.current) {
      latticeRef.current.rotation.y += dt * profile.innerSpeed * 0.35;
      latticeRef.current.rotation.x += dt * profile.innerSpeed * 0.14;
    }

    if (innerPolyRef.current) {
      innerPolyRef.current.rotation.y -= dt * profile.innerSpeed * 0.55;
      innerPolyRef.current.rotation.z += dt * profile.innerSpeed * 0.28;
    }

    if (equatorialRef.current) {
      equatorialRef.current.rotation.z += dt * profile.ringSpeed * 0.4;
      equatorialRef.current.rotation.x = Math.PI / 2 + Math.sin(t * 0.55) * 0.08;
    }
  });

  return (
    <group ref={rootRef}>
      {/* Central luminous energy nucleus */}
      <mesh>
        <sphereGeometry args={[0.24, 32, 32]} />
        <meshBasicMaterial
          color={profile.accentHex}
          transparent
          opacity={0.94}
          toneMapped={false}
        />
      </mesh>

      {/* Soft inner halo sphere */}
      <mesh>
        <sphereGeometry args={[0.37, 32, 32]} />
        <meshBasicMaterial
          color={profile.primaryHex}
          transparent
          opacity={0.22}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Inner faceted geometric intelligence matrix */}
      <mesh ref={innerPolyRef}>
        <octahedronGeometry args={[0.46, 0]} />
        <meshPhysicalMaterial
          color="#132230"
          emissive={profile.primaryHex}
          emissiveIntensity={profile.coreIntensity * 0.65}
          metalness={0.86}
          roughness={0.18}
          wireframe
          transparent
          opacity={0.72}
        />
      </mesh>

      {/* Custom GLSL volumetric plasma intelligence sphere */}
      <mesh>
        <icosahedronGeometry args={[0.64, 5]} />
        <shaderMaterial
          ref={shaderMatRef}
          vertexShader={AETHER_CORE_VERTEX}
          fragmentShader={AETHER_CORE_FRAGMENT}
          uniforms={shaderUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Outer precision geodesic containment lattice */}
      <mesh ref={latticeRef}>
        <icosahedronGeometry args={[0.78, 1]} />
        <meshBasicMaterial
          color={profile.primaryHex}
          wireframe
          transparent
          opacity={profile.wireframeOpacity}
          depthWrite={false}
        />
      </mesh>

      {/* Precision equatorial band */}
      <mesh ref={equatorialRef} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.88, 0.008, 8, 128]} />
        <meshBasicMaterial
          color={profile.accentHex}
          transparent
          opacity={0.48}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
