import { useState } from "react";
import { Camera, ShieldCheck, X } from "lucide-react";

export interface CameraConsentModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: (dontShowAgainThisSession: boolean) => void;
}

/**
 * Explicit pre-permission camera privacy disclosure shown before getUserMedia().
 * "Don't show again this session" only skips this modal; an explicit click and
 * browser camera permission remain mandatory every time the camera is started.
 */
export function CameraConsentModal({ open, onCancel, onConfirm }: CameraConsentModalProps) {
  const [dontShowAgain, setDontShowAgain] = useState(false);

  if (!open) return null;

  return (
    <div
      className="aether-consent-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aether-camera-consent-title"
      data-testid="camera-consent-modal"
    >
      <div className="aether-consent-dialog">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 shrink-0" style={{ color: "rgb(var(--os-warn-rgb))" }} />
            <h2
              id="aether-camera-consent-title"
              className="aether-mono text-[11px] font-semibold tracking-[0.16em]"
              style={{ color: "var(--os-text-primary)" }}
            >
              ENABLE LOCAL CAMERA?
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel camera activation"
            className="aether-os-focus p-1"
            style={{ color: "var(--os-text-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed" style={{ color: "var(--os-text-secondary)" }}>
          AETHER processes hand landmarks <strong>100% locally in your browser</strong> using a vendored
          MediaPipe Web Worker.
        </p>

        <ul className="mt-3 space-y-1.5 text-[11px]" style={{ color: "var(--os-text-secondary)" }}>
          <li className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" style={{ color: "rgb(var(--os-ok-rgb))" }} />
            <span>Zero raw video frames are recorded or uploaded to any server.</span>
          </li>
          <li className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" style={{ color: "rgb(var(--os-ok-rgb))" }} />
            <span>Stops immediately via the CAMERA LIVE chip, Ctrl+Shift+G, lock, or tab hide.</span>
          </li>
          <li className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" style={{ color: "rgb(var(--os-ok-rgb))" }} />
            <span>Keyboard and mouse continue working fully if you decline.</span>
          </li>
        </ul>

        <label
          className="aether-mono mt-4 flex cursor-pointer items-center gap-2 text-[10px]"
          style={{ color: "var(--os-text-muted)" }}
        >
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => setDontShowAgain(e.target.checked)}
            data-testid="camera-consent-dont-show"
          />
          <span>Don&apos;t show again this session</span>
        </label>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            data-testid="camera-consent-cancel"
            className="aether-mono aether-os-focus border px-3 py-1.5 text-[10px] tracking-[0.12em]"
            style={{
              borderColor: "rgb(var(--os-border-rgb) / 0.35)",
              color: "var(--os-text-secondary)",
            }}
          >
            CANCEL
          </button>
          <button
            type="button"
            onClick={() => onConfirm(dontShowAgain)}
            data-testid="camera-consent-allow"
            className="aether-mono aether-os-focus border px-3 py-1.5 text-[10px] font-semibold tracking-[0.12em]"
            style={{
              borderColor: "rgb(var(--os-accent-rgb) / 0.7)",
              backgroundColor: "rgb(var(--os-accent-rgb) / 0.16)",
              color: "rgb(var(--os-accent-rgb))",
            }}
          >
            ALLOW LOCAL CAMERA
          </button>
        </div>
      </div>
    </div>
  );
}
