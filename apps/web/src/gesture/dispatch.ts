import { isGestureEvent, type GestureEvent, type GestureRiskTier } from "./protocol";

export interface GestureDispatchHandlers {
  onHighlightTarget?: (targetId: string | null) => void;
  onFocusT2Target?: (targetId: string) => void;
  onActivateTarget?: (targetId: string, tier: "T0" | "T1") => void;
  onInterruptSpeech?: () => void;
  onSwipeNavigate?: (direction: "left" | "right") => void;
  onToggleMicMute?: () => void;
  onScaleVisualization?: (scale: number) => void;
  onFeedback?: (kind: "up" | "down", targetId: string | null) => void;
}

export interface DispatchOutcome {
  executed: boolean;
  tier: GestureRiskTier;
  reason: string;
}

/**
 * Resolve risk tier of an annotated DOM target (`data-gesture-tier`).
 * Missing or unknown attributes default conservatively to T2 (focus-only).
 */
export function resolveTargetRiskTier(targetId: string | null): GestureRiskTier {
  if (!targetId) return "T0";
  if (typeof document === "undefined") return "T2";
  const el = document.querySelector(`[data-gesture-target="${CSS.escape(targetId)}"]`);
  if (!el) return "T2";
  const raw = el.getAttribute("data-gesture-tier");
  if (raw === "T0" || raw === "T1" || raw === "T2") return raw;
  return "T2";
}

/**
 * Risk-tier enforcement gateway (Master Prompt v2 §6.7).
 * - T0 (view-only): execute
 * - T1 (reversible): execute + caller offers undo
 * - T2 (mutations, approvals, sends, deletes, companion tools): FOCUS ONLY.
 *   A camera classifier is NEVER an authentication or confirmation factor.
 */
export function dispatchGestureEvent(
  rawEvent: unknown,
  handlers: GestureDispatchHandlers,
  resolveTier: (targetId: string | null) => GestureRiskTier = resolveTargetRiskTier,
): DispatchOutcome {
  if (!isGestureEvent(rawEvent)) {
    return { executed: false, tier: "T2", reason: "Rejected invalid gesture event" };
  }
  const ev: GestureEvent = rawEvent;

  if (ev.phase === "cancel") {
    handlers.onHighlightTarget?.(null);
    return { executed: false, tier: "T0", reason: "In-flight gesture cancelled" };
  }

  switch (ev.gesture) {
    case "POINT": {
      if (ev.phase === "end") {
        // Dwell ONLY highlights — never activates
        handlers.onHighlightTarget?.(ev.targetId);
        return { executed: true, tier: "T0", reason: "Target highlighted via dwell" };
      }
      return { executed: false, tier: "T0", reason: "Point update" };
    }

    case "PINCH": {
      if (ev.phase !== "start" || !ev.targetId) {
        return { executed: false, tier: "T0", reason: "No target on pinch start" };
      }
      const tier = resolveTier(ev.targetId);
      if (tier === "T2") {
        // Enforce T2 focus-only boundary: click or Enter required in approval UI
        handlers.onFocusT2Target?.(ev.targetId);
        return { executed: false, tier: "T2", reason: "T2 target focused — manual click/Enter required" };
      }
      handlers.onActivateTarget?.(ev.targetId, tier);
      return { executed: true, tier, reason: `Activated ${tier} target ${ev.targetId}` };
    }

    case "OPEN_PALM": {
      if (ev.phase === "end") {
        handlers.onInterruptSpeech?.();
        return { executed: true, tier: "T0", reason: "Interrupted speech/stream" };
      }
      return { executed: false, tier: "T0", reason: "Open palm pending" };
    }

    case "SWIPE": {
      if (ev.phase === "end" && ev.direction) {
        handlers.onSwipeNavigate?.(ev.direction);
        return { executed: true, tier: "T0", reason: `Swipe ${ev.direction}` };
      }
      return { executed: false, tier: "T0", reason: "Swipe ignored" };
    }

    case "FIST": {
      if (ev.phase === "end") {
        handlers.onToggleMicMute?.();
        return { executed: true, tier: "T1", reason: "Toggled microphone mute (undoable)" };
      }
      return { executed: false, tier: "T1", reason: "Fist hold pending" };
    }

    case "TWO_HAND_ZOOM": {
      if (typeof ev.scale === "number") {
        const clamped = Math.max(0.5, Math.min(3.0, ev.scale));
        handlers.onScaleVisualization?.(clamped);
        return { executed: true, tier: "T0", reason: `Scaled visualization ${clamped.toFixed(2)}x` };
      }
      return { executed: false, tier: "T0", reason: "Zoom update skipped" };
    }

    case "THUMB_UP":
    case "THUMB_DOWN": {
      if (ev.phase === "end") {
        const targetTier = resolveTier(ev.targetId);
        if (targetTier === "T2" && ev.targetId) {
          // Never auto-approve a T2 approval-queue item via thumbs up
          handlers.onFocusT2Target?.(ev.targetId);
          return { executed: false, tier: "T2", reason: "T2 item cannot be approved by gesture" };
        }
        handlers.onFeedback?.(ev.gesture === "THUMB_UP" ? "up" : "down", ev.targetId);
        return { executed: true, tier: "T1", reason: `Feedback ${ev.gesture} recorded` };
      }
      return { executed: false, tier: "T1", reason: "Thumb hold pending" };
    }
  }
}
