/**
 * Centralized gesture engine thresholds (starting values per Master Prompt v2 §6.5).
 * Calibrate on physical laptop camera hardware during HUMAN CHECK.
 */
export interface GestureConfig {
  /** Central active-zone fraction of camera frame mapped to full viewport (0..1). */
  activeZoneFraction: number;
  /** Flip Left/Right handedness labels if calibrated opposite on the operator's camera. */
  flipHandedness: boolean;
  /** One Euro filter parameters in CSS pixels. */
  oneEuro: {
    minCutoff: number;
    beta: number;
    dCutoff: number;
  };
  /** World-landmark palm-normalized pinch hysteresis ratios (|L4-L8| / |L0-L9|). */
  pinch: {
    downRatio: number;
    upRatio: number;
    confirmFrames: number;
    prePinchHistoryMs: number;
  };
  /** Arming, disarming, and loss cancellation timers (ms). */
  arming: {
    zoneHoldMs: number;
    pointerDisarmMs: number;
    trackingLostCancelMs: number;
  };
  /** Dwell highlight timer (never auto-activates). */
  pointDwellMs: number;
  /** Still Open Palm barge-in hold threshold. */
  openPalm: {
    minScore: number;
    stillMs: number;
    maxSpeedPerSec: number;
    cooldownMs: number;
  };
  /** Horizontal swipe detection over active zone. */
  swipe: {
    windowMs: number;
    minZoneDelta: number;
    axisRatio: number;
    cooldownMs: number;
    returnSuppressMs: number;
  };
  /** Closed fist hold to toggle mic mute / dismiss non-critical overlay. */
  fist: {
    minScore: number;
    holdMs: number;
    cooldownMs: number;
  };
  /** Thumbs up / down hold to rate reply or accept T1 suggestion. */
  thumb: {
    minScore: number;
    holdMs: number;
    cooldownMs: number;
  };
  /** Two-hand zoom clamping. */
  zoom: {
    minScale: number;
    maxScale: number;
  };
  /** Low-light warning threshold (mean luma 0..255 on 32x24 downscale). */
  lowLightLumaThreshold: number;
  /** Worker watchdog timeout before single restart attempt. */
  workerWatchdogMs: number;
  /** Hidden-tab grace before releasing camera tracks. */
  hiddenReleaseMs: number;
}

export const DEFAULT_GESTURE_CONFIG: GestureConfig = {
  activeZoneFraction: 0.7,
  flipHandedness: false,
  oneEuro: {
    minCutoff: 1.0,
    beta: 0.007,
    dCutoff: 1.0,
  },
  pinch: {
    downRatio: 0.25,
    upRatio: 0.4,
    confirmFrames: 2,
    prePinchHistoryMs: 100,
  },
  arming: {
    zoneHoldMs: 200,
    pointerDisarmMs: 1000,
    trackingLostCancelMs: 300,
  },
  pointDwellMs: 600,
  openPalm: {
    minScore: 0.7,
    stillMs: 300,
    maxSpeedPerSec: 0.35,
    cooldownMs: 900,
  },
  swipe: {
    windowMs: 250,
    minZoneDelta: 0.25,
    axisRatio: 2.0,
    cooldownMs: 600,
    returnSuppressMs: 650,
  },
  fist: {
    minScore: 0.7,
    holdMs: 800,
    cooldownMs: 1200,
  },
  thumb: {
    minScore: 0.8,
    holdMs: 1000,
    cooldownMs: 1200,
  },
  zoom: {
    minScale: 0.5,
    maxScale: 3.0,
  },
  lowLightLumaThreshold: 48,
  workerWatchdogMs: 2000,
  hiddenReleaseMs: 60000,
};
