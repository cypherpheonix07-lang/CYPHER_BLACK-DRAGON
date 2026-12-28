import { create } from "zustand";
import type { CameraLifecycleStatus, CapturePreset, GestureName, HandednessLabel } from "../gesture/protocol";

const CONSENT_SESSION_KEY = "aether_camera_consent_ack_v1";

function readSessionConsentAck(): boolean {
  try {
    return typeof sessionStorage !== "undefined" && sessionStorage.getItem(CONSENT_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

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
  capturePreset: CapturePreset;
  consentAckThisSession: boolean;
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
  setCapturePreset: (preset: CapturePreset) => void;
  setConsentAckThisSession: (ack: boolean) => void;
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
  capturePreset: "balanced",
  consentAckThisSession: readSessionConsentAck(),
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
  setCapturePreset: (capturePreset) => set({ capturePreset }),
  setConsentAckThisSession: (consentAckThisSession) => {
    try {
      if (typeof sessionStorage !== "undefined") {
        if (consentAckThisSession) {
          sessionStorage.setItem(CONSENT_SESSION_KEY, "1");
        } else {
          sessionStorage.removeItem(CONSENT_SESSION_KEY);
        }
      }
    } catch {
      // ignore storage errors
    }
    set({ consentAckThisSession });
  },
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
