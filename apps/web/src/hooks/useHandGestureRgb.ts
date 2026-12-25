import { useCallback, useEffect, useRef } from "react";
import { cameraManager } from "../gesture/cameraManager";
import { useHudStore } from "../stores/hudStore";
import { countExtendedFingers, hslToRgb } from "../utils/rgbColor";

export interface HandLandmarkPoint {
  x: number;
  y: number;
  z?: number;
}

/**
 * Evaluate 21 MediaPipe hand landmarks and drive real-time RGB state,
 * 3D parallax, and core glow intensity.
 * Preserved for unit compatibility; HUD status colours are driven by theme tokens.
 */
export function processHandLandmarksForRgb(lm: HandLandmarkPoint[]): {
  fingers: number;
  label: string;
} {
  const store = useHudStore.getState();
  const fingers = countExtendedFingers(lm);

  const px = (0.5 - lm[9].x) * 2.4;
  const py = (lm[9].y - 0.5) * 2.0;
  store.setPointerParallax(px, py);

  const pinch = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y);
  const glow = Math.min(2.0, Math.max(0.6, pinch * 6.5));
  store.setGlowIntensity(glow);

  let label: string;
  if (fingers === 0) {
    store.setAiRgbMode("THINKING");
    label = "Fist → AI Think (Violet)";
  } else if (fingers === 1) {
    store.setAiRgbMode("CUSTOM", { r: 255, g: 40, b: 65 });
    label = "1 Finger → RED";
  } else if (fingers === 2) {
    store.setAiRgbMode("CUSTOM", { r: 0, g: 255, b: 136 });
    label = "2 Fingers → GREEN";
  } else if (fingers === 3) {
    store.setAiRgbMode("CUSTOM", { r: 0, g: 229, b: 255 });
    label = "3 Fingers → BLUE/CYAN";
  } else if (fingers >= 5) {
    store.setAiRgbMode("CYCLE");
    label = "5 Fingers → RGB CYCLE";
  } else {
    const hue = Math.round((1 - lm[9].x) * 360);
    store.setAiRgbMode("CUSTOM", hslToRgb(hue));
    label = "4 Fingers → Hue Sweep";
  }

  store.setGestureState(true, label, fingers);
  return { fingers, label };
}

/**
 * Legacy compatibility hook backed by the single ref-counted CameraManager.
 * Real-time hand gesture inference now runs through the unified ES worker in `gesture/useGesture.ts`.
 */
export function useHandGestureRgb() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeRef = useRef<boolean>(false);

  const gestureEnabled = useHudStore((s) => s.gestureEnabled);
  const gestureReadout = useHudStore((s) => s.gestureReadout);
  const detectedFingers = useHudStore((s) => s.detectedFingers);

  const stopGesture = useCallback(() => {
    activeRef.current = false;
    cameraManager.release("gesture");
    if (videoRef.current) videoRef.current.srcObject = null;
    useHudStore.getState().setGestureState(false, "Standby", null);
  }, []);

  const toggleGesture = useCallback(async () => {
    if (activeRef.current || useHudStore.getState().gestureEnabled) {
      stopGesture();
      return;
    }

    try {
      const stream = await cameraManager.acquire("gesture");
      activeRef.current = true;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play?.().catch(() => {});
      }
      useHudStore.getState().setGestureState(true, "Camera active — unified worker ready", null);
      useHudStore.getState().setHudStatusLine("Hand Gesture control activated.");
    } catch (err) {
      activeRef.current = false;
      cameraManager.release("gesture");
      const msg = err instanceof Error ? err.message : "Camera permission denied";
      useHudStore.getState().setGestureState(false, msg, null);
    }
  }, [stopGesture]);

  useEffect(() => {
    return () => {
      if (activeRef.current) stopGesture();
    };
  }, [stopGesture]);

  return {
    videoRef,
    gestureEnabled,
    gestureReadout,
    detectedFingers,
    toggleGesture,
    stopGesture,
  };
}
