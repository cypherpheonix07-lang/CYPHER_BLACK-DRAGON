import { lazy } from "react";

export * from "./gpuDetect";
export * from "./shaders/aetherShaders";
export { AdaptiveCanvas } from "./components/AdaptiveCanvas";
export { AetherCoreModel } from "./components/AetherCoreModel";
export { AetherCoreScene } from "./components/AetherCoreScene";
export { AudioWaveform3D } from "./components/AudioWaveform3D";
export { DeviceVisualization, type SpatialDeviceNode } from "./components/DeviceVisualization";
export { EnvironmentLighting } from "./components/EnvironmentLighting";
export { FallbackScene } from "./components/FallbackScene";
export { GestureLandmarkScene } from "./components/GestureLandmarkScene";
export { InteractiveDataGlobe } from "./components/InteractiveDataGlobe";
export { ModelLoadingBoundary } from "./components/ModelLoadingBoundary";
export { NeuralNetworkScene, type NeuralNodeInfo } from "./components/NeuralNetworkScene";
export { ParticleField } from "./components/ParticleField";
export { SceneTransition } from "./components/SceneTransition";
export { SecurityVisualization } from "./components/SecurityVisualization";
export { SpatialPanel } from "./components/SpatialPanel";
export { SystemTelemetryScene } from "./components/SystemTelemetryScene";

export const LazyAetherCoreScene = lazy(() =>
  import("./components/AetherCoreScene").then((m) => ({ default: m.AetherCoreScene }))
);
export const LazyAudioWaveform3D = lazy(() =>
  import("./components/AudioWaveform3D").then((m) => ({ default: m.AudioWaveform3D }))
);
export const LazyGestureLandmarkScene = lazy(() =>
  import("./components/GestureLandmarkScene").then((m) => ({ default: m.GestureLandmarkScene }))
);
export const LazySecurityVisualization = lazy(() =>
  import("./components/SecurityVisualization").then((m) => ({ default: m.SecurityVisualization }))
);
export const LazyDeviceVisualization = lazy(() =>
  import("./components/DeviceVisualization").then((m) => ({ default: m.DeviceVisualization }))
);
export const LazyInteractiveDataGlobe = lazy(() =>
  import("./components/InteractiveDataGlobe").then((m) => ({ default: m.InteractiveDataGlobe }))
);
export const LazySystemTelemetryScene = lazy(() =>
  import("./components/SystemTelemetryScene").then((m) => ({ default: m.SystemTelemetryScene }))
);
export const LazyNeuralNetworkScene = lazy(() =>
  import("./components/NeuralNetworkScene").then((m) => ({ default: m.NeuralNetworkScene }))
);
