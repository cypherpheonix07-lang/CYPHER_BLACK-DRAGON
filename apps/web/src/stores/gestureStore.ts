import { create } from "zustand";
import type { CameraLifecycleStatus, GestureName, HandednessLabel } from "../gesture/protocol";

interface GestureUiState {
  gestureModeEnabled: boolean;
  previewVisible: boolean;
  cameraStatus: CameraLifecycleStatus;
  cameraLive: boolean;
  cameraError: string | null;
  trackingFps: number;
  inferenceMs: number;
  handCount: number;
  handedness: HandednessLabel | null;
  confidence: number;
  lowLight: boolean;
  meanLuma: number | null;
  lastGesture: GestureName | null;
  lastGestureNote: string;
  highlightedTargetId: string | null;
  t2FocusedTargetId: string | null;
  boundVoiceTargetId: string | null;
  vizScale: number;
  latencyP95Ms: number | null;
  flipHandedness: boolean;
  recordingFixture: boolean;
  setGestureModeEnabled: (enabled: boolean) => void;
  setPreviewVisible: (visible: boolean) => void;
  setCameraMeta: (status: CameraLifecycleStatus, live: boolean, error: string | null) => void;
  setTelemetrySample: (sample: {
    trackingFps: number;
    inferenceMs: number;
    handCount: number;
    handedness: HandednessLabel | null;
    confidence: number;
    lowLight: boolean;
    meanLuma: number | null;
    latencyP95Ms?: number | null;
  }) => void;
  setLastGesture: (gesture: GestureName | null, note: string) => void;
  setHighlightedTargetId: (id: string | null) => void;
  setT2FocusedTargetId: (id: string | null) => void;
  setBoundVoiceTargetId: (id: string | null) => void;
  setVizScale: (scale: number) => void;
  setFlipHandedness: (flip: boolean) => void;
  setRecordingFixture: (rec: boolean) => void;
  resetTracking: () => void;
}

/**
 * Discrete gesture & camera UI state store.
 * High-frequency 21-point landmarks and reticle x/y MUST stay in refs (never written here).
 */
export const useGestureStore = create<GestureUiState>((set) => ({
  gestureModeEnabled: false,
  previewVisible: true,
  cameraStatus: "permission_required",
  cameraLive: false,
  cameraError: null,
  trackingFps: 0,
  inferenceMs: 0,
  handCount: 0,
  handedness: null,
  confidence: 0,
  lowLight: false,
  meanLuma: null,
  lastGesture: null,
  lastGestureNote: "Standby",
  highlightedTargetId: null,
  t2FocusedTargetId: null,
  boundVoiceTargetId: null,
  vizScale: 1,
  latencyP95Ms: null,
  flipHandedness: false,
  recordingFixture: false,
  setGestureModeEnabled: (gestureModeEnabled) => set({ gestureModeEnabled }),
  setPreviewVisible: (previewVisible) => set({ previewVisible }),
  setCameraMeta: (cameraStatus, cameraLive, cameraError) =>
    set({ cameraStatus, cameraLive, cameraError }),
  setTelemetrySample: (sample) =>
    set((s) => ({
      trackingFps: sample.trackingFps,
      inferenceMs: sample.inferenceMs,
      handCount: sample.handCount,
      handedness: sample.handedness,
      confidence: sample.confidence,
      lowLight: sample.lowLight,
      meanLuma: sample.meanLuma,
      latencyP95Ms: sample.latencyP95Ms === undefined ? s.latencyP95Ms : sample.latencyP95Ms,
    })),
  setLastGesture: (lastGesture, lastGestureNote) => set({ lastGesture, lastGestureNote }),
  setHighlightedTargetId: (highlightedTargetId) => set({ highlightedTargetId }),
  setT2FocusedTargetId: (t2FocusedTargetId) => set({ t2FocusedTargetId }),
  setBoundVoiceTargetId: (boundVoiceTargetId) => set({ boundVoiceTargetId }),
  setVizScale: (vizScale) => set({ vizScale: Math.max(0.5, Math.min(3.0, vizScale)) }),
  setFlipHandedness: (flipHandedness) => set({ flipHandedness }),
  setRecordingFixture: (recordingFixture) => set({ recordingFixture }),
  resetTracking: () =>
    set({
      trackingFps: 0,
      inferenceMs: 0,
      handCount: 0,
      handedness: null,
      confidence: 0,
      lowLight: false,
      meanLuma: null,
      lastGesture: null,
      lastGestureNote: "Standby",
      highlightedTargetId: null,
      t2FocusedTargetId: null,
    }),
}));
