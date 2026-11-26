import { OrbitControls } from "@react-three/drei";
import type { CoreVisualState } from "../../types/aether";
import type { QualityTier } from "../../styles/tokens";
import { AdaptiveCanvas } from "./AdaptiveCanvas";
import { AetherCoreModel } from "./AetherCoreModel";
import { EnvironmentLighting } from "./EnvironmentLighting";
import { ParticleField } from "./ParticleField";

interface AetherCoreSceneProps {
  coreState: CoreVisualState;
  cpuPercent: number;
  audioLevel: number;
  qualityOverride?: QualityTier | "AUTO";
  performanceMode?: boolean;
  activeModel?: string;
  deviceCount?: number;
  sentinelState?: string;
}

export function AetherCoreScene({
  coreState,
  cpuPercent,
  audioLevel,
  qualityOverride = "AUTO",
  performanceMode = false,
  activeModel = "aether-offline-v1",
  deviceCount = 0,
  sentinelState = "SECURE",
}: AetherCoreSceneProps) {
  const particleCount = qualityOverride === "HIGH" ? 240 : qualityOverride === "LOW" ? 60 : 140;

  return (
    <AdaptiveCanvas
      title="AETHER 3D CORE"
      heightClass="h-[260px] sm:h-[300px]"
      cameraPosition={[0, 0.35, 4.65]}
      qualityOverride={qualityOverride}
      performanceMode={performanceMode}
      fallbackContent={
        <div className="font-mono-tech text-[11px] text-[#00E5FF]">
          {coreState} · CPU {Math.round(cpuPercent)}% · {activeModel} · {deviceCount} DEV · {sentinelState}
        </div>
      }
    >
      <EnvironmentLighting
        primaryColor={coreState === "LOCKED" ? "#FF2A2A" : "#00E5FF"}
        secondaryColor={coreState === "PROCESSING" ? "#FFB020" : "#00AFCB"}
      />
      <AetherCoreModel coreState={coreState} cpuPercent={cpuPercent} audioLevel={audioLevel} />
      <ParticleField count={particleCount} color={coreState === "LOCKED" ? "#FF2A2A" : "#00E5FF"} />
      <OrbitControls enableZoom={false} enablePan={false} autoRotate={false} maxPolarAngle={Math.PI * 0.65} minPolarAngle={Math.PI * 0.35} />
    </AdaptiveCanvas>
  );
}
