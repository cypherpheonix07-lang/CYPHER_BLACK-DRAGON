export type CameraLifecycleStatus =
  | "unavailable"
  | "permission_required"
  | "in_use"
  | "connected"
  | "initialising"
  | "active"
  | "suspended"
  | "error";

export type GestureName =
  | "POINT"
  | "PINCH"
  | "OPEN_PALM"
  | "SWIPE"
  | "FIST"
  | "TWO_HAND_ZOOM"
  | "THUMB_UP"
  | "THUMB_DOWN";

export type GesturePhase = "start" | "update" | "end" | "cancel";
export type HandednessLabel = "Left" | "Right" | "Both";
export type GestureRiskTier = "T0" | "T1" | "T2";

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface NormalizedHandResult {
  landmarks: Point3D[];
  worldLandmarks: Point3D[];
  handedness: "Left" | "Right";
  handednessScore: number;
  gestureName: string;
  gestureScore: number;
}

export interface GestureEvent {
  type: "gesture.detected";
  gesture: GestureName;
  phase: GesturePhase;
  confidence: number; // 0..1
  handedness: HandednessLabel;
  position: { x: number; y: number }; // viewport 0..1 after mirroring and mapping
  targetId: string | null;
  timestamp: number; // performance.now()
  direction?: "left" | "right";
  scale?: number;
  progress?: number; // 0..1 for hold/dwell feedback
}

export type CapturePreset = "balanced" | "two-hand";

export interface CapturePresetSpec {
  id: CapturePreset;
  label: string;
  width: number;
  height: number;
  numHands: 1 | 2;
}

export const CAPTURE_PRESETS: Record<CapturePreset, CapturePresetSpec> = {
  balanced: { id: "balanced", label: "BALANCED (320×240 · 1H)", width: 320, height: 240, numHands: 1 },
  "two-hand": { id: "two-hand", label: "TWO-HAND (640×480 · 2H)", width: 640, height: 480, numHands: 2 },
};

export type MainToWorkerMessage =
  | { type: "init"; wasmUrl: string; modelUrl: string; delegate: "CPU" | "GPU"; numHands?: 1 | 2 }
  | { type: "frame"; bitmap: ImageBitmap; timestamp: number; captureTime?: number }
  | { type: "dispose" };

export type WorkerToMainMessage =
  | {
      type: "ready";
      delegate: "CPU" | "GPU";
      fellBackFromGpu?: boolean;
      fallbackReason?: string;
    }
  | {
      type: "result";
      timestamp: number;
      captureTime?: number;
      inferenceMs: number;
      hands: NormalizedHandResult[];
      meanLuma: number | null;
      lowLight: boolean;
    }
  | { type: "error"; message: string; fatal: boolean }
  | { type: "disposed" };

export function isWorkerToMainMessage(value: unknown): value is WorkerToMainMessage {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  if (v.type === "ready") {
    const validDelegate = v.delegate === "CPU" || v.delegate === "GPU";
    const validFallbackFlag =
      v.fellBackFromGpu === undefined || typeof v.fellBackFromGpu === "boolean";
    const validFallbackReason =
      v.fallbackReason === undefined || typeof v.fallbackReason === "string";
    return validDelegate && validFallbackFlag && validFallbackReason;
  }
  if (v.type === "disposed") return true;
  if (v.type === "error") {
    return typeof v.message === "string" && typeof v.fatal === "boolean";
  }
  if (v.type === "result") {
    return (
      typeof v.timestamp === "number" &&
      Number.isFinite(v.timestamp) &&
      typeof v.inferenceMs === "number" &&
      Array.isArray(v.hands) &&
      typeof v.lowLight === "boolean" &&
      (v.meanLuma === null || (typeof v.meanLuma === "number" && Number.isFinite(v.meanLuma)))
    );
  }
  return false;
}

export function isGestureEvent(value: unknown): value is GestureEvent {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  const validGestures: ReadonlySet<string> = new Set([
    "POINT",
    "PINCH",
    "OPEN_PALM",
    "SWIPE",
    "FIST",
    "TWO_HAND_ZOOM",
    "THUMB_UP",
    "THUMB_DOWN",
  ]);
  const validPhases: ReadonlySet<string> = new Set(["start", "update", "end", "cancel"]);
  const validHands: ReadonlySet<string> = new Set(["Left", "Right", "Both"]);
  const pos = v.position as Record<string, unknown> | undefined;
  return (
    v.type === "gesture.detected" &&
    typeof v.gesture === "string" &&
    validGestures.has(v.gesture) &&
    typeof v.phase === "string" &&
    validPhases.has(v.phase) &&
    typeof v.confidence === "number" &&
    Number.isFinite(v.confidence) &&
    v.confidence >= 0 &&
    v.confidence <= 1 &&
    typeof v.handedness === "string" &&
    validHands.has(v.handedness) &&
    Boolean(pos && typeof pos.x === "number" && typeof pos.y === "number") &&
    (v.targetId === null || typeof v.targetId === "string") &&
    typeof v.timestamp === "number" &&
    Number.isFinite(v.timestamp)
  );
}
