import type { CoreVisualState } from "../../types/aether";
import { AetherScene } from "../core/AetherScene";
import { resolveAetherCoreState } from "../core/CoreStateController";

export function AetherCoreReactor({
  coreState,
  reducedMotion = false,
  performanceMode = false,
}: {
  coreState: CoreVisualState;
  reducedMotion?: boolean;
  performanceMode?: boolean;
}) {
  const resolved = resolveAetherCoreState({ coreState });
  return (
    <AetherScene
      coreState={resolved}
      reducedMotion={reducedMotion}
      performanceMode={performanceMode}
      className="h-full min-h-[300px] w-full"
    />
  );
}
