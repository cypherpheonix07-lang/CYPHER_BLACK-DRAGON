import { useCallback, useEffect, useRef } from "react";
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
 * Hook providing opt-in webcam hand gesture tracking via @mediapipe/tasks-vision.
 * Never starts the webcam automatically; stops all media tracks cleanly on toggle or unmount.
 */
export function useHandGestureRgb() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number>(0);
  const activeRef = useRef<boolean>(false);

  const gestureEnabled = useHudStore((s) => s.gestureEnabled);
  const gestureReadout = useHudStore((s) => s.gestureReadout);
  const detectedFingers = useHudStore((s) => s.detectedFingers);

  const stopGesture = useCallback(() => {
    activeRef.current = false;
    cancelAnimationFrame(rafRef.current);
    const vid = videoRef.current;
    const stream = vid?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((track) => track.stop());
    if (vid) vid.srcObject = null;
    useHudStore.getState().setGestureState(false, "Standby", null);
  }, []);

  const toggleGesture = useCallback(async () => {
    if (activeRef.current || useHudStore.getState().gestureEnabled) {
      stopGesture();
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      useHudStore.getState().setGestureState(false, "Camera unavailable", null);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240 },
      });
      activeRef.current = true;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play?.().catch(() => {});
      }
      useHudStore.getState().setGestureState(true, "Camera active — loading HandLandmarker...", null);
      useHudStore.getState().setHudStatusLine("Hand Gesture RGB control activated.");

      try {
        const vision = await import("@mediapipe/tasks-vision");
        const fileset = await vision.FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm"
        );
        const landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          },
          runningMode: "VIDEO",
          numHands: 1,
        });

        if (!activeRef.current) return;
        useHudStore.getState().setGestureState(true, "Show hand...", null);

        const detectLoop = () => {
          if (!activeRef.current || !videoRef.current) return;
          const video = videoRef.current;
          if (video.readyState >= 2) {
            const res = landmarker.detectForVideo(video, performance.now());
            if (res.landmarks && res.landmarks[0]) {
              processHandLandmarksForRgb(res.landmarks[0]);
            } else {
              useHudStore.getState().setGestureState(true, "Show hand...", null);
            }
          }
          rafRef.current = requestAnimationFrame(detectLoop);
        };
        rafRef.current = requestAnimationFrame(detectLoop);
      } catch {
        if (activeRef.current) {
          useHudStore
            .getState()
            .setGestureState(true, "Camera active (MediaPipe CDN offline — use RGB keys 1-5)", null);
        }
      }
    } catch {
      activeRef.current = false;
      useHudStore.getState().setGestureState(false, "Camera permission denied", null);
    }
  }, [stopGesture]);

  useEffect(() => {
    return () => {
      stopGesture();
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
