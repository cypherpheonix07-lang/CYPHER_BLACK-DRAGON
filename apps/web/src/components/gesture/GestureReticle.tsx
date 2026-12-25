import type { RefObject } from "react";
import { useGestureStore } from "../../stores/gestureStore";

/**
 * Spatial gesture reticle (`you` cyan `#3FD8FF`).
 * Position updates directly via `reticleRef.style.transform` so pointer tracking
 * causes zero per-frame React re-renders.
 */
export function GestureReticle({
  reticleRef,
}: {
  reticleRef: RefObject<HTMLDivElement | null>;
}) {
  const gestureModeEnabled = useGestureStore((s) => s.gestureModeEnabled);
  const t2FocusedTargetId = useGestureStore((s) => s.t2FocusedTargetId);

  if (!gestureModeEnabled) return null;

  return (
    <div
      ref={reticleRef}
      aria-hidden="true"
      data-testid="gesture-reticle"
      className="pointer-events-none fixed top-0 left-0 z-50 h-8 w-8 rounded-full border-2 transition-[opacity,border-color] duration-150"
      style={{
        opacity: 0,
        borderColor: t2FocusedTargetId ? "rgb(var(--os-warn-rgb))" : "rgb(var(--os-accent-rgb))",
        boxShadow: t2FocusedTargetId
          ? "0 0 12px rgb(var(--os-warn-rgb) / 0.65)"
          : "0 0 12px rgb(var(--os-accent-rgb) / 0.65)",
        willChange: "transform, opacity",
      }}
    >
      <span
        className="absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          backgroundColor: t2FocusedTargetId ? "rgb(var(--os-warn-rgb))" : "rgb(var(--os-accent-rgb))",
        }}
      />
    </div>
  );
}
