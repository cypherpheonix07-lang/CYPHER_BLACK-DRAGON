import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import { HUDFrame as HudFrame } from "../components/hud/HUDFrame";
import { DataFreshnessBadge } from "../components/status/DataFreshnessBadge";
import { apiRequest } from "../services/api";
import { useHudStore } from "../stores/hudStore";
import { LazySecurityVisualization } from "../three";
import type { SentinelState } from "../types/aether";

interface SentinelProps {
  onLockedError: (reason: string) => void;
  onLockTriggered: (reason: string) => void;
  sentinel: SentinelState | null;
}

export function FaceRecognitionView({
  onLockedError,
}: {
  onLockedError: (reason: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [camActive, setCamActive] = useState(false);
  const [capturedFrames, setCapturedFrames] = useState<string[]>([]);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [meta, setMeta] = useState<{
    label: string;
    quality_score: number;
    sample_count: number;
    security_note: string;
  } | null>(null);

  const loadMeta = useCallback(async () => {
    const res = await apiRequest<{ face_template_meta: typeof meta }>(
      "/api/v1/sentinel/status",
      {},
      onLockedError,
    );
    setMeta(res.face_template_meta);
  }, [onLockedError]);

  useEffect(() => {
    const videoEl = videoRef.current;
    queueMicrotask(() => {
      loadMeta().catch(() => {});
    });
    return () => {
      const s = videoEl?.srcObject as MediaStream | null;
      s?.getTracks().forEach((t) => t.stop());
    };
  }, [loadMeta]);

  const toggleCam = async () => {
    if (camActive) {
      const s = videoRef.current?.srcObject as MediaStream | null;
      s?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
      setCamActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
      });
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCamActive(true);
      setErrorMsg(null);
    } catch {
      setErrorMsg("Camera access denied or webcam unavailable.");
    }
  };

  const captureSample = () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    canvas.getContext("2d")?.drawImage(vid, 0, 0);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    setCapturedFrames((prev) => [...prev.slice(-2), dataUrl]);
  };

  const enrollCaptured = async () => {
    if (capturedFrames.length === 0) return;
    setErrorMsg(null);
    try {
      const res = await apiRequest<{
        sample_count: number;
        quality_score: number;
        eyes_detected: number;
      }>(
        "/api/v1/sentinel/face/enroll",
        {
          method: "POST",
          body: JSON.stringify({
            frames_b64: capturedFrames,
            label: "Primary Operator Face",
          }),
        },
        onLockedError,
      );
      setResultMsg(
        `Enrolled encrypted descriptor from ${res.sample_count} sample(s) (quality=${res.quality_score}, eyes=${res.eyes_detected}). Raw images discarded.`,
      );
      setCapturedFrames([]);
      await loadMeta();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Enrollment failed");
    }
  };

  const verifyNow = async () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    canvas.getContext("2d")?.drawImage(vid, 0, 0);
    const frame_b64 = canvas.toDataURL("image/jpeg", 0.88);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{
        verified: boolean;
        similarity: number;
        threshold: number;
        issues: string[];
      }>(
        "/api/v1/sentinel/face/verify",
        { method: "POST", body: JSON.stringify({ frame_b64 }) },
        onLockedError,
      );
      setResultMsg(
        res.verified
          ? `MATCH VERIFIED — similarity=${res.similarity} (threshold=${res.threshold})`
          : `MISMATCH — similarity=${res.similarity} (threshold=${res.threshold}) ${res.issues.join(" ")}`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verification error");
    }
  };

  const purgeTemplate = async () => {
    await apiRequest(
      "/api/v1/sentinel/face/template",
      { method: "DELETE" },
      onLockedError,
    );
    setResultMsg("Encrypted face template deleted.");
    await loadMeta();
  };

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-12">
      <div className="lg:col-span-6">
        <HudFrame
          title="GUIDED FACE ENROLLMENT & VERIFICATION"
          badge={camActive ? "LIVE SENSOR" : "OFFLINE"}
        >
          <div
            className="relative aspect-[4/3] overflow-hidden border bg-black"
            style={{ borderColor: "rgb(var(--os-border-rgb) / 0.28)" }}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className="h-52 w-44 rounded-full border-2 border-dashed"
                style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.6)" }}
              />
            </div>
            {!camActive && (
              <div className="aether-os-inset absolute inset-0 flex flex-col items-center justify-center gap-2 opacity-95">
                <Camera
                  className="h-8 w-8"
                  style={{ color: "rgb(var(--os-accent-rgb))" }}
                />
                <p
                  className="aether-mono text-xs"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  Enable camera to position face inside guide
                </p>
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={toggleCam}
              className="aether-mono aether-os-btn-primary px-3 py-1.5 text-xs"
            >
              {camActive ? "STOP CAMERA" : "START CAMERA"}
            </button>
            <button
              type="button"
              disabled={!camActive}
              onClick={captureSample}
              className="aether-mono aether-os-btn-warn px-3 py-1.5 text-xs disabled:opacity-40"
            >
              CAPTURE SAMPLE ({capturedFrames.length}/3)
            </button>
            <button
              type="button"
              disabled={capturedFrames.length === 0}
              onClick={enrollCaptured}
              className="aether-mono aether-os-btn-ok px-3 py-1.5 text-xs disabled:opacity-40"
            >
              ENROLL TEMPLATE
            </button>
            <button
              type="button"
              disabled={!camActive || !meta}
              onClick={verifyNow}
              className="aether-mono aether-os-btn-ghost px-3 py-1.5 text-xs disabled:opacity-40"
            >
              VERIFY NOW
            </button>
          </div>
          {errorMsg && (
            <p
              className="mt-2 text-xs"
              style={{ color: "rgb(var(--os-crit-rgb))" }}
            >
              {errorMsg}
            </p>
          )}
          {resultMsg && (
            <p
              className="mt-2 text-xs"
              style={{ color: "rgb(var(--os-ok-rgb))" }}
            >
              {resultMsg}
            </p>
          )}
        </HudFrame>
      </div>

      <div className="lg:col-span-6">
        <HudFrame
          title="BIOMETRIC TEMPLATE & SECURITY BOUNDARY"
          badge={meta ? "ENROLLED" : "UNENROLLED"}
        >
          {meta ? (
            <div
              className="space-y-2 text-xs"
              style={{ color: "var(--os-text-primary)" }}
            >
              <div
                className="flex items-center gap-2"
                style={{ color: "rgb(var(--os-ok-rgb))" }}
              >
                <UserCheck className="h-4 w-4" /> <span>{meta.label}</span>
              </div>
              <div
                className="aether-mono text-[11px]"
                style={{ color: "var(--os-text-secondary)" }}
              >
                QUALITY SCORE: {meta.quality_score} · SAMPLES:{" "}
                {meta.sample_count}
              </div>
              <p className="aether-os-alert-warn p-2.5 text-[11px]">
                {meta.security_note}
              </p>
              <button
                type="button"
                onClick={purgeTemplate}
                className="aether-mono aether-os-btn-crit inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Trash2 className="h-3.5 w-3.5" /> DELETE FACE TEMPLATE
              </button>
            </div>
          ) : (
            <p
              className="aether-mono text-xs"
              style={{ color: "var(--os-text-muted)" }}
            >
              No face template enrolled yet. Capture 1–3 well-lit frontal frames
              to generate an AES-256-GCM encrypted descriptor.
            </p>
          )}
        </HudFrame>
      </div>
    </div>
  );
}

export function SecuritySentinelView({
  onLockedError,
  onLockTriggered,
  sentinel,
}: SentinelProps) {
  const { qualityTierOverride, wsStatus, wsLastUpdatedAt, wsError } =
    useHudStore();
  const [events, setEvents] = useState<
    Array<{
      id: string;
      event_type: string;
      severity: string;
      summary: string;
      created_at: string;
    }>
  >([]);
  const [sessions, setSessions] = useState<
    Array<{
      id: string;
      is_current: boolean;
      device_label: string;
      ip_address: string;
      auth_method: string;
      sentinel_state: string;
    }>
  >([]);
  const [policy, setPolicy] = useState({
    grace_seconds: 8,
    face_threshold: 0.68,
    camera_monitoring_consent: false,
    auto_lock_on_absence: true,
    auto_lock_on_unknown_face: true,
  });

  const load = useCallback(async () => {
    const [st, ev, se] = await Promise.all([
      apiRequest<{ policy: typeof policy }>(
        "/api/v1/sentinel/status",
        {},
        onLockedError,
      ),
      apiRequest<{ events: typeof events }>(
        "/api/v1/sentinel/events",
        {},
        onLockedError,
      ),
      apiRequest<{ sessions: typeof sessions }>(
        "/api/v1/sentinel/sessions",
        {},
        onLockedError,
      ),
    ]);
    setPolicy(st.policy);
    setEvents(ev.events);
    setSessions(se.sessions);
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
  }, [load]);

  const updatePolicy = async (
    patch: Partial<typeof policy> & { monitoring_enabled?: boolean },
  ) => {
    const res = await apiRequest<{ policy: typeof policy }>(
      "/api/v1/sentinel/config",
      {
        method: "PUT",
        body: JSON.stringify(patch),
      },
      onLockedError,
    );
    setPolicy(res.policy);
    await load();
  };

  const triggerManualLock = async () => {
    await apiRequest(
      "/api/v1/sentinel/lock",
      { method: "POST" },
      onLockedError,
    );
    onLockTriggered("Manual operator lock activated");
  };

  const triggerLockdown = async () => {
    await apiRequest(
      "/api/v1/sentinel/emergency-lockdown",
      { method: "POST" },
      onLockedError,
    );
    onLockTriggered("Emergency lockdown triggered");
  };

  const revokeSess = async (id: string) => {
    await apiRequest(
      `/api/v1/sentinel/sessions/${id}`,
      { method: "DELETE" },
      onLockedError,
    );
    await load();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <HudFrame
            title="SENTINEL PERIMETER // 3D"
            badge={sentinel?.state || "SECURE"}
            accent={
              sentinel?.state === "GRACE_PERIOD" || sentinel?.state === "LOCKED"
                ? "crimson"
                : "cyan"
            }
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <DataFreshnessBadge
                source="SENTINEL"
                lastUpdatedAt={wsLastUpdatedAt}
                connectionStatus={wsStatus}
                error={wsError}
              />
              {sentinel?.state === "GRACE_PERIOD" && (
                <span className="aether-mono aether-os-alert-crit animate-pulse px-2 py-0.5 text-[10px]">
                  AUTO-LOCK IN {sentinel.remaining_grace_seconds.toFixed(1)}s
                </span>
              )}
            </div>
            <Suspense fallback={<div className="h-[190px]" />}>
              <LazySecurityVisualization
                sentinelState={sentinel?.state || "SECURE"}
                remainingGrace={
                  sentinel?.remaining_grace_seconds ?? policy.grace_seconds
                }
                qualityOverride={qualityTierOverride}
              />
            </Suspense>
          </HudFrame>

          <HudFrame
            title="AETHER SENTINEL POLICY"
            subtitle="8-second auto-lock state machine · independent backend lock"
            badge={sentinel?.state || "SECURE"}
            accent={sentinel?.state === "GRACE_PERIOD" ? "crimson" : "cyan"}
          >
            <div className="space-y-3 text-xs">
              <label className="aether-os-inset flex items-center justify-between p-2.5">
                <span>Continuous Camera Monitoring (Explicit Consent)</span>
                <input
                  type="checkbox"
                  checked={policy.camera_monitoring_consent}
                  onChange={(e) =>
                    updatePolicy({ monitoring_enabled: e.target.checked })
                  }
                />
              </label>
              <div>
                <div
                  className="aether-mono mb-1 flex justify-between text-[11px]"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  <span>GRACE PERIOD COUNTDOWN</span>
                  <span>{policy.grace_seconds}s</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={30}
                  value={policy.grace_seconds}
                  onChange={(e) =>
                    updatePolicy({ grace_seconds: Number(e.target.value) })
                  }
                  className="w-full"
                  style={{ accentColor: "rgb(var(--os-accent-rgb))" }}
                />
              </div>
              <div>
                <div
                  className="aether-mono mb-1 flex justify-between text-[11px]"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  <span>FACE MATCH THRESHOLD</span>
                  <span>{policy.face_threshold}</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={0.9}
                  step={0.02}
                  value={policy.face_threshold}
                  onChange={(e) =>
                    updatePolicy({ face_threshold: Number(e.target.value) })
                  }
                  className="w-full"
                  style={{ accentColor: "rgb(var(--os-warn-rgb))" }}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={triggerManualLock}
                  className="aether-mono aether-os-btn-warn flex flex-1 items-center justify-center gap-1.5 py-2 text-xs"
                >
                  <Lock className="h-3.5 w-3.5" /> INSTANT LOCK
                </button>
                <button
                  type="button"
                  onClick={triggerLockdown}
                  className="aether-mono aether-os-btn-crit flex flex-1 items-center justify-center gap-1.5 py-2 text-xs"
                >
                  <ShieldAlert className="h-3.5 w-3.5" /> EMERGENCY LOCKDOWN
                </button>
              </div>
            </div>
          </HudFrame>
        </div>

        <div className="lg:col-span-7">
          <HudFrame
            title="ACTIVE SESSIONS & REVOCATION"
            badge={`${sessions.length} ACTIVE`}
          >
            <div className="space-y-2">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="aether-os-inset flex items-center justify-between p-2.5 text-xs"
                >
                  <div>
                    <div
                      className="flex items-center gap-2 font-semibold"
                      style={{ color: "var(--os-text-primary)" }}
                    >
                      <ShieldCheck
                        className="h-4 w-4"
                        style={{ color: "rgb(var(--os-accent-rgb))" }}
                      />
                      {s.device_label}
                      {s.is_current && (
                        <span
                          className="aether-mono border px-1.5 py-0.5 text-[9px]"
                          style={{
                            borderColor: "rgb(var(--os-accent-rgb) / 0.45)",
                            color: "rgb(var(--os-accent-rgb))",
                          }}
                        >
                          CURRENT
                        </span>
                      )}
                    </div>
                    <div
                      className="aether-mono text-[10px]"
                      style={{ color: "var(--os-text-muted)" }}
                    >
                      {s.ip_address} · {s.auth_method} · {s.sentinel_state}
                    </div>
                  </div>
                  {!s.is_current && (
                    <button
                      type="button"
                      onClick={() => revokeSess(s.id)}
                      className="aether-mono aether-os-btn-crit px-2.5 py-1 text-[10px]"
                    >
                      REVOKE
                    </button>
                  )}
                </div>
              ))}
            </div>
          </HudFrame>
        </div>
      </div>

      <HudFrame
        title="SECURITY EVENT TIMELINE"
        badge={`${events.length} EVENTS`}
      >
        <div className="max-h-64 space-y-1.5 overflow-y-auto">
          {events.map((e) => (
            <div
              key={e.id}
              className="aether-mono aether-os-inset flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11px]"
            >
              <div className="flex items-center gap-2">
                <span
                  className="border px-1.5 py-0.5 text-[9px] uppercase"
                  style={
                    e.severity === "critical"
                      ? {
                          borderColor: "rgb(var(--os-crit-rgb) / 0.5)",
                          color: "rgb(var(--os-crit-rgb))",
                        }
                      : e.severity === "warning"
                        ? {
                            borderColor: "rgb(var(--os-warn-rgb) / 0.5)",
                            color: "rgb(var(--os-warn-rgb))",
                          }
                        : {
                            borderColor: "rgb(var(--os-accent-rgb) / 0.45)",
                            color: "rgb(var(--os-accent-rgb))",
                          }
                  }
                >
                  {e.event_type}
                </span>
                <span style={{ color: "var(--os-text-primary)" }}>
                  {e.summary}
                </span>
              </div>
              <span
                className="text-[10px]"
                style={{ color: "var(--os-text-muted)" }}
              >
                {new Date(e.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </HudFrame>
    </div>
  );
}
