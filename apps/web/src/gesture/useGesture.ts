import { useCallback, useEffect, useRef } from "react";
import { cameraManager } from "./cameraManager";
import { DEFAULT_GESTURE_CONFIG, type GestureConfig } from "./config";
import { dispatchGestureEvent, type GestureDispatchHandlers } from "./dispatch";
import { VoiceGestureTargetBuffer } from "./fusion";
import { GestureStateMachine } from "./machine";
import {
  CAPTURE_PRESETS,
  isWorkerToMainMessage,
  type CapturePreset,
  type GestureEvent,
  type NormalizedHandResult,
} from "./protocol";
import { apiRequest, getStoredToken } from "../services/api";
import { useGestureStore } from "../stores/gestureStore";

const CAMERA_LEASE_TIMEOUT_MS = 1500;

async function checkPythonCameraLease(): Promise<{ allowed: boolean; reason?: string }> {
  if (!getStoredToken()) {
    return { allowed: true };
  }
  const controller = new AbortController();
  const timer =
    typeof window !== "undefined"
      ? window.setTimeout(() => controller.abort(), CAMERA_LEASE_TIMEOUT_MS)
      : setTimeout(() => controller.abort(), CAMERA_LEASE_TIMEOUT_MS);
  try {
    const res = await apiRequest<{ camera?: { active?: boolean; consumers?: string[] } }>(
      "/api/v1/vision/status",
      { signal: controller.signal },
    );
    if (res?.camera?.active) {
      const owners = (res.camera.consumers ?? []).join(", ") || "Python Vision";
      return {
        allowed: false,
        reason: `Camera in use by ${owners}. Stop Sentinel/Vision camera first.`,
      };
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  } finally {
    clearTimeout(timer);
  }
}

const WASM_URL = "/mediapipe/wasm";
const MODEL_URL = "/models/gesture_recognizer.task";

const HAND_LINKS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

export interface UseGestureOptions {
  locked?: boolean;
  handlers?: GestureDispatchHandlers;
  delegate?: "CPU" | "GPU";
  config?: Partial<GestureConfig>;
}

/** Draw the real 21-point skeleton (mirrored) over the live camera preview canvas. */
function drawSkeletonOverlay(
  canvas: HTMLCanvasElement | null,
  hands: NormalizedHandResult[],
  accentHex: string,
  warnHex: string,
): void {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (hands.length === 0) return;

  for (const hand of hands) {
    const lm = hand.landmarks;
    if (!lm || lm.length < 21) continue;
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 1.75;
    for (const [a, b] of HAND_LINKS) {
      const pa = lm[a];
      const pb = lm[b];
      ctx.beginPath();
      // Mirror X to match mirrored preview video
      ctx.moveTo((1 - pa.x) * canvas.width, pa.y * canvas.height);
      ctx.lineTo((1 - pb.x) * canvas.width, pb.y * canvas.height);
      ctx.stroke();
    }
    for (let i = 0; i < lm.length; i++) {
      const p = lm[i];
      ctx.fillStyle = i % 4 === 0 && i > 0 ? warnHex : accentHex;
      ctx.beginPath();
      ctx.arc((1 - p.x) * canvas.width, p.y * canvas.height, i === 0 ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function resolveDomTargetAt(pos: { x: number; y: number }): string | null {
  if (typeof document === "undefined" || typeof window === "undefined") return null;
  const el = document.elementFromPoint(pos.x * window.innerWidth, pos.y * window.innerHeight);
  if (!el) return null;
  const target = el.closest("[data-gesture-target]");
  return target?.getAttribute("data-gesture-target") ?? null;
}

function p95(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return Math.round(sorted[idx]);
}

/**
 * Unified real-time hand gesture hook (Master Prompt v2 §6).
 * - Uses ES module worker with vendored local MediaPipe GestureRecognizer (no CDN, no uploads).
 * - Single frame in flight via requestVideoFrameCallback + createImageBitmap.
 * - Reticle updates strictly through a DOM ref transform (zero per-frame React re-renders).
 * - Disables & releases tracks immediately on toggle off, Sentinel lock, error, or double worker stall.
 */
export function useGesture({
  locked = false,
  handlers = {},
  delegate = "CPU",
  config: configOverride,
}: UseGestureOptions = {}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const reticleRef = useRef<HTMLDivElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const activeRef = useRef(false);
  const inFlightRef = useRef(false);
  const workerReadyRef = useRef(false);
  const workerRestartsRef = useRef(0);
  const activeDelegateRef = useRef<"CPU" | "GPU">(delegate);
  const capturePresetRef = useRef<CapturePreset>("balanced");
  const watchdogRef = useRef<number | null>(null);
  const hiddenTimerRef = useRef<number | null>(null);
  const rvfcHandleRef = useRef<number | null>(null);
  const rafFallbackRef = useRef<number>(0);
  const lastTelemetryPushRef = useRef(0);
  const frameTimestampsRef = useRef<number[]>([]);
  const latencySamplesRef = useRef<number[]>([]);
  const recordedFixturesRef = useRef<Array<{ timestamp: number; hands: NormalizedHandResult[] }>>([]);
  const handlersRef = useRef(handlers);
  const targetBufferRef = useRef(new VoiceGestureTargetBuffer(5000));

  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  const flipHandedness = useGestureStore((s) => s.flipHandedness);
  const capturePreset = useGestureStore((s) => s.capturePreset);

  useEffect(() => {
    activeDelegateRef.current = delegate;
  }, [delegate]);

  useEffect(() => {
    capturePresetRef.current = capturePreset;
  }, [capturePreset]);

  const machineRef = useRef(
    new GestureStateMachine({
      ...DEFAULT_GESTURE_CONFIG,
      ...configOverride,
      flipHandedness,
    }),
  );

  // Sync runtime config flags into the machine cleanly
  useEffect(() => {
    machineRef.current = new GestureStateMachine({
      ...DEFAULT_GESTURE_CONFIG,
      ...configOverride,
      flipHandedness,
    });
  }, [flipHandedness, configOverride]);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  const cancelFramePump = useCallback(() => {
    const vid = videoRef.current as (HTMLVideoElement & { cancelVideoFrameCallback?: (id: number) => void }) | null;
    if (rvfcHandleRef.current !== null && vid?.cancelVideoFrameCallback) {
      vid.cancelVideoFrameCallback(rvfcHandleRef.current);
    }
    rvfcHandleRef.current = null;
    if (rafFallbackRef.current) {
      cancelAnimationFrame(rafFallbackRef.current);
      rafFallbackRef.current = 0;
    }
  }, []);

  const terminateWorker = useCallback(() => {
    clearWatchdog();
    workerReadyRef.current = false;
    inFlightRef.current = false;
    if (workerRef.current) {
      try {
        workerRef.current.postMessage({ type: "dispose" });
        workerRef.current.terminate();
      } catch {
        // ignore
      }
      workerRef.current = null;
    }
  }, [clearWatchdog]);

  const updateReticleDom = useCallback(
    (cursor: { x: number; y: number } | null, pinching: boolean, armed: boolean, progress: number) => {
      const el = reticleRef.current;
      if (!el) return;
      if (!cursor) {
        el.style.opacity = "0";
        return;
      }
      const xPx = Math.round(cursor.x * window.innerWidth);
      const yPx = Math.round(cursor.y * window.innerHeight);
      el.style.opacity = armed ? "1" : "0.45";
      el.style.transform = `translate3d(${xPx}px, ${yPx}px, 0) translate(-50%, -50%) scale(${pinching ? 0.82 : 1})`;
      el.dataset.pinching = pinching ? "1" : "0";
      el.dataset.armed = armed ? "1" : "0";
      el.style.setProperty("--gesture-progress", progress.toFixed(2));
    },
    [],
  );

  const stopGesture = useCallback(
    (reason = "Standby") => {
      activeRef.current = false;
      workerRestartsRef.current = 0;
      if (hiddenTimerRef.current !== null) {
        window.clearTimeout(hiddenTimerRef.current);
        hiddenTimerRef.current = null;
      }
      cancelFramePump();
      terminateWorker();
      machineRef.current.reset();
      updateReticleDom(null, false, false, 0);
      drawSkeletonOverlay(overlayCanvasRef.current, [], "#3FD8FF", "#FF9B2A");
      if (videoRef.current) videoRef.current.srcObject = null;
      cameraManager.release("gesture");
      const store = useGestureStore.getState();
      store.setGestureModeEnabled(false);
      store.resetTracking();
      store.setLastGesture(null, reason);
    },
    [cancelFramePump, terminateWorker, updateReticleDom],
  );

  const handleGestureEvent = useCallback((ev: GestureEvent) => {
    const store = useGestureStore.getState();
    const outcome = dispatchGestureEvent(ev, {
      ...handlersRef.current,
      onHighlightTarget: (targetId) => {
        store.setHighlightedTargetId(targetId);
        targetBufferRef.current.record(targetId, ev.timestamp);
        handlersRef.current.onHighlightTarget?.(targetId);
      },
      onFocusT2Target: (targetId) => {
        store.setT2FocusedTargetId(targetId);
        handlersRef.current.onFocusT2Target?.(targetId);
      },
      onScaleVisualization: (scale) => {
        store.setVizScale(scale);
        handlersRef.current.onScaleVisualization?.(scale);
      },
    });
    if (outcome.executed || outcome.tier === "T2") {
      store.setLastGesture(ev.gesture, outcome.reason);
    }
  }, []);

  const spawnWorkerRef = useRef<() => void>(() => {});
  const pumpFrameRef = useRef<() => void>(() => {});

  const armWatchdog = useCallback(() => {
    clearWatchdog();
    watchdogRef.current = window.setTimeout(() => {
      if (!activeRef.current) return;
      if (workerRestartsRef.current < 1) {
        workerRestartsRef.current += 1;
        // Downgrade GPU -> CPU on Frame-0 or inference stall instead of retrying hung GPU delegate
        if (activeDelegateRef.current === "GPU") {
          activeDelegateRef.current = "CPU";
          useGestureStore
            .getState()
            .setLastGesture(null, "GPU stalled — downgraded tracking worker to CPU");
          cameraManager.setConsumerStatus("initialising", "GPU stalled — switching to CPU...");
        } else {
          cameraManager.setConsumerStatus("initialising", "Restarting tracking worker...");
        }
        terminateWorker();
        spawnWorkerRef.current();
      } else {
        stopGesture("Tracking worker stalled twice — camera released");
        cameraManager.setConsumerStatus("error", "Tracking worker stalled twice — camera released");
      }
    }, DEFAULT_GESTURE_CONFIG.workerWatchdogMs);
  }, [clearWatchdog, stopGesture, terminateWorker]);

  const sendVideoFrame = useCallback(
    async (vid: HTMLVideoElement, captureTime?: number) => {
      if (!activeRef.current || !workerReadyRef.current || inFlightRef.current || document.hidden) return;
      if (vid.readyState < 2 || !vid.videoWidth || !vid.videoHeight) return;
      const worker = workerRef.current;
      if (!worker || typeof createImageBitmap === "undefined") return;
      inFlightRef.current = true;
      const ts = performance.now();
      armWatchdog();
      try {
        const bitmap = await createImageBitmap(vid);
        if (!activeRef.current || !workerRef.current) {
          bitmap.close();
          inFlightRef.current = false;
          clearWatchdog();
          return;
        }
        worker.postMessage({ type: "frame", bitmap, timestamp: ts, captureTime }, [bitmap]);
      } catch {
        inFlightRef.current = false;
        clearWatchdog();
      }
    },
    [armWatchdog, clearWatchdog],
  );

  useEffect(() => {
    pumpFrameRef.current = () => {
      if (!activeRef.current) return;
      const vid = videoRef.current as
        | (HTMLVideoElement & {
            requestVideoFrameCallback?: (cb: (now: number, meta: { captureTime?: number }) => void) => number;
          })
        | null;
      if (!vid) return;

      if (typeof vid.requestVideoFrameCallback === "function") {
        rvfcHandleRef.current = vid.requestVideoFrameCallback((_, meta) => {
          void sendVideoFrame(vid, meta?.captureTime);
          pumpFrameRef.current();
        });
      } else {
        rafFallbackRef.current = requestAnimationFrame(() => {
          void sendVideoFrame(vid);
          pumpFrameRef.current();
        });
      }
    };
  }, [sendVideoFrame]);

  useEffect(() => {
    spawnWorkerRef.current = () => {
      try {
        const worker = new Worker(new URL("./gesture.worker.ts", import.meta.url), { type: "module" });
        workerRef.current = worker;

        worker.onmessage = (event: MessageEvent<unknown>) => {
          if (!isWorkerToMainMessage(event.data)) return;
          const msg = event.data;

          if (msg.type === "ready") {
            workerReadyRef.current = true;
            inFlightRef.current = false;
            clearWatchdog();
            cameraManager.setConsumerStatus("active", null);
            if (msg.fellBackFromGpu) {
              useGestureStore
                .getState()
                .setLastGesture(null, `GPU unavailable — fell back to CPU (${msg.delegate})`);
            }
            pumpFrameRef.current();
            return;
          }

          if (msg.type === "error") {
            inFlightRef.current = false;
            clearWatchdog();
            if (msg.fatal) {
              stopGesture(`Gesture worker error: ${msg.message}`);
              cameraManager.setConsumerStatus("error", msg.message);
            }
            return;
          }

          if (msg.type === "result") {
            inFlightRef.current = false;
            clearWatchdog();

            const now = performance.now();
            frameTimestampsRef.current.push(now);
            while (frameTimestampsRef.current.length > 0 && now - frameTimestampsRef.current[0] > 1000) {
              frameTimestampsRef.current.shift();
            }

            if (typeof msg.captureTime === "number" && msg.captureTime > 0) {
              latencySamplesRef.current.push(Math.max(0, now - msg.captureTime));
              if (latencySamplesRef.current.length > 60) latencySamplesRef.current.shift();
            } else {
              latencySamplesRef.current.push(msg.inferenceMs);
              if (latencySamplesRef.current.length > 60) latencySamplesRef.current.shift();
            }

            if (useGestureStore.getState().recordingFixture) {
              recordedFixturesRef.current.push({ timestamp: msg.timestamp, hands: msg.hands });
            }

            const css = getComputedStyle(document.documentElement);
            const accent = `rgb(${css.getPropertyValue("--os-accent-rgb").trim() || "63 216 255"})`;
            const warn = `rgb(${css.getPropertyValue("--os-warn-rgb").trim() || "255 155 42"})`;
            if (useGestureStore.getState().previewVisible) {
              drawSkeletonOverlay(overlayCanvasRef.current, msg.hands, accent, warn);
            }

            const output = machineRef.current.processFrame(
              msg.hands,
              msg.timestamp,
              window.innerWidth,
              window.innerHeight,
              resolveDomTargetAt,
            );

            updateReticleDom(
              output.cursor,
              output.pinching,
              output.armed,
              Math.max(output.dwellProgress, output.holdProgress),
            );

            if (output.cursor) {
              const hovered = resolveDomTargetAt(output.cursor);
              if (hovered) targetBufferRef.current.record(hovered, msg.timestamp);
            }

            for (const ev of output.events) {
              handleGestureEvent(ev);
            }

            // Throttle discrete UI telemetry updates to 2 Hz
            if (now - lastTelemetryPushRef.current >= 500) {
              lastTelemetryPushRef.current = now;
              useGestureStore.getState().setTelemetrySample({
                trackingFps: frameTimestampsRef.current.length,
                inferenceMs: Math.round(msg.inferenceMs),
                handCount: output.activeHandCount,
                handedness: output.primaryHandedness,
                confidence: output.primaryConfidence,
                lowLight: msg.lowLight,
                meanLuma: msg.meanLuma,
                latencyP95Ms: p95(latencySamplesRef.current),
              });
            }
          }
        };

        worker.onerror = () => {
          inFlightRef.current = false;
          clearWatchdog();
          if (workerRestartsRef.current < 1 && activeRef.current) {
            workerRestartsRef.current += 1;
            terminateWorker();
            spawnWorkerRef.current();
          } else {
            stopGesture("Gesture worker crashed — camera released");
            cameraManager.setConsumerStatus("error", "Gesture worker crashed — camera released");
          }
        };

        const spec = CAPTURE_PRESETS[capturePresetRef.current] ?? CAPTURE_PRESETS.balanced;
        worker.postMessage({
          type: "init",
          wasmUrl: WASM_URL,
          modelUrl: MODEL_URL,
          delegate: activeDelegateRef.current,
          numHands: spec.numHands,
        });
      } catch (err) {
        stopGesture(err instanceof Error ? err.message : "Worker unavailable");
        cameraManager.setConsumerStatus("error", "Worker initialization failed");
      }
    };
  }, [clearWatchdog, delegate, handleGestureEvent, stopGesture, terminateWorker, updateReticleDom]);

  const startGesture = useCallback(async () => {
    if (activeRef.current || locked) return;
    activeRef.current = true;
    workerRestartsRef.current = 0;
    activeDelegateRef.current = delegate;
    const presetSpec = CAPTURE_PRESETS[useGestureStore.getState().capturePreset] ?? CAPTURE_PRESETS.balanced;
    capturePresetRef.current = presetSpec.id;
    useGestureStore.getState().setGestureModeEnabled(true);
    try {
      const stream = await cameraManager.acquire(
        "gesture",
        {
          video: {
            width: { ideal: presetSpec.width },
            height: { ideal: presetSpec.height },
            frameRate: { ideal: 30 },
            facingMode: "user",
          },
          audio: false,
        },
        checkPythonCameraLease,
      );
      if (!activeRef.current) {
        cameraManager.release("gesture");
        return;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play?.().catch(() => {});
      }
      cameraManager.setConsumerStatus("initialising", null);
      spawnWorkerRef.current();
    } catch (err) {
      activeRef.current = false;
      useGestureStore.getState().setGestureModeEnabled(false);
      useGestureStore
        .getState()
        .setLastGesture(null, err instanceof Error ? err.message : "Camera unavailable");
    }
  }, [delegate, locked]);

  const toggleGesture = useCallback(async () => {
    if (activeRef.current || useGestureStore.getState().gestureModeEnabled) {
      stopGesture("Standby");
    } else {
      await startGesture();
    }
  }, [startGesture, stopGesture]);

  /** Inject a validated gesture event (used by Playwright E2E and keyboard/dev testing). */
  const injectGestureEvent = useCallback(
    (ev: GestureEvent) => {
      handleGestureEvent(ev);
    },
    [handleGestureEvent],
  );

  const exportRecordedFixture = useCallback((): string => {
    const json = JSON.stringify(recordedFixturesRef.current, null, 2);
    recordedFixturesRef.current = [];
    return json;
  }, []);

  const bindVoiceTranscript = useCallback((transcript: string, speechStartMs: number) => {
    const result = targetBufferRef.current.bindTranscript(transcript, speechStartMs);
    useGestureStore.getState().setBoundVoiceTargetId(result.targetId);
    return result;
  }, []);

  // Subscribe to single CameraManager truth for CAMERA LIVE chip
  useEffect(() => {
    return cameraManager.subscribe((snap) => {
      useGestureStore.getState().setCameraMeta(snap.status, snap.liveTrackCount > 0, snap.errorMessage);
    });
  }, []);

  // Immediately release gesture consumer on Sentinel lock
  useEffect(() => {
    if (locked && activeRef.current) {
      stopGesture("Session locked — camera released");
    }
  }, [locked, stopGesture]);

  // Direct input disarm + hidden-tab pause / 60 s camera release + emergency stop hotkey (Ctrl+Shift+G)
  useEffect(() => {
    const onDirectInput = () => {
      machineRef.current.notifyDirectInput(performance.now());
    };
    const onVisibility = () => {
      if (document.hidden) {
        cancelFramePump();
        if (activeRef.current && hiddenTimerRef.current === null) {
          hiddenTimerRef.current = window.setTimeout(() => {
            hiddenTimerRef.current = null;
            stopGesture("Hidden tab timeout — camera released");
          }, DEFAULT_GESTURE_CONFIG.hiddenReleaseMs);
        }
      } else {
        if (hiddenTimerRef.current !== null) {
          window.clearTimeout(hiddenTimerRef.current);
          hiddenTimerRef.current = null;
        }
        if (activeRef.current && workerReadyRef.current) {
          pumpFrameRef.current();
        }
      }
    };
    const onHotkey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "g") {
        e.preventDefault();
        if (activeRef.current || cameraManager.isLive()) {
          stopGesture("Camera stopped by hotkey");
        }
      }
    };

    window.addEventListener("pointerdown", onDirectInput, { passive: true });
    window.addEventListener("keydown", onDirectInput, { passive: true });
    window.addEventListener("keydown", onHotkey);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pointerdown", onDirectInput);
      window.removeEventListener("keydown", onDirectInput);
      window.removeEventListener("keydown", onHotkey);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [cancelFramePump, stopGesture]);

  // Guarantee cleanup on unmount
  useEffect(() => {
    return () => {
      if (activeRef.current) stopGesture("Unmounted");
    };
  }, [stopGesture]);

  return {
    videoRef,
    overlayCanvasRef,
    reticleRef,
    startGesture,
    stopGesture,
    toggleGesture,
    injectGestureEvent,
    exportRecordedFixture,
    bindVoiceTranscript,
  };
}
