import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Cpu,
  Fingerprint,
  Folder,
  Globe,
  Key,
  Shield,
} from "lucide-react";
import { HUDFrame as HudFrame } from "../components/hud/HUDFrame";
import { DataFreshnessBadge } from "../components/status/DataFreshnessBadge";
import { DatabaseBackendBadge } from "../components/status/DatabaseBackendBadge";
import { apiRequest } from "../services/api";
import {
  AETHER_PALETTES,
  useAetherThemeStore,
  type AetherPaletteId,
} from "../stores/aetherThemeStore";
import { useHudStore } from "../stores/hudStore";
import type { QualityTier } from "../styles/tokens";
import { LazySystemTelemetryScene } from "../three";
import type {
  LiveTelemetry,
  SystemCapabilities,
  UserProfileInfo,
} from "../types/aether";

export function FileIntelligenceView({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const [relPath, setRelPath] = useState("");
  const [entries, setEntries] = useState<
    Array<{
      name: string;
      is_dir: boolean;
      size_bytes: number;
      relative_path: string;
    }>
  >([]);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<string>("");
  const [err, setErr] = useState<string | null>(null);

  const loadDir = useCallback(
    async (path: string) => {
      setErr(null);
      try {
        const res = await apiRequest<{ entries: typeof entries }>(
          "/api/v1/companion/execute",
          {
            method: "POST",
            body: JSON.stringify({
              tool_id: "list_workspace_files",
              params: { relative_path: path },
            }),
          },
          onLockedError,
        );
        setEntries(res.entries);
        setRelPath(path);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Failed listing workspace");
      }
    },
    [onLockedError],
  );

  useEffect(() => {
    queueMicrotask(() => {
      void loadDir("");
    });
  }, [loadDir]);

  const openEntry = async (entry: (typeof entries)[0]) => {
    if (entry.is_dir) {
      await loadDir(entry.relative_path);
      return;
    }
    const res = await apiRequest<{ content: string }>(
      "/api/v1/companion/execute",
      {
        method: "POST",
        body: JSON.stringify({
          tool_id: "read_workspace_file",
          params: { relative_path: entry.relative_path },
        }),
      },
      onLockedError,
    );
    setSelectedFile(entry.relative_path);
    setFileContent(res.content);
  };

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <HudFrame
          title="WORKSPACE FILE INTELLIGENCE"
          subtitle="Strictly confined inside allowed workspace roots"
          badge={relPath || "/"}
        >
          {relPath && (
            <button
              type="button"
              onClick={() => loadDir("")}
              className="aether-mono aether-os-btn-primary mb-2 px-2 py-1 text-[10px]"
            >
              ← WORKSPACE ROOT
            </button>
          )}
          {err && (
            <p
              className="mb-2 text-xs"
              style={{ color: "rgb(var(--os-crit-rgb))" }}
            >
              {err}
            </p>
          )}
          <div className="max-h-[420px] space-y-1 overflow-y-auto">
            {entries.map((e) => (
              <button
                key={e.relative_path}
                type="button"
                onClick={() => openEntry(e)}
                className="aether-mono aether-os-inset aether-os-focus flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs transition"
              >
                <span className="truncate">
                  <Folder
                    className="mr-1.5 inline h-3.5 w-3.5"
                    style={{ color: "rgb(var(--os-accent-rgb))" }}
                  />
                  {e.name}
                  {e.is_dir ? "/" : ""}
                </span>
                <span
                  className="text-[10px]"
                  style={{ color: "var(--os-text-muted)" }}
                >
                  {e.is_dir ? "DIR" : `${e.size_bytes}B`}
                </span>
              </button>
            ))}
          </div>
        </HudFrame>
      </div>
      <div className="lg:col-span-7">
        <HudFrame title={selectedFile || "FILE PREVIEW"} badge="READ-ONLY SAFE">
          <pre className="aether-mono aether-os-inset max-h-[450px] overflow-auto whitespace-pre-wrap p-3 text-[11px]">
            {fileContent ??
              "Select a file from the allowed workspace tree to inspect its contents."}
          </pre>
        </HudFrame>
      </div>
    </div>
  );
}

export function BrowserControlView({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const [url, setUrl] = useState("https://example.com");
  const [res, setRes] = useState<{
    url: string;
    status_code: number;
    title: string;
    preview: string;
    untrusted_content_warning: string;
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const inspect = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const data = await apiRequest<typeof res>(
        "/api/v1/browser/inspect",
        {
          method: "POST",
          body: JSON.stringify({ url }),
        },
        onLockedError,
      );
      setRes(data);
    } catch (error) {
      setErr(
        error instanceof Error
          ? error.message
          : "URL inspection blocked or failed",
      );
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame
        title="BROWSER AGENT // SSRF-PROTECTED INSPECTOR"
        subtitle="Private/loopback networks blocked; fetched pages isolated as untrusted data"
      >
        <form onSubmit={inspect} className="flex gap-2">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="aether-mono aether-os-input flex-1 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="aether-mono aether-os-btn-solid inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
          >
            <Globe className="h-3.5 w-3.5" /> INSPECT
          </button>
        </form>
        {err && (
          <p
            className="mt-2 text-xs"
            style={{ color: "rgb(var(--os-crit-rgb))" }}
          >
            {err}
          </p>
        )}
        {res && (
          <div className="mt-3 space-y-2 text-xs">
            <div className="aether-os-alert-warn p-2 text-[11px]">
              {res.untrusted_content_warning}
            </div>
            <div
              className="aether-mono"
              style={{ color: "rgb(var(--os-accent-rgb))" }}
            >
              HTTP {res.status_code} · TITLE: {res.title || "(none)"}
            </div>
            <pre className="aether-mono aether-os-inset max-h-80 overflow-auto whitespace-pre-wrap p-3 text-[11px]">
              {res.preview}
            </pre>
          </div>
        )}
      </HudFrame>
    </div>
  );
}

export function ActivityTimelineView({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const [data, setData] = useState<{
    audit_logs: Array<{
      id: string;
      actor: string;
      action: string;
      resource: string;
      outcome: string;
      created_at: string;
    }>;
    security_events: Array<{
      id: string;
      event_type: string;
      severity: string;
      summary: string;
      created_at: string;
    }>;
    notifications: Array<{
      id: string;
      title: string;
      message: string;
      severity: string;
      created_at: string;
    }>;
  } | null>(null);

  useEffect(() => {
    apiRequest<typeof data>("/api/v1/activity", {}, onLockedError)
      .then(setData)
      .catch(() => {});
  }, [onLockedError]);

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-2">
      <HudFrame title="AUDIT TRAIL" badge={`${data?.audit_logs.length ?? 0}`}>
        <div className="max-h-96 space-y-1.5 overflow-y-auto">
          {(data?.audit_logs || []).map((a) => (
            <div
              key={a.id}
              className="aether-mono aether-os-inset flex justify-between px-2.5 py-1.5 text-[11px]"
            >
              <span>
                <Activity
                  className="mr-1 inline h-3 w-3"
                  style={{ color: "rgb(var(--os-accent-rgb))" }}
                />
                {a.action} ({a.resource})
              </span>
              <span style={{ color: "rgb(var(--os-ok-rgb))" }}>
                {a.outcome}
              </span>
            </div>
          ))}
        </div>
      </HudFrame>
      <HudFrame
        title="NOTIFICATIONS & SECURITY ALERTS"
        badge={`${data?.notifications.length ?? 0}`}
      >
        <div className="max-h-96 space-y-1.5 overflow-y-auto">
          {(data?.notifications || []).map((n) => (
            <div key={n.id} className="aether-os-inset p-2 text-xs">
              <div
                className="font-semibold"
                style={{ color: "rgb(var(--os-warn-rgb))" }}
              >
                {n.title}
              </div>
              <div style={{ color: "var(--os-text-secondary)" }}>
                {n.message}
              </div>
            </div>
          ))}
        </div>
      </HudFrame>
    </div>
  );
}

export function AnalyticsDiagnosticsView({
  onLockedError,
  telemetry,
  capabilities,
}: {
  onLockedError: (r: string) => void;
  telemetry: LiveTelemetry | null;
  capabilities: SystemCapabilities | null;
}) {
  const { qualityTierOverride, wsStatus, wsLastUpdatedAt, wsError } =
    useHudStore();
  const [analytics, setAnalytics] = useState<{
    ai_responses_count: number;
    total_tokens: number;
    estimated_total_cost_usd: number;
    average_latency_ms: number;
    online_devices: number;
    security_events_total: number;
    usage_by_provider: Record<string, number>;
  } | null>(null);

  const { data: resourceInfo } = useQuery({
    queryKey: ["system-resources"],
    queryFn: () =>
      apiRequest<{
        quality_mode: string;
        whisper_model_tier: string;
        vision_target_fps: number;
        ram_available_gb: number;
        ram_total_gb: number;
        onnx_providers: string[];
        warnings: string[];
      }>("/api/v1/system/resources", {}, onLockedError),
  });

  useEffect(() => {
    apiRequest<typeof analytics>("/api/v1/analytics", {}, onLockedError)
      .then(setAnalytics)
      .catch(() => {});
  }, [onLockedError]);

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <DataFreshnessBadge
          source="SYSTEM TELEMETRY"
          lastUpdatedAt={wsLastUpdatedAt}
          connectionStatus={wsStatus}
          error={wsError}
        />
        <span
          className="aether-mono text-[10px]"
          style={{ color: "var(--os-text-secondary)" }}
        >
          GPU QUALITY: {qualityTierOverride}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "AI RESPONSES", val: analytics?.ai_responses_count ?? 0 },
          { label: "TOTAL TOKENS", val: analytics?.total_tokens ?? 0 },
          {
            label: "AVG LATENCY",
            val: `${analytics?.average_latency_ms ?? 0} ms`,
          },
          {
            label: "EST COST USD",
            val: `$${analytics?.estimated_total_cost_usd ?? 0}`,
          },
        ].map((kpi) => (
          <HudFrame key={kpi.label} title={kpi.label}>
            <div
              className="aether-mono text-2xl font-bold"
              style={{ color: "rgb(var(--os-accent-rgb))" }}
            >
              {kpi.val}
            </div>
          </HudFrame>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <HudFrame
          title="3D COMPUTE & MEMORY TOPOLOGY"
          badge={`${telemetry?.cpu.core_count ?? 0} THREADS`}
        >
          <Suspense fallback={<div className="h-[200px]" />}>
            <LazySystemTelemetryScene
              perCore={telemetry?.cpu.per_core ?? []}
              ramPercent={telemetry?.memory.percent ?? 0}
            />
          </Suspense>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {(telemetry?.cpu.per_core || []).map((pct, idx) => (
              <div
                key={idx}
                className="aether-mono aether-os-inset p-2 text-[10px]"
              >
                <div
                  className="flex justify-between"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  <span>CORE {idx}</span>
                  <span>{pct}%</span>
                </div>
                <div
                  className="mt-1 h-1.5"
                  style={{
                    backgroundColor: "rgb(var(--os-border-rgb) / 0.16)",
                  }}
                >
                  <div
                    className="h-full"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: "rgb(var(--os-accent-rgb))",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </HudFrame>

        <HudFrame title="TOP HOST PROCESSES & CAPABILITIES">
          <div className="space-y-1.5">
            {(telemetry?.top_processes || []).map((p) => (
              <div
                key={p.pid}
                className="aether-mono aether-os-inset flex justify-between px-2.5 py-1 text-[11px]"
              >
                <span>
                  <Cpu
                    className="mr-1 inline h-3 w-3"
                    style={{ color: "rgb(var(--os-warn-rgb))" }}
                  />
                  {p.name} ({p.pid})
                </span>
                <span style={{ color: "rgb(var(--os-accent-rgb))" }}>
                  {p.memory_mb} MB
                </span>
              </div>
            ))}
          </div>
          {capabilities && (
            <div
              className="aether-mono mt-3 text-[10px]"
              style={{ color: "var(--os-text-muted)" }}
            >
              SENTINEL GRACE: {capabilities.sentinel_default_grace_seconds}s ·
              SIMULATED SANDBOX:{" "}
              {String(capabilities.simulated_devices_enabled)}
            </div>
          )}
          {resourceInfo && (
            <div
              className="aether-mono aether-os-inset mt-2 p-2 text-[10px]"
              style={{ color: "var(--os-text-secondary)" }}
            >
              <div>
                ADAPTIVE MODE: {resourceInfo.quality_mode.toUpperCase()} ·
                VISION CAP: {resourceInfo.vision_target_fps} FPS · WHISPER:{" "}
                {resourceInfo.whisper_model_tier}
              </div>
              <div className="mt-0.5" style={{ color: "var(--os-text-muted)" }}>
                FREE RAM: {resourceInfo.ram_available_gb}/
                {resourceInfo.ram_total_gb} GB · ONNX:{" "}
                {resourceInfo.onnx_providers.join(", ")}
              </div>
              {resourceInfo.warnings.length > 0 && (
                <div
                  className="mt-1"
                  style={{ color: "rgb(var(--os-warn-rgb))" }}
                >
                  {resourceInfo.warnings[0]}
                </div>
              )}
            </div>
          )}
        </HudFrame>
      </div>
    </div>
  );
}

export function SettingsAdminView({
  user,
  capabilities,
  perspective3D,
  reducedMotion,
  performanceMode,
  onUpdateUiSettings,
  onLockedError,
}: {
  user: UserProfileInfo;
  capabilities?: SystemCapabilities | null;
  perspective3D: boolean;
  reducedMotion: boolean;
  performanceMode: boolean;
  onUpdateUiSettings: (patch: {
    perspective_3d?: boolean;
    reduced_motion?: boolean;
    performance_mode?: boolean;
    display_name?: string;
    callsign?: string;
  }) => Promise<void>;
  onLockedError: (r: string) => void;
}) {
  const { qualityTierOverride, setQualityTierOverride, clock24h, setClock24h } =
    useHudStore();
  const { palette, setPalette } = useAetherThemeStore();
  const [displayName, setDisplayName] = useState(user.display_name);
  const [callsign, setCallsign] = useState(user.callsign);
  const [pairInfo, setPairInfo] = useState<{
    device_id: string;
    pair_token: string;
  } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [fetchedCapabilities, setFetchedCapabilities] =
    useState<SystemCapabilities | null>(null);

  useEffect(() => {
    if (capabilities !== undefined) return;
    let cancelled = false;
    apiRequest<SystemCapabilities>("/api/v1/system/capabilities")
      .then((res) => {
        if (!cancelled) setFetchedCapabilities(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [capabilities]);

  const resolvedCapabilities =
    capabilities !== undefined ? capabilities : fetchedCapabilities;

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateUiSettings({ display_name: displayName, callsign });
    setStatus("Operator Cognitive OS profile updated.");
  };

  const enrollPasskey = async () => {
    try {
      if (!window.PublicKeyCredential) {
        setStatus("WebAuthn is not available in this browser.");
        return;
      }
      const begin = await apiRequest<{
        challenge_id: string;
        options: Record<string, unknown>;
      }>(
        "/api/v1/auth/webauthn/register/options",
        { method: "POST" },
        onLockedError,
      );
      const opts = begin.options as { challenge: string; user: { id: string } };
      const dec = (s: string) => {
        const pad = "=".repeat((4 - (s.length % 4)) % 4);
        const bin = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
        return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer;
      };
      const enc = (b: ArrayBuffer) =>
        btoa(String.fromCharCode(...new Uint8Array(b)))
          .replace(/\+/g, "-")
          .replace(/\//g, "_")
          .replace(/=+$/, "");
      const cred = (await navigator.credentials.create({
        publicKey: {
          ...opts,
          challenge: dec(opts.challenge),
          user: { ...opts.user, id: dec(opts.user.id) },
        } as PublicKeyCredentialCreationOptions,
      })) as PublicKeyCredential | null;
      if (!cred) return;
      const resp = cred.response as AuthenticatorAttestationResponse;
      await apiRequest(
        "/api/v1/auth/webauthn/register/verify",
        {
          method: "POST",
          body: JSON.stringify({
            challenge_id: begin.challenge_id,
            label: "Windows Hello / Platform Passkey",
            credential: {
              id: cred.id,
              rawId: enc(cred.rawId),
              type: cred.type,
              response: {
                attestationObject: enc(resp.attestationObject),
                clientDataJSON: enc(resp.clientDataJSON),
              },
            },
          }),
        },
        onLockedError,
      );
      setStatus("Passkey enrolled successfully.");
    } catch (err) {
      setStatus(
        err instanceof Error ? err.message : "Passkey enrollment failed",
      );
    }
  };

  const generateCompanionToken = async () => {
    const res = await apiRequest<{ device_id: string; pair_token: string }>(
      "/api/v1/auth/companion/pair",
      {
        method: "POST",
        body: JSON.stringify({ device_name: "Windows Local Companion" }),
      },
      onLockedError,
    );
    setPairInfo(res);
  };

  const paletteIds: AetherPaletteId[] = ["ember", "titanium", "obsidian", "light"];

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-2">
      <HudFrame title="OPERATOR & COGNITIVE OS APPEARANCE" badge={user.role}>
        <form onSubmit={saveProfile} className="space-y-3 text-xs">
          <div>
            <label
              className="aether-mono mb-1 block text-[10px]"
              style={{ color: "var(--os-text-secondary)" }}
            >
              DISPLAY NAME
            </label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="aether-mono aether-os-input w-full px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label
              className="aether-mono mb-1 block text-[10px]"
              style={{ color: "var(--os-text-secondary)" }}
            >
              OPERATOR CALLSIGN
            </label>
            <input
              value={callsign}
              onChange={(e) => setCallsign(e.target.value)}
              className="aether-mono aether-os-input w-full px-3 py-1.5 text-xs"
            />
          </div>
          <div className="aether-os-inset p-2.5">
            <div
              className="aether-mono mb-2 text-[10px]"
              style={{ color: "var(--os-text-secondary)" }}
            >
              SURFACE THEME & ACCENT PALETTE
            </div>
            <div className="flex flex-wrap gap-1.5">
              {paletteIds.map((pid) => {
                const spec = AETHER_PALETTES[pid];
                const selected = palette === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setPalette(pid)}
                    className={`aether-mono inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] ${
                      selected
                        ? "aether-os-btn-primary font-bold"
                        : "aether-os-btn-ghost"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5"
                      style={{ backgroundColor: spec.swatchHex }}
                    />
                    {spec.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="aether-os-inset flex items-center justify-between p-2.5">
            <span>3D Secondary Topology Quality Tier</span>
            <select
              value={qualityTierOverride}
              onChange={(e) =>
                setQualityTierOverride(e.target.value as QualityTier | "AUTO")
              }
              className="aether-mono aether-os-input px-2 py-1 text-[11px]"
            >
              <option value="AUTO">AUTO ADAPTIVE</option>
              <option value="HIGH">HIGH QUALITY</option>
              <option value="BALANCED">BALANCED</option>
              <option value="LOW">LOW (MOBILE/ECO)</option>
              <option value="FALLBACK">2D FALLBACK ONLY</option>
            </select>
          </div>
          <label className="aether-os-inset flex items-center justify-between p-2.5">
            <span>Reduced Motion Mode</span>
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(e) =>
                onUpdateUiSettings({ reduced_motion: e.target.checked })
              }
            />
          </label>
          <label className="aether-os-inset flex items-center justify-between p-2.5">
            <span>Low-GPU Performance Mode (Disables 3D Scenes)</span>
            <input
              type="checkbox"
              checked={performanceMode}
              onChange={(e) =>
                onUpdateUiSettings({ performance_mode: e.target.checked })
              }
            />
          </label>
          <label className="aether-os-inset flex items-center justify-between p-2.5">
            <span>Spatial Perspective Depth</span>
            <input
              type="checkbox"
              checked={perspective3D}
              onChange={(e) =>
                onUpdateUiSettings({ perspective_3d: e.target.checked })
              }
            />
          </label>
          <label className="aether-os-inset flex items-center justify-between p-2.5">
            <span>24-Hour Digital Clock Format</span>
            <input
              type="checkbox"
              checked={clock24h}
              onChange={(e) => setClock24h(e.target.checked)}
            />
          </label>
          <button
            type="submit"
            className="aether-mono aether-os-btn-solid w-full py-2 text-xs font-bold"
          >
            SAVE OS PREFERENCES
          </button>
          {status && (
            <p className="text-xs" style={{ color: "rgb(var(--os-ok-rgb))" }}>
              {status}
            </p>
          )}
        </form>
      </HudFrame>

      <HudFrame title="PASSKEYS & WINDOWS COMPANION PAIRING" badge="ZERO-TRUST">
        <div className="space-y-3 text-xs">
          <button
            type="button"
            onClick={enrollPasskey}
            className="aether-mono aether-os-btn-warn flex w-full items-center justify-center gap-2 py-2.5 text-xs"
          >
            <Fingerprint className="h-4 w-4" /> ENROLL PASSKEY / WINDOWS HELLO
          </button>

          <div
            className="border-t pt-3"
            style={{ borderColor: "rgb(var(--os-border-rgb) / 0.2)" }}
          >
            <p className="mb-2" style={{ color: "var(--os-text-secondary)" }}>
              Pair the Windows Loopback Companion (`127.0.0.1:8421`) with a
              short-lived HMAC token:
            </p>
            <button
              type="button"
              onClick={generateCompanionToken}
              className="aether-mono aether-os-btn-primary flex w-full items-center justify-center gap-2 py-2 text-xs"
            >
              <Key className="h-4 w-4" /> GENERATE COMPANION PAIRING TOKEN
            </button>
            {pairInfo && (
              <div className="aether-mono aether-os-alert-ok mt-2 p-2.5 text-[10px] break-all">
                <div>DEVICE: {pairInfo.device_id}</div>
                <div className="mt-1">
                  X-Companion-Pair-Token: {pairInfo.pair_token}
                </div>
              </div>
            )}
          </div>
          {resolvedCapabilities?.database && (
            <div className="aether-os-inset flex items-center justify-between gap-2 p-2.5">
              <span
                className="aether-mono text-[10px]"
                style={{ color: "var(--os-text-secondary)" }}
              >
                DATABASE BACKEND
              </span>
              <DatabaseBackendBadge database={resolvedCapabilities.database} />
            </div>
          )}
          <div
            className="aether-os-inset p-2.5 text-[11px]"
            style={{ color: "var(--os-text-secondary)" }}
          >
            <Shield
              className="mr-1 inline h-3.5 w-3.5"
              style={{ color: "rgb(var(--os-accent-rgb))" }}
            />
            Tauri 2 Rust shell source resides in `apps/desktop/src-tauri`;
            native Windows Edge WebView2 launcher runs via `python -m
            services.aether_core.cli serve --open-desktop`.
          </div>
        </div>
      </HudFrame>
    </div>
  );
}
