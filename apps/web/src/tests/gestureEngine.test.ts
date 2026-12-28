import { afterEach, describe, expect, it, vi } from "vitest";
import { cameraManager } from "../gesture/cameraManager";
import { dispatchGestureEvent, resolveTargetRiskTier } from "../gesture/dispatch";
import { extractHandFeatures, mapActiveZoneToViewport } from "../gesture/features";
import { OneEuroFilter1D } from "../gesture/filters";
import { GESTURE_FIXTURES } from "../gesture/fixtures/gestureFixtures";
import { VoiceGestureTargetBuffer } from "../gesture/fusion";
import { GestureStateMachine } from "../gesture/machine";
import { CAPTURE_PRESETS, isGestureEvent, isWorkerToMainMessage } from "../gesture/protocol";

afterEach(() => {
  cameraManager.forceShutdown();
  vi.unstubAllGlobals();
});

describe("Gesture feature extraction & One Euro filter", () => {
  it("normalizes pinch ratio in world coordinates independently of distance from camera", () => {
    const near = extractHandFeatures(GESTURE_FIXTURES.pinchNear());
    const far = extractHandFeatures(GESTURE_FIXTURES.pinchFar());
    expect(near).not.toBeNull();
    expect(far).not.toBeNull();
    expect(near!.pinchRatio).toBeCloseTo(0.15, 2);
    expect(far!.pinchRatio).toBeCloseTo(0.15, 2);
  });

  it("mirrors X and maps central 70% active zone cleanly to [0,1]", () => {
    const leftEdge = mapActiveZoneToViewport(0.85, 0.5, 0.7); // mirrored X = 0.15 -> viewport 0
    const rightEdge = mapActiveZoneToViewport(0.15, 0.5, 0.7); // mirrored X = 0.85 -> viewport 1
    expect(leftEdge.x).toBeCloseTo(0, 2);
    expect(rightEdge.x).toBeCloseTo(1, 2);
    expect(mapActiveZoneToViewport(0.02, 0.98, 0.7).inActiveZone).toBe(false);
  });

  it("smooths jittery input via OneEuroFilter1D without losing fast motion tracking", () => {
    const filter = new OneEuroFilter1D(1.0, 0.007, 1.0);
    const out1 = filter.filter(100, 0);
    const out2 = filter.filter(106, 16);
    expect(out1).toBe(100);
    expect(out2).toBeGreaterThan(100);
    expect(out2).toBeLessThan(106); // damped jitter
    const fast = filter.filter(400, 32);
    expect(fast).toBeGreaterThan(150);
  });
});

describe("GestureStateMachine (positive & negative fixture replays)", () => {
  it("arms after 200ms, dwells 600ms to highlight only, and disarms for 1s after direct input", () => {
    const sm = new GestureStateMachine();
    const resolveTarget = () => "panel-agents";

    expect(sm.processFrame([GESTURE_FIXTURES.point()], 0, 1280, 720, resolveTarget).armed).toBe(false);
    expect(sm.processFrame([GESTURE_FIXTURES.point()], 210, 1280, 720, resolveTarget).armed).toBe(true);

    const mid = sm.processFrame([GESTURE_FIXTURES.point()], 600, 1280, 720, resolveTarget);
    expect(mid.events).toEqual([]);

    const dwell = sm.processFrame([GESTURE_FIXTURES.point()], 860, 1280, 720, resolveTarget);
    expect(dwell.events.some((e) => e.gesture === "POINT" && e.phase === "end" && e.targetId === "panel-agents")).toBe(true);

    // Direct mouse/keyboard input disarms for 1s
    sm.notifyDirectInput(900);
    expect(sm.processFrame([GESTURE_FIXTURES.point()], 1200, 1280, 720, resolveTarget).armed).toBe(false);
    expect(sm.processFrame([GESTURE_FIXTURES.point()], 1950, 1280, 720, resolveTarget).armed).toBe(false);
    expect(sm.processFrame([GESTURE_FIXTURES.point()], 2200, 1280, 720, resolveTarget).armed).toBe(true);
  });

  it("ignores resting hands outside active zone and low-confidence holds", () => {
    const sm = new GestureStateMachine();
    expect(sm.processFrame([GESTURE_FIXTURES.restingOutsideZone()], 0).armed).toBe(false);
    expect(sm.processFrame([GESTURE_FIXTURES.restingOutsideZone()], 500).events).toEqual([]);

    sm.processFrame([GESTURE_FIXTURES.closedFist(0.4)], 600);
    sm.processFrame([GESTURE_FIXTURES.closedFist(0.4)], 900);
    const lowConf = sm.processFrame([GESTURE_FIXTURES.closedFist(0.4)], 2000);
    expect(lowConf.events.some((e) => e.gesture === "FIST")).toBe(false);
  });

  it("enforces pinch 2-frame confirm, hysteresis release, and lost-hand cancel (never commits)", () => {
    const sm = new GestureStateMachine();
    sm.processFrame([GESTURE_FIXTURES.point()], 0, 1280, 720, () => "panel-memory");
    sm.processFrame([GESTURE_FIXTURES.point()], 250, 1280, 720, () => "panel-memory");

    // 1st pinch frame does not fire yet
    expect(sm.processFrame([GESTURE_FIXTURES.pinchNear()], 300, 1280, 720, () => "panel-memory").events).toEqual([]);
    // 2nd pinch frame fires start
    const start = sm.processFrame([GESTURE_FIXTURES.pinchNear()], 340, 1280, 720, () => "panel-memory");
    expect(start.events[0]?.gesture).toBe("PINCH");
    expect(start.events[0]?.phase).toBe("start");

    // Hand disappears for 350ms -> cancel event (never end/commit)
    const cancel = sm.processFrame([], 720, 1280, 720, () => "panel-memory");
    expect(cancel.events.some((e) => e.gesture === "PINCH" && e.phase === "cancel")).toBe(true);
    expect(cancel.events.some((e) => e.phase === "end")).toBe(false);
  });

  it("distinguishes swipe from still open palm and suppresses swipe return stroke", () => {
    const sm = new GestureStateMachine();
    sm.processFrame([GESTURE_FIXTURES.openPalm(0.65, 0.5)], 0);
    sm.processFrame([GESTURE_FIXTURES.openPalm(0.65, 0.5)], 250);
    // Still palm for >=300ms -> OPEN_PALM interrupt
    const still = sm.processFrame([GESTURE_FIXTURES.openPalm(0.65, 0.5)], 600);
    expect(still.events.some((e) => e.gesture === "OPEN_PALM")).toBe(true);

    // Rapid horizontal move left->right (raw x decreases because cursor is mirrored)
    sm.processFrame([GESTURE_FIXTURES.openPalm(0.75, 0.5)], 1600);
    const swipe = sm.processFrame([GESTURE_FIXTURES.openPalm(0.4, 0.5)], 1750);
    expect(swipe.events.some((e) => e.gesture === "SWIPE" && e.direction === "right")).toBe(true);

    // Immediate opposite return stroke must be suppressed
    const ret = sm.processFrame([GESTURE_FIXTURES.openPalm(0.75, 0.5)], 1900);
    expect(ret.events.some((e) => e.gesture === "SWIPE")).toBe(false);
  });

  it("supports two-hand pinch zoom clamped between 0.5x and 3.0x and thumb holds", () => {
    const sm = new GestureStateMachine();
    sm.processFrame(GESTURE_FIXTURES.twoHandPinch(0.2), 0);
    const start = sm.processFrame(GESTURE_FIXTURES.twoHandPinch(0.2), 250);
    expect(start.events.some((e) => e.gesture === "TWO_HAND_ZOOM" && e.phase === "start")).toBe(true);

    const wide = sm.processFrame(GESTURE_FIXTURES.twoHandPinch(0.66), 350);
    const zoomEv = wide.events.find((e) => e.gesture === "TWO_HAND_ZOOM" && e.phase === "update");
    expect(zoomEv).toBeDefined();
    expect(zoomEv!.scale).toBeLessThanOrEqual(3.0);
    expect(zoomEv!.scale).toBeGreaterThan(1.5);

    const sm2 = new GestureStateMachine();
    sm2.processFrame([GESTURE_FIXTURES.thumbUp()], 0);
    sm2.processFrame([GESTURE_FIXTURES.thumbUp()], 250);
    expect(sm2.processFrame([GESTURE_FIXTURES.thumbUp()], 800).events).toEqual([]);
    expect(sm2.processFrame([GESTURE_FIXTURES.thumbUp()], 1350).events.some((e) => e.gesture === "THUMB_UP")).toBe(true);
  });
});

describe("Risk-tier enforcement, worker type guards & Voice+Gesture fusion", () => {
  it("enforces T0 execute, T1 undoable, and T2 focus-only (never approves/executes)", () => {
    const onActivate = vi.fn();
    const onFocusT2 = vi.fn();
    const onFeedback = vi.fn();

    const baseEv = {
      type: "gesture.detected" as const,
      gesture: "PINCH" as const,
      phase: "start" as const,
      confidence: 0.95,
      handedness: "Right" as const,
      position: { x: 0.5, y: 0.5 },
      targetId: "approval-card-1",
      timestamp: 1000,
    };

    const t2 = dispatchGestureEvent(
      baseEv,
      { onActivateTarget: onActivate, onFocusT2Target: onFocusT2 },
      () => "T2",
    );
    expect(t2.executed).toBe(false);
    expect(t2.tier).toBe("T2");
    expect(onActivate).not.toHaveBeenCalled();
    expect(onFocusT2).toHaveBeenCalledWith("approval-card-1");

    const t0 = dispatchGestureEvent(
      { ...baseEv, targetId: "panel-agents" },
      { onActivateTarget: onActivate, onFocusT2Target: onFocusT2 },
      () => "T0",
    );
    expect(t0.executed).toBe(true);
    expect(onActivate).toHaveBeenCalledWith("panel-agents", "T0");

    // Thumbs up cannot approve a T2 target either
    const thumbT2 = dispatchGestureEvent(
      { ...baseEv, gesture: "THUMB_UP", phase: "end" },
      { onFeedback, onFocusT2Target: onFocusT2 },
      () => "T2",
    );
    expect(thumbT2.executed).toBe(false);
    expect(onFeedback).not.toHaveBeenCalled();

    // Missing or unresolved DOM targets fail closed to T2 (never T0)
    expect(resolveTargetRiskTier(null)).toBe("T0");
    expect(resolveTargetRiskTier("missing-target")).toBe("T2");
    vi.stubGlobal("CSS", { escape: (s: string) => s });
    vi.stubGlobal("document", { querySelector: () => null });
    expect(resolveTargetRiskTier("approval-unmounted")).toBe("T2");
  });

  it("validates protocol messages and rejects malformed worker payloads", () => {
    expect(isWorkerToMainMessage({ type: "ready", delegate: "CPU" })).toBe(true);
    expect(
      isWorkerToMainMessage({
        type: "ready",
        delegate: "CPU",
        fellBackFromGpu: true,
        fallbackReason: "WebGL context unavailable",
      }),
    ).toBe(true);
    expect(
      isWorkerToMainMessage({ type: "ready", delegate: "CPU", fellBackFromGpu: "yes" }),
    ).toBe(false);
    expect(isWorkerToMainMessage({ type: "bad" })).toBe(false);
    expect(isGestureEvent({ type: "gesture.detected", gesture: "PINCH", phase: "start", confidence: 0.9, handedness: "Right", position: { x: 0.5, y: 0.5 }, targetId: null, timestamp: 1 })).toBe(true);
    expect(isGestureEvent({ type: "gesture.detected", gesture: "DELETE_ALL" })).toBe(false);
  });

  it("binds deictic voice commands to target active at speech start within 5s buffer", () => {
    const buf = new VoiceGestureTargetBuffer(5000);
    buf.record("panel-conversations", 1000);
    buf.record("panel-agents", 3000);

    // Speech started at 1500ms while looking at conversations, transcript arrives at 3200ms
    const bound = buf.bindTranscript("Summarise this", 1500);
    expect(bound).toEqual({ isDeictic: true, targetId: "panel-conversations", needsClarification: false });

    const missing = buf.bindTranscript("Open this", 500);
    expect(missing).toEqual({ isDeictic: true, targetId: null, needsClarification: true });
  });
});

describe("CameraManager lifecycle & zero-upload privacy guarantee", () => {
  it("handles granted, in-use (NotReadableError), denied, unavailable, and forceShutdown release", async () => {
    const stopTrack = vi.fn();
    const fakeTrack = { readyState: "live", stop: stopTrack, addEventListener: vi.fn() };
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const getUserMedia = vi.fn().mockResolvedValueOnce({
      getVideoTracks: () => [fakeTrack],
      getTracks: () => [fakeTrack],
    });
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });

    await cameraManager.acquire("gesture");
    expect(cameraManager.isLive()).toBe(true);
    expect(cameraManager.getSnapshot().consumers).toEqual(["gesture"]);

    // Second consumer shares stream (single owner)
    await cameraManager.acquire("sentinel");
    expect(getUserMedia).toHaveBeenCalledTimes(1);

    // Releasing one keeps stream live; releasing last stops tracks
    cameraManager.release("gesture");
    expect(stopTrack).not.toHaveBeenCalled();
    cameraManager.release("sentinel");
    expect(stopTrack).toHaveBeenCalledTimes(1);
    expect(cameraManager.isLive()).toBe(false);

    // NotReadableError -> in_use
    const errInUse = new Error("busy");
    errInUse.name = "NotReadableError";
    getUserMedia.mockRejectedValueOnce(errInUse);
    await expect(cameraManager.acquire("gesture")).rejects.toThrow();
    expect(cameraManager.getSnapshot().status).toBe("in_use");

    // Permission denied
    const errDenied = new Error("denied");
    errDenied.name = "NotAllowedError";
    getUserMedia.mockRejectedValueOnce(errDenied);
    await expect(cameraManager.acquire("gesture")).rejects.toThrow();
    expect(cameraManager.getSnapshot().status).toBe("permission_required");

    // Unavailable API
    vi.stubGlobal("navigator", {});
    await expect(cameraManager.acquire("gesture")).rejects.toThrow();
    expect(cameraManager.getSnapshot().status).toBe("unavailable");

    // Privacy invariant: zero network uploads occurred during entire camera/gesture flow
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("respects cross-process camera lease arbitration and exposes balanced vs two-hand presets", async () => {
    expect(CAPTURE_PRESETS.balanced).toMatchObject({ width: 320, height: 240, numHands: 1 });
    expect(CAPTURE_PRESETS["two-hand"]).toMatchObject({ width: 640, height: 480, numHands: 2 });

    const getUserMedia = vi.fn().mockResolvedValue({
      getVideoTracks: () => [{ readyState: "live", stop: vi.fn(), addEventListener: vi.fn() }],
      getTracks: () => [{ readyState: "live", stop: vi.fn(), addEventListener: vi.fn() }],
    });
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });

    // Blocked when Python Sentinel/Vision owns device
    await expect(
      cameraManager.acquire("gesture", undefined, async () => ({
        allowed: false,
        reason: "Camera in use by sentinel",
      })),
    ).rejects.toThrow("sentinel");
    expect(cameraManager.getSnapshot().status).toBe("in_use");
    expect(getUserMedia).not.toHaveBeenCalled();

    // Fails open gracefully when offline arbitration probe throws
    await cameraManager.acquire("gesture", undefined, async () => {
      throw new Error("Network unreachable");
    });
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(cameraManager.isLive()).toBe(true);
    cameraManager.forceShutdown();

    // Privacy race: forceShutdown while arbitration check is pending must never call getUserMedia
    let resolveLease!: (v: { allowed: boolean }) => void;
    const pendingLease = new Promise<{ allowed: boolean }>((r) => {
      resolveLease = r;
    });
    const acquirePromise = cameraManager.acquire("gesture", undefined, () => pendingLease);
    cameraManager.forceShutdown("suspended");
    resolveLease({ allowed: true });
    await expect(acquirePromise).rejects.toThrow("cancelled");
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(cameraManager.isLive()).toBe(false);
    expect(cameraManager.getSnapshot().consumers).toEqual([]);
  });
});
