import { DEFAULT_GESTURE_CONFIG, type GestureConfig } from "./config";
import type { NormalizedHandResult, Point3D } from "./protocol";

export interface HandFeatures {
  handedness: "Left" | "Right";
  handednessScore: number;
  palmSizeWorld: number;
  pinchRatio: number;
  palmCenterRaw: { x: number; y: number };
  cursorRaw: { x: number; y: number };
  inActiveZone: boolean;
  indexExtended: boolean;
  middleExtended: boolean;
  ringExtended: boolean;
  pinkyExtended: boolean;
  isPointPose: boolean;
  gestureName: string;
  gestureScore: number;
}

export function dist3(a: Point3D, b: Point3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * Map a raw camera x,y (0..1) into mirrored viewport coordinates (0..1)
 * using the central activeZoneFraction of the camera frame.
 */
export function mapActiveZoneToViewport(
  rawX: number,
  rawY: number,
  activeZoneFraction = DEFAULT_GESTURE_CONFIG.activeZoneFraction,
): { x: number; y: number; inActiveZone: boolean } {
  const mirroredX = 1 - rawX;
  const margin = (1 - activeZoneFraction) / 2;
  const inActiveZone =
    mirroredX >= margin &&
    mirroredX <= 1 - margin &&
    rawY >= margin &&
    rawY <= 1 - margin;
  const x = Math.max(0, Math.min(1, (mirroredX - margin) / activeZoneFraction));
  const y = Math.max(0, Math.min(1, (rawY - margin) / activeZoneFraction));
  return { x, y, inActiveZone };
}

/** Determine whether a finger (non-thumb) is extended via tip-vs-PIP distance from wrist L0. */
function isFingerExtended(landmarks: Point3D[], tipIdx: number, pipIdx: number): boolean {
  const wrist = landmarks[0];
  const tip = landmarks[tipIdx];
  const pip = landmarks[pipIdx];
  if (!wrist || !tip || !pip) return false;
  return dist3(wrist, tip) > dist3(wrist, pip) * 1.12;
}

/**
 * Extract scale-invariant features from a MediaPipe GestureRecognizer hand result.
 * Uses world landmarks for palm-normalized pinch ratio so distance from camera does not skew clicks.
 */
export function extractHandFeatures(
  hand: NormalizedHandResult,
  config: GestureConfig = DEFAULT_GESTURE_CONFIG,
): HandFeatures | null {
  const lm = hand.landmarks;
  if (!lm || lm.length < 21) return null;

  const wlm = hand.worldLandmarks && hand.worldLandmarks.length >= 21 ? hand.worldLandmarks : lm;
  const palmSizeWorld = Math.max(1e-4, dist3(wlm[0], wlm[9]));
  const pinchDistWorld = dist3(wlm[4], wlm[8]);
  const pinchRatio = pinchDistWorld / palmSizeWorld;

  const indexTip = lm[8];
  const palmCenter = lm[9];
  const mappedCursor = mapActiveZoneToViewport(indexTip.x, indexTip.y, config.activeZoneFraction);
  const mappedPalm = mapActiveZoneToViewport(palmCenter.x, palmCenter.y, config.activeZoneFraction);

  const indexExtended = isFingerExtended(lm, 8, 6);
  const middleExtended = isFingerExtended(lm, 12, 10);
  const ringExtended = isFingerExtended(lm, 16, 14);
  const pinkyExtended = isFingerExtended(lm, 20, 18);
  const isPointPose = indexExtended && !middleExtended && !ringExtended && !pinkyExtended;

  const handedness: "Left" | "Right" = config.flipHandedness
    ? hand.handedness === "Left"
      ? "Right"
      : "Left"
    : hand.handedness;

  return {
    handedness,
    handednessScore: hand.handednessScore,
    palmSizeWorld,
    pinchRatio,
    palmCenterRaw: { x: mappedPalm.x, y: mappedPalm.y },
    cursorRaw: { x: mappedCursor.x, y: mappedCursor.y },
    inActiveZone: mappedPalm.inActiveZone || mappedCursor.inActiveZone,
    indexExtended,
    middleExtended,
    ringExtended,
    pinkyExtended,
    isPointPose,
    gestureName: hand.gestureName,
    gestureScore: hand.gestureScore,
  };
}
