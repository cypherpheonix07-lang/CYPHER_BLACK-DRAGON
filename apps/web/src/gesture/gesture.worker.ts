/// <reference lib="webworker" />
import { FilesetResolver, GestureRecognizer } from "@mediapipe/tasks-vision";
import { DEFAULT_GESTURE_CONFIG } from "./config";
import type { MainToWorkerMessage, NormalizedHandResult, WorkerToMainMessage } from "./protocol";

let recognizer: GestureRecognizer | null = null;
let lastTimestampMs = 0;
let lastLumaCheckMs = 0;
let lastMeanLuma: number | null = null;
let lumaCanvas: OffscreenCanvas | null = null;
let lumaCtx: OffscreenCanvasRenderingContext2D | null = null;

function post(msg: WorkerToMainMessage): void {
  self.postMessage(msg);
}

function measureMeanLuma(bitmap: ImageBitmap, nowMs: number): number | null {
  if (nowMs - lastLumaCheckMs < 1000 && lastMeanLuma !== null) {
    return lastMeanLuma;
  }
  if (typeof OffscreenCanvas === "undefined") {
    return null;
  }
  try {
    if (!lumaCanvas) {
      lumaCanvas = new OffscreenCanvas(32, 24);
      lumaCtx = lumaCanvas.getContext("2d", { willReadFrequently: true });
    }
    if (!lumaCtx) return null;
    lumaCtx.drawImage(bitmap, 0, 0, 32, 24);
    const { data } = lumaCtx.getImageData(0, 0, 32, 24);
    let sum = 0;
    const pixels = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    }
    lastMeanLuma = Math.round(sum / Math.max(1, pixels));
    lastLumaCheckMs = nowMs;
    return lastMeanLuma;
  } catch {
    return null;
  }
}

function disposeRecognizer(): void {
  if (recognizer) {
    try {
      recognizer.close();
    } catch {
      // ignore close errors
    }
    recognizer = null;
  }
  lastTimestampMs = 0;
  lastLumaCheckMs = 0;
  lastMeanLuma = null;
}

self.onmessage = async (event: MessageEvent<MainToWorkerMessage>) => {
  const msg = event.data;

  if (msg.type === "dispose") {
    disposeRecognizer();
    post({ type: "disposed" });
    return;
  }

  if (msg.type === "init") {
    disposeRecognizer();
    const wasmAbsUrl = new URL(msg.wasmUrl, self.location.origin).href;
    const modelAbsUrl = new URL(msg.modelUrl, self.location.origin).href;

    const createWithDelegate = async (
      fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
      delegate: "CPU" | "GPU",
    ) =>
      GestureRecognizer.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: modelAbsUrl,
          delegate,
        },
        runningMode: "VIDEO",
        numHands: msg.numHands ?? 2,
      });

    try {
      const fileset = await FilesetResolver.forVisionTasks(wasmAbsUrl, true);
      if (msg.delegate === "GPU") {
        try {
          recognizer = await createWithDelegate(fileset, "GPU");
          post({ type: "ready", delegate: "GPU", fellBackFromGpu: false });
          return;
        } catch (gpuErr) {
          disposeRecognizer();
          const reason =
            gpuErr instanceof Error ? gpuErr.message : "GPU delegate initialization failed";
          recognizer = await createWithDelegate(fileset, "CPU");
          post({
            type: "ready",
            delegate: "CPU",
            fellBackFromGpu: true,
            fallbackReason: reason,
          });
          return;
        }
      }

      recognizer = await createWithDelegate(fileset, "CPU");
      post({ type: "ready", delegate: "CPU", fellBackFromGpu: false });
    } catch (err) {
      disposeRecognizer();
      post({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to initialize GestureRecognizer",
        fatal: true,
      });
    }
    return;
  }

  if (msg.type === "frame") {
    const bitmap = msg.bitmap;
    if (!recognizer) {
      bitmap.close();
      return;
    }

    const start = performance.now();
    // Strictly increasing timestamps required by MediaPipe VIDEO mode
    const ts = msg.timestamp > lastTimestampMs ? msg.timestamp : lastTimestampMs + 1;
    lastTimestampMs = ts;

    try {
      const meanLuma = measureMeanLuma(bitmap, ts);
      const raw = recognizer.recognizeForVideo(bitmap, ts);
      const hands: NormalizedHandResult[] = [];

      const count = raw.landmarks?.length ?? 0;
      for (let i = 0; i < count; i++) {
        const handed = raw.handednesses?.[i]?.[0];
        const gest = raw.gestures?.[i]?.[0];
        hands.push({
          landmarks: (raw.landmarks[i] ?? []).map((p) => ({ x: p.x, y: p.y, z: p.z })),
          worldLandmarks: (raw.worldLandmarks?.[i] ?? []).map((p) => ({ x: p.x, y: p.y, z: p.z })),
          handedness: handed?.categoryName === "Left" ? "Left" : "Right",
          handednessScore: handed?.score ?? 0,
          gestureName: gest?.categoryName ?? "None",
          gestureScore: gest?.score ?? 0,
        });
      }

      post({
        type: "result",
        timestamp: ts,
        captureTime: msg.captureTime,
        inferenceMs: performance.now() - start,
        hands,
        meanLuma,
        lowLight:
          meanLuma !== null && meanLuma < DEFAULT_GESTURE_CONFIG.lowLightLumaThreshold,
      });
    } catch (err) {
      post({
        type: "error",
        message: err instanceof Error ? err.message : "Gesture inference failed",
        fatal: false,
      });
    } finally {
      bitmap.close();
    }
  }
};
