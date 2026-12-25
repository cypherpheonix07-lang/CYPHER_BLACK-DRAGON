import * as THREE from "three";
import { AdaptiveCanvas } from "../shared/AdaptiveCanvas";
import { EnvironmentLighting } from "../shared/EnvironmentLighting";

const BONE_PAIRS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];

function HandSkeleton({ landmarks }: { landmarks: number[][] }) {
  const pts = landmarks.map(([x, y, z = 0]) => new THREE.Vector3((x - 0.5) * 3.6, -(y - 0.5) * 3.0, -z * 2.5));

  return (
    <group>
      {pts.map((p, idx) => (
        <mesh key={idx} position={p}>
          <sphereGeometry args={[idx === 0 ? 0.085 : idx % 4 === 0 ? 0.068 : 0.048, 12, 12]} />
          <meshStandardMaterial
            color={idx % 4 === 0 && idx > 0 ? "#FFB020" : "#00E5FF"}
            emissive={idx % 4 === 0 && idx > 0 ? "#FF5500" : "#00E5FF"}
            emissiveIntensity={0.5}
          />
        </mesh>
      ))}
      {BONE_PAIRS.map(([a, b], idx) => {
        const pa = pts[a];
        const pb = pts[b];
        if (!pa || !pb) return null;
        const mid = new THREE.Vector3().addVectors(pa, pb).multiplyScalar(0.5);
        const dir = new THREE.Vector3().subVectors(pb, pa);
        const len = Math.max(0.001, dir.length());
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        return (
          <mesh key={`b-${idx}`} position={mid} quaternion={quat}>
            <cylinderGeometry args={[0.018, 0.018, len, 8]} />
            <meshStandardMaterial color="#00AFCB" metalness={0.6} roughness={0.3} />
          </mesh>
        );
      })}
    </group>
  );
}

interface GestureLandmarkSceneProps {
  landmarks: number[][] | null;
  performanceMode?: boolean;
}

export function GestureLandmarkScene({ landmarks, performanceMode = false }: GestureLandmarkSceneProps) {
  return (
    <AdaptiveCanvas
      title="3D HAND LANDMARK STAGE"
      heightClass="h-[220px]"
      cameraPosition={[0, 0, 3.8]}
      performanceMode={performanceMode}
      fallbackContent={
        <span className="font-mono-tech text-[10px] text-[#8DA6B8]">
          {landmarks ? "21 LANDMARKS TRACKED" : "AWAITING HAND TRACKING DATA"}
        </span>
      }
    >
      <EnvironmentLighting />
      {landmarks && landmarks.length === 21 ? (
        <HandSkeleton landmarks={landmarks} />
      ) : (
        <mesh rotation={[0.4, 0.4, 0]}>
          <octahedronGeometry args={[0.6, 0]} />
          <meshStandardMaterial color="#00E5FF" wireframe opacity={0.4} transparent />
        </mesh>
      )}
    </AdaptiveCanvas>
  );
}
