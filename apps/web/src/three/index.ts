import { lazy } from "react";

export * from "./gpuDetect";
export * from "./shaders/aetherShaders";
export * from "./core/coreStates";
export * from "./core/CoreStateController";
export { AetherScene } from "./core/AetherScene";
export { AetherCoreReactor } from "./core/AetherCoreReactor";
export { AdaptiveCanvas } from "./shared/AdaptiveCanvas";
export { EnvironmentLighting } from "./shared/EnvironmentLighting";
export { FallbackScene } from "./shared/FallbackScene";
export { ModelLoadingBoundary } from "./shared/ModelLoadingBoundary";
export { SceneTransition } from "./shared/SceneTransition";
export { AudioWaveform3D } from "./scenes/AudioWaveform3D";
export { DeviceVisualization, type SpatialDeviceNode } from "./scenes/DeviceVisualization";
export { GestureLandmarkScene } from "./scenes/GestureLandmarkScene";
export { InteractiveDataGlobe } from "./scenes/InteractiveDataGlobe";
export { NeuralNetworkScene, type NeuralNodeInfo } from "./scenes/NeuralNetworkScene";
export { SecurityVisualization } from "./scenes/SecurityVisualization";
export { SystemTelemetryScene } from "./scenes/SystemTelemetryScene";

export const LazyAetherScene = lazy(() =>
  import("./core/AetherScene").then((m) => ({ default: m.AetherScene }))
);
export const LazyAudioWaveform3D = lazy(() =>
  import("./scenes/AudioWaveform3D").then((m) => ({ default: m.AudioWaveform3D }))
);
export const LazyGestureLandmarkScene = lazy(() =>
  import("./scenes/GestureLandmarkScene").then((m) => ({ default: m.GestureLandmarkScene }))
);
export const LazySecurityVisualization = lazy(() =>
  import("./scenes/SecurityVisualization").then((m) => ({ default: m.SecurityVisualization }))
);
export const LazyDeviceVisualization = lazy(() =>
  import("./scenes/DeviceVisualization").then((m) => ({ default: m.DeviceVisualization }))
);
export const LazyInteractiveDataGlobe = lazy(() =>
  import("./scenes/InteractiveDataGlobe").then((m) => ({ default: m.InteractiveDataGlobe }))
);
export const LazySystemTelemetryScene = lazy(() =>
  import("./scenes/SystemTelemetryScene").then((m) => ({ default: m.SystemTelemetryScene }))
);
export const LazyNeuralNetworkScene = lazy(() =>
  import("./scenes/NeuralNetworkScene").then((m) => ({ default: m.NeuralNetworkScene }))
);
