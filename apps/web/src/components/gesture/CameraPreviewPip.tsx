import type { RefObject } from "react";
import { AlertTriangle, CameraOff, Eye, EyeOff, Hand } from "lucide-react";
import { useGestureStore } from "../../stores/gestureStore";

interface CameraPreviewPipProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  overlayCanvasRef: RefObject<HTMLCanvasElement | null>;
  onStopCamera: () => void;
}

/**
 * Compact mirrored webcam preview with live 21-point skeleton overlay (§6.4).
 * Always reflects real camera & tracking state; never draws fake hands.
 * Can be hidden while gesture tracking keeps running.
 */
export function CameraPreviewPip({
  videoRef,
  overlayCanvasRef,
  onStopCamera,
}: CameraPreviewPipProps) {
  const gestureModeEnabled = useGestureStore((s) => s.gestureModeEnabled);
  const previewVisible = useGestureStore((s) => s.previewVisible);
  const setPreviewVisible = useGestureStore((s) => s.setPreviewVisible);
  const cameraStatus = useGestureStore((s) => s.cameraStatus);
  const cameraLive = useGestureStore((s) => s.cameraLive);
  const trackingFps = useGestureStore((s) => s.trackingFps);
  const handCount = useGestureStore((s) => s.handCount);
  const handedness = useGestureStore((s) => s.handedness);
  const confidence = useGestureStore((s) => s.confidence);
  const lowLight = useGestureStore((s) => s.lowLight);

  // Keep video element mounted whenever gesture mode is active so rVFC never stalls when hidden
  if (!gestureModeEnabled) return null;

  return (
    <div
      className="aether-gesture-pip"
      data-testid="camera-preview-pip"
      data-visible={previewVisible ? "1" : "0"}
      style={{
        position: "absolute",
        right: "10px",
        bottom: "44px",
        zIndex: 20,
        border: "1px solid rgb(var(--os-border-rgb) / 0.34)",
        backgroundColor: "color-mix(in srgb, var(--os-bg-surface) 92%, transparent)",
        width: previewVisible ? undefined : "auto",
      }}
    >
      {/* Header strip */}
      <div
        className="aether-mono flex items-center justify-between gap-2 px-2 py-1 text-[8px] tracking-[0.12em]"
        style={{
          borderBottom: previewVisible ? "1px solid rgb(var(--os-border-rgb) / 0.2)" : "none",
          color: "var(--os-text-secondary)",
        }}
      >
        <span className="flex items-center gap-1">
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: cameraLive
                ? "rgb(var(--os-warn-rgb))"
                : "rgb(var(--os-crit-rgb))",
            }}
          />
          <span>{cameraLive ? "LOCAL CAM" : cameraStatus.toUpperCase()}</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPreviewVisible(!previewVisible)}
            title={previewVisible ? "Hide camera preview (tracking continues)" : "Show camera preview"}
            aria-label={previewVisible ? "Hide camera preview" : "Show camera preview"}
            className="aether-os-focus p-0.5 hover:opacity-100"
            style={{ color: "var(--os-text-secondary)" }}
          >
            {previewVisible ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={onStopCamera}
            title="Stop camera immediately (Ctrl+Shift+G)"
            aria-label="Stop camera immediately"
            className="aether-os-focus p-0.5"
            style={{ color: "rgb(var(--os-crit-rgb))" }}
          >
            <CameraOff className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Live mirrored video + 21-point skeleton canvas */}
      <div
        className={`relative overflow-hidden bg-black ${previewVisible ? "block h-[150px] w-[200px] min-[900px]:h-[180px] min-[900px]:w-[240px]" : "sr-only"}`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full object-cover"
          style={{ transform: "scaleX(-1)" }}
        />
        <canvas
          ref={overlayCanvasRef}
          width={240}
          height={180}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {handCount === 0 && (
          <div
            className="aether-mono pointer-events-none absolute inset-x-0 bottom-1 flex items-center justify-center gap-1 px-1.5 py-0.5 text-[8px] tracking-[0.1em]"
            style={{
              backgroundColor: "rgba(6, 11, 20, 0.72)",
              color: "var(--os-text-muted)",
            }}
          >
            <Hand className="h-2.5 w-2.5" />
            <span>{cameraStatus === "initialising" ? "LOADING MODEL..." : "NO HAND DETECTED"}</span>
          </div>
        )}

        {lowLight && (
          <div
            className="aether-mono pointer-events-none absolute top-1 left-1 flex items-center gap-1 px-1.5 py-0.5 text-[8px]"
            style={{
              backgroundColor: "rgba(6, 11, 20, 0.85)",
              color: "rgb(var(--os-warn-rgb))",
            }}
          >
            <AlertTriangle className="h-2.5 w-2.5" />
            <span>LOW LIGHT</span>
          </div>
        )}
      </div>

      {previewVisible && (
        <div
          className="aether-mono flex items-center justify-between gap-2 px-2 py-1 text-[8px] tracking-[0.08em]"
          style={{ color: "var(--os-text-muted)" }}
        >
          <span>{handedness ? `${handedness.toUpperCase()} · ${Math.round(confidence * 100)}%` : "TRACKING LOST"}</span>
          <span>{trackingFps} FPS</span>
        </div>
      )}
    </div>
  );
}
