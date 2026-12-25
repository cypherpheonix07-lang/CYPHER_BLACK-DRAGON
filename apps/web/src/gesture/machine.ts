import { DEFAULT_GESTURE_CONFIG, type GestureConfig } from "./config";
import { extractHandFeatures, type HandFeatures } from "./features";
import { CursorHistoryBuffer, OneEuroFilter2D } from "./filters";
import type { GestureEvent, NormalizedHandResult } from "./protocol";

export interface MachineOutput {
  events: GestureEvent[];
  cursor: { x: number; y: number } | null;
  armed: boolean;
  activeHandCount: number;
  primaryHandedness: "Left" | "Right" | "Both" | null;
  primaryConfidence: number;
  pinching: boolean;
  dwellProgress: number;
  holdProgress: number;
}

interface PalmHistoryEntry {
  x: number;
  y: number;
  timestamp: number;
}

/**
 * Pure, deterministic gesture state machine (zero DOM / React dependencies).
 * Enforces arming delay, mouse/keyboard disarm window, pinch hysteresis,
 * lost-hand cancellation, swipe cooldown & return-stroke suppression, and holds.
 */
export class GestureStateMachine {
  private readonly cursorFilter: OneEuroFilter2D;
  private readonly cursorHistory: CursorHistoryBuffer;

  private lastPointerOrKeyMs = -Infinity;
  private zoneEnterMs: number | null = null;
  private armed = false;

  private lastSeenHandMs: number | null = null;
  private lostHandled = false;

  private pinchDownFrames = 0;
  private pinching = false;
  private lastCursor: { x: number; y: number } = { x: 0.5, y: 0.5 };

  private pointDwellStartMs: number | null = null;
  private pointDwellTargetId: string | null = null;
  private pointDwellEmitted = false;

  private palmHistory: PalmHistoryEntry[] = [];
  private lastSwipeMs = -Infinity;
  private lastSwipeDir: "left" | "right" | null = null;

  private openPalmStartMs: number | null = null;
  private lastOpenPalmFireMs = -Infinity;

  private fistStartMs: number | null = null;
  private lastFistFireMs = -Infinity;

  private thumbStartMs: number | null = null;
  private thumbKind: "THUMB_UP" | "THUMB_DOWN" | null = null;
  private lastThumbFireMs = -Infinity;

  private twoHandBaseDist: number | null = null;
  private twoHandActive = false;

  constructor(private readonly config: GestureConfig = DEFAULT_GESTURE_CONFIG) {
    this.cursorFilter = new OneEuroFilter2D(
      config.oneEuro.minCutoff,
      config.oneEuro.beta,
      config.oneEuro.dCutoff,
    );
    this.cursorHistory = new CursorHistoryBuffer(450);
  }

  /** Disarm gesture actuation for 1 s after direct mouse or keyboard interaction. */
  notifyDirectInput(timestampMs: number): void {
    this.lastPointerOrKeyMs = timestampMs;
    this.zoneEnterMs = null;
    this.armed = false;
    this.pointDwellStartMs = null;
    this.pointDwellEmitted = false;
  }

  reset(): void {
    this.cursorFilter.reset();
    this.cursorHistory.clear();
    this.zoneEnterMs = null;
    this.armed = false;
    this.lastSeenHandMs = null;
    this.lostHandled = false;
    this.pinchDownFrames = 0;
    this.pinching = false;
    this.pointDwellStartMs = null;
    this.pointDwellTargetId = null;
    this.pointDwellEmitted = false;
    this.palmHistory = [];
    this.openPalmStartMs = null;
    this.fistStartMs = null;
    this.thumbStartMs = null;
    this.thumbKind = null;
    this.twoHandBaseDist = null;
    this.twoHandActive = false;
  }

  private cancelInFlight(timestamp: number): GestureEvent[] {
    const events: GestureEvent[] = [];
    if (this.pinching) {
      this.pinching = false;
      this.pinchDownFrames = 0;
      events.push({
        type: "gesture.detected",
        gesture: "PINCH",
        phase: "cancel",
        confidence: 0,
        handedness: "Right",
        position: { ...this.lastCursor },
        targetId: this.pointDwellTargetId,
        timestamp,
      });
    }
    if (this.twoHandActive) {
      this.twoHandActive = false;
      this.twoHandBaseDist = null;
      events.push({
        type: "gesture.detected",
        gesture: "TWO_HAND_ZOOM",
        phase: "cancel",
        confidence: 0,
        handedness: "Both",
        position: { ...this.lastCursor },
        targetId: null,
        timestamp,
      });
    }
    this.pointDwellStartMs = null;
    this.pointDwellEmitted = false;
    this.openPalmStartMs = null;
    this.fistStartMs = null;
    this.thumbStartMs = null;
    this.thumbKind = null;
    this.palmHistory = [];
    this.zoneEnterMs = null;
    this.armed = false;
    return events;
  }

  processFrame(
    hands: NormalizedHandResult[],
    timestampMs: number,
    viewportWidth = 1280,
    viewportHeight = 720,
    resolveTargetId: (pos: { x: number; y: number }) => string | null = () => null,
  ): MachineOutput {
    const features: HandFeatures[] = [];
    for (const h of hands) {
      const f = extractHandFeatures(h, this.config);
      if (f) features.push(f);
    }

    // No hands present -> check lost-hand cancellation (never commits)
    if (features.length === 0) {
      const events: GestureEvent[] = [];
      if (
        this.lastSeenHandMs !== null &&
        !this.lostHandled &&
        timestampMs - this.lastSeenHandMs >= this.config.arming.trackingLostCancelMs
      ) {
        this.lostHandled = true;
        events.push(...this.cancelInFlight(timestampMs));
      }
      return {
        events,
        cursor: null,
        armed: false,
        activeHandCount: 0,
        primaryHandedness: null,
        primaryConfidence: 0,
        pinching: this.pinching,
        dwellProgress: 0,
        holdProgress: 0,
      };
    }

    this.lastSeenHandMs = timestampMs;
    this.lostHandled = false;

    const events: GestureEvent[] = [];
    const primary = features[0];
    const vw = Math.max(1, viewportWidth);
    const vh = Math.max(1, viewportHeight);

    // Filter cursor in CSS pixels per §6.5
    const smoothedPx = this.cursorFilter.filter(
      primary.cursorRaw.x * vw,
      primary.cursorRaw.y * vh,
      timestampMs,
    );
    const cursor = {
      x: Math.max(0, Math.min(1, smoothedPx.x / vw)),
      y: Math.max(0, Math.min(1, smoothedPx.y / vh)),
    };
    this.lastCursor = cursor;
    this.cursorHistory.push(cursor.x, cursor.y, timestampMs);

    const directInputCooling =
      timestampMs - this.lastPointerOrKeyMs < this.config.arming.pointerDisarmMs;

    if (!primary.inActiveZone || directInputCooling) {
      this.zoneEnterMs = null;
      this.armed = false;
      this.pointDwellStartMs = null;
      this.pointDwellEmitted = false;
      return {
        events,
        cursor,
        armed: false,
        activeHandCount: features.length,
        primaryHandedness: primary.handedness,
        primaryConfidence: primary.handednessScore,
        pinching: false,
        dwellProgress: 0,
        holdProgress: 0,
      };
    }

    if (this.zoneEnterMs === null) {
      this.zoneEnterMs = timestampMs;
    }
    this.armed = timestampMs - this.zoneEnterMs >= this.config.arming.zoneHoldMs;

    if (!this.armed) {
      return {
        events,
        cursor,
        armed: false,
        activeHandCount: features.length,
        primaryHandedness: primary.handedness,
        primaryConfidence: primary.handednessScore,
        pinching: false,
        dwellProgress: 0,
        holdProgress: 0,
      };
    }

    // Track palm velocity history for swipe vs still Open Palm discrimination
    this.palmHistory.push({
      x: primary.palmCenterRaw.x,
      y: primary.palmCenterRaw.y,
      timestamp: timestampMs,
    });
    const histCutoff = timestampMs - Math.max(this.config.swipe.windowMs, this.config.openPalm.stillMs) - 100;
    while (this.palmHistory.length > 0 && this.palmHistory[0].timestamp < histCutoff) {
      this.palmHistory.shift();
    }

    // 1. Two-hand pinch zoom (when both hands are pinching)
    if (features.length >= 2) {
      const f0 = features[0];
      const f1 = features[1];
      const bothPinching =
        f0.pinchRatio < this.config.pinch.downRatio &&
        f1.pinchRatio < this.config.pinch.downRatio;
      const handDist = Math.hypot(
        f0.palmCenterRaw.x - f1.palmCenterRaw.x,
        f0.palmCenterRaw.y - f1.palmCenterRaw.y,
      );
      if (bothPinching && handDist > 0.02) {
        if (!this.twoHandActive || this.twoHandBaseDist === null) {
          this.twoHandActive = true;
          this.twoHandBaseDist = handDist;
          events.push({
            type: "gesture.detected",
            gesture: "TWO_HAND_ZOOM",
            phase: "start",
            confidence: Math.min(f0.handednessScore, f1.handednessScore),
            handedness: "Both",
            position: {
              x: (f0.palmCenterRaw.x + f1.palmCenterRaw.x) / 2,
              y: (f0.palmCenterRaw.y + f1.palmCenterRaw.y) / 2,
            },
            targetId: null,
            timestamp: timestampMs,
            scale: 1,
          });
        } else {
          const rawScale = handDist / Math.max(0.02, this.twoHandBaseDist);
          const scale = Math.max(
            this.config.zoom.minScale,
            Math.min(this.config.zoom.maxScale, rawScale),
          );
          events.push({
            type: "gesture.detected",
            gesture: "TWO_HAND_ZOOM",
            phase: "update",
            confidence: Math.min(f0.handednessScore, f1.handednessScore),
            handedness: "Both",
            position: {
              x: (f0.palmCenterRaw.x + f1.palmCenterRaw.x) / 2,
              y: (f0.palmCenterRaw.y + f1.palmCenterRaw.y) / 2,
            },
            targetId: null,
            timestamp: timestampMs,
            scale,
          });
        }
        return {
          events,
          cursor,
          armed: true,
          activeHandCount: features.length,
          primaryHandedness: "Both",
          primaryConfidence: Math.min(f0.handednessScore, f1.handednessScore),
          pinching: false,
          dwellProgress: 0,
          holdProgress: 0,
        };
      } else if (this.twoHandActive) {
        this.twoHandActive = false;
        this.twoHandBaseDist = null;
        events.push({
          type: "gesture.detected",
          gesture: "TWO_HAND_ZOOM",
          phase: "end",
          confidence: Math.min(f0.handednessScore, f1.handednessScore),
          handedness: "Both",
          position: cursor,
          targetId: null,
          timestamp: timestampMs,
        });
      }
    } else if (this.twoHandActive) {
      this.twoHandActive = false;
      this.twoHandBaseDist = null;
      events.push({
        type: "gesture.detected",
        gesture: "TWO_HAND_ZOOM",
        phase: "end",
        confidence: primary.handednessScore,
        handedness: primary.handedness,
        position: cursor,
        targetId: null,
        timestamp: timestampMs,
      });
    }

    // 2. Pinch hysteresis (down < 0.25 for 2 frames, up > 0.40)
    const targetIdNow = resolveTargetId(cursor);
    if (!this.pinching) {
      if (primary.pinchRatio < this.config.pinch.downRatio) {
        this.pinchDownFrames += 1;
        if (this.pinchDownFrames >= this.config.pinch.confirmFrames) {
          this.pinching = true;
          const anchor =
            this.cursorHistory.getAtOffset(timestampMs, this.config.pinch.prePinchHistoryMs) ?? cursor;
          const anchorTarget = resolveTargetId(anchor);
          this.pointDwellTargetId = anchorTarget;
          events.push({
            type: "gesture.detected",
            gesture: "PINCH",
            phase: "start",
            confidence: primary.handednessScore,
            handedness: primary.handedness,
            position: anchor,
            targetId: anchorTarget,
            timestamp: timestampMs,
          });
        }
      } else {
        this.pinchDownFrames = 0;
      }
    } else {
      if (primary.pinchRatio > this.config.pinch.upRatio) {
        this.pinching = false;
        this.pinchDownFrames = 0;
        events.push({
          type: "gesture.detected",
          gesture: "PINCH",
          phase: "end",
          confidence: primary.handednessScore,
          handedness: primary.handedness,
          position: cursor,
          targetId: this.pointDwellTargetId ?? targetIdNow,
          timestamp: timestampMs,
        });
      } else {
        events.push({
          type: "gesture.detected",
          gesture: "PINCH",
          phase: "update",
          confidence: primary.handednessScore,
          handedness: primary.handedness,
          position: cursor,
          targetId: this.pointDwellTargetId ?? targetIdNow,
          timestamp: timestampMs,
        });
      }
    }

    // 3. Point dwell (highlight only, never activates)
    let dwellProgress = 0;
    if (!this.pinching && primary.isPointPose) {
      if (targetIdNow !== this.pointDwellTargetId) {
        this.pointDwellTargetId = targetIdNow;
        this.pointDwellStartMs = targetIdNow ? timestampMs : null;
        this.pointDwellEmitted = false;
      }
      if (targetIdNow && this.pointDwellStartMs !== null) {
        const elapsed = timestampMs - this.pointDwellStartMs;
        dwellProgress = Math.max(0, Math.min(1, elapsed / this.config.pointDwellMs));
        if (elapsed >= this.config.pointDwellMs && !this.pointDwellEmitted) {
          this.pointDwellEmitted = true;
          events.push({
            type: "gesture.detected",
            gesture: "POINT",
            phase: "end",
            confidence: primary.handednessScore,
            handedness: primary.handedness,
            position: cursor,
            targetId: targetIdNow,
            timestamp: timestampMs,
            progress: 1,
          });
        }
      }
    } else if (!this.pinching) {
      this.pointDwellStartMs = null;
      this.pointDwellTargetId = targetIdNow;
      this.pointDwellEmitted = false;
    }

    // 4. Swipe vs still Open Palm
    let holdProgress = 0;
    const isOpenPalm =
      primary.gestureName === "Open_Palm" && primary.gestureScore >= this.config.openPalm.minScore;

    if (isOpenPalm) {
      const oldestInSwipeWin = this.palmHistory.find(
        (p) => timestampMs - p.timestamp <= this.config.swipe.windowMs,
      );
      let palmSpeedPerSec = 0;
      let swiped = false;

      if (oldestInSwipeWin && timestampMs > oldestInSwipeWin.timestamp) {
        const dtSec = (timestampMs - oldestInSwipeWin.timestamp) / 1000;
        const dx = primary.palmCenterRaw.x - oldestInSwipeWin.x;
        const dy = primary.palmCenterRaw.y - oldestInSwipeWin.y;
        palmSpeedPerSec = Math.hypot(dx, dy) / Math.max(0.016, dtSec);

        const dir: "left" | "right" = dx >= 0 ? "right" : "left";
        const isOppositeReturn =
          this.lastSwipeDir !== null &&
          dir !== this.lastSwipeDir &&
          timestampMs - this.lastSwipeMs < this.config.swipe.returnSuppressMs;

        if (
          Math.abs(dx) >= this.config.swipe.minZoneDelta &&
          Math.abs(dx) > this.config.swipe.axisRatio * Math.abs(dy) &&
          timestampMs - this.lastSwipeMs >= this.config.swipe.cooldownMs &&
          !isOppositeReturn
        ) {
          swiped = true;
          this.lastSwipeMs = timestampMs;
          this.lastSwipeDir = dir;
          this.openPalmStartMs = null;
          this.palmHistory = [];
          events.push({
            type: "gesture.detected",
            gesture: "SWIPE",
            phase: "end",
            confidence: primary.gestureScore,
            handedness: primary.handedness,
            position: cursor,
            targetId: null,
            timestamp: timestampMs,
            direction: dir,
          });
        }
      }

      if (!swiped && palmSpeedPerSec <= this.config.openPalm.maxSpeedPerSec) {
        if (this.openPalmStartMs === null) this.openPalmStartMs = timestampMs;
        const elapsed = timestampMs - this.openPalmStartMs;
        holdProgress = Math.max(holdProgress, Math.min(1, elapsed / this.config.openPalm.stillMs));
        if (
          elapsed >= this.config.openPalm.stillMs &&
          timestampMs - this.lastOpenPalmFireMs >= this.config.openPalm.cooldownMs
        ) {
          this.lastOpenPalmFireMs = timestampMs;
          this.openPalmStartMs = null;
          events.push({
            type: "gesture.detected",
            gesture: "OPEN_PALM",
            phase: "end",
            confidence: primary.gestureScore,
            handedness: primary.handedness,
            position: cursor,
            targetId: null,
            timestamp: timestampMs,
            progress: 1,
          });
        }
      } else if (palmSpeedPerSec > this.config.openPalm.maxSpeedPerSec) {
        this.openPalmStartMs = null;
      }
    } else {
      this.openPalmStartMs = null;
    }

    // 5. Closed Fist hold (toggle mic mute / dismiss non-critical overlay)
    const isFist =
      primary.gestureName === "Closed_Fist" && primary.gestureScore >= this.config.fist.minScore;
    if (isFist) {
      if (this.fistStartMs === null) this.fistStartMs = timestampMs;
      const elapsed = timestampMs - this.fistStartMs;
      holdProgress = Math.max(holdProgress, Math.min(1, elapsed / this.config.fist.holdMs));
      if (
        elapsed >= this.config.fist.holdMs &&
        timestampMs - this.lastFistFireMs >= this.config.fist.cooldownMs
      ) {
        this.lastFistFireMs = timestampMs;
        this.fistStartMs = null;
        events.push({
          type: "gesture.detected",
          gesture: "FIST",
          phase: "end",
          confidence: primary.gestureScore,
          handedness: primary.handedness,
          position: cursor,
          targetId: null,
          timestamp: timestampMs,
          progress: 1,
        });
      }
    } else {
      this.fistStartMs = null;
    }

    // 6. Thumb Up / Down hold (rate reply / accept T1 suggestion)
    const isThumbUp =
      primary.gestureName === "Thumb_Up" && primary.gestureScore >= this.config.thumb.minScore;
    const isThumbDown =
      primary.gestureName === "Thumb_Down" && primary.gestureScore >= this.config.thumb.minScore;
    const currentThumb: "THUMB_UP" | "THUMB_DOWN" | null = isThumbUp
      ? "THUMB_UP"
      : isThumbDown
        ? "THUMB_DOWN"
        : null;

    if (currentThumb) {
      if (this.thumbKind !== currentThumb || this.thumbStartMs === null) {
        this.thumbKind = currentThumb;
        this.thumbStartMs = timestampMs;
      }
      const elapsed = timestampMs - this.thumbStartMs;
      holdProgress = Math.max(holdProgress, Math.min(1, elapsed / this.config.thumb.holdMs));
      if (
        elapsed >= this.config.thumb.holdMs &&
        timestampMs - this.lastThumbFireMs >= this.config.thumb.cooldownMs
      ) {
        this.lastThumbFireMs = timestampMs;
        this.thumbStartMs = null;
        events.push({
          type: "gesture.detected",
          gesture: currentThumb,
          phase: "end",
          confidence: primary.gestureScore,
          handedness: primary.handedness,
          position: cursor,
          targetId: targetIdNow,
          timestamp: timestampMs,
          progress: 1,
        });
      }
    } else {
      this.thumbKind = null;
      this.thumbStartMs = null;
    }

    return {
      events,
      cursor,
      armed: true,
      activeHandCount: features.length,
      primaryHandedness: primary.handedness,
      primaryConfidence: primary.handednessScore,
      pinching: this.pinching,
      dwellProgress,
      holdProgress,
    };
  }
}
