import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, Cpu, Fingerprint, Folder, Globe, Key, Play, Plus, Shield, Trash2, Workflow } from "lucide-react";
import { HudFrame } from "../components/HudFrame";
import { DataFreshnessBadge } from "../components/status/DataFreshnessBadge";
import { apiRequest } from "../services/api";
import { useHudStore } from "../stores/hudStore";
import type { QualityTier } from "../styles/tokens";
import { LazySystemTelemetryScene } from "../three";
import type { LiveTelemetry, SystemCapabilities, UserProfileInfo } from "../types/aether";

export function AutomationStudioView({ onLockedError }: { onLockedError: (r: string) => void }) {
  const [autos, setAutos] = useState<Array<{ id: string; name: string; description: string; is_enabled?: boolean; trigger_type: string; actions: unknown[]; requires_approval: boolean }>>([]);
  const [execs, setExecs] = useState<Array<{ id: string; status: string; step_logs: Array<Record<string, unknown>>; started_at: string }>>([]);
  const [name, setName] = useState("");
  const [triggerType, setTriggerType] = useState("manual");
  const [actionMsg, setActionMsg] = useState("AETHER routine completed.");
  const [requiresApproval, setRequiresApproval] = useState(false);

  const load = useCallback(async () => {
    const res = await apiRequest<{ automations: typeof autos; executions: typeof execs }>("/api/v1/automations", {}, onLockedError);
    setAutos(res.automations);
    setExecs(res.executions);
  }, [onLockedError]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  const createAuto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await apiRequest("/api/v1/automations", {
      method: "POST",
      body: JSON.stringify({
        name: name.trim(),
        trigger_type: triggerType,
        conditions: [],
        ai_processing: { enabled: true },
        actions: [{ type: "notify", title: name.trim(), message: actionMsg }],
        requires_approval: requiresApproval,
      }),
    }, onLockedError);
    setName("");
    await load();
  };

  const runAuto = async (id: string, approved = false) => {
    await apiRequest(`/api/v1/automations/${id}/run`, {
      method: "POST",
      body: JSON.stringify({ trigger_payload: { source: "manual_studio" }, approved }),
    }, onLockedError);
    await load();
  };

  const toggleEnabled = async (id: string, currentEnabled: boolean) => {
    await apiRequest(`/api/v1/automations/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_enabled: !currentEnabled }),
    }, onLockedError);
    await load();
  };

  const delAuto = async (id: string, autoName: string) => {
    if (!window.confirm(`Delete workflow "${autoName}"?`)) return;
    await apiRequest(`/api/v1/automations/${id}`, { method: "DELETE" }, onLockedError);
    await load();
  };

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <HudFrame title="WORKFLOW PIPELINE BUILDER" subtitle="TRIGGER → CONDITION → AI PROCESSING → PERMISSION → ACTION">
          <form onSubmit={createAuto} className="space-y-2.5 text-xs">
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Workflow Name (e.g. Morning Briefing)" className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-3 py-2 text-white" />
            <select value={triggerType} onChange={(e) => setTriggerType(e.target.value)} className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-3 py-2 text-white">
              <option value="manual">Manual Trigger</option>
              <option value="schedule">Morning Schedule</option>
              <option value="security_event">Sentinel Security Event</option>
              <option value="device_event">Device Telemetry Event</option>
              <option value="gmail_event">Priority Gmail Arrival</option>
              <option value="voice_command">Voice Command Trigger</option>
            </select>
            <input value={actionMsg} onChange={(e) => setActionMsg(e.target.value)} placeholder="Notification / Action Payload" className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-3 py-2 text-white" />
            <label className="font-mono-tech flex items-center gap-2 text-[#9AC5DA]">
              <input type="checkbox" checked={requiresApproval} onChange={(e) => setRequiresApproval(e.target.checked)} />
              Require Explicit Operator Approval Gate
            </label>
            <button type="submit" className="font-hud flex w-full items-center justify-center gap-1.5 rounded border border-[#00E5FF]/70 bg-[#00E5FF]/20 py-2 text-[#00E5FF]">
              <Plus className="h-3.5 w-3.5" /> DEPLOY WORKFLOW
            </button>
          </form>
        </HudFrame>
      </div>

      <div className="space-y-4 lg:col-span-7">
        <HudFrame title="ACTIVE AUTOMATIONS" badge={`${autos.length}`}>
          <div className="space-y-2">
            {autos.length === 0 ? (
              <p className="font-mono-tech text-xs text-[#6E92A6]">No workflows configured yet.</p>
            ) : (
              autos.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#00E5FF]/20 bg-[#04070D]/85 p-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-white">
                      <Workflow className="mr-1.5 inline h-3.5 w-3.5 text-[#00D9F5]" />
                      {a.name}{" "}
                      <span className={`font-mono-tech ml-1 text-[9px] ${a.is_enabled === false ? "text-[#F3B34C]" : "text-[#23D99A]"}`}>
                        ({a.is_enabled === false ? "PAUSED" : "ACTIVE"})
                      </span>
                    </div>
                    <div className="font-mono-tech text-[10px] text-[#7DA7BE]">TRIGGER: {a.trigger_type} · APPROVAL: {a.requires_approval ? "YES" : "NO"}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => toggleEnabled(a.id, a.is_enabled !== false)} className="font-mono-tech rounded border border-[#263944] px-2 py-1 text-[10px] text-[#8BA4B3] hover:text-white">
                      {a.is_enabled === false ? "RESUME" : "PAUSE"}
                    </button>
                    <button type="button" onClick={() => runAuto(a.id, true)} className="font-mono-tech inline-flex items-center gap-1 rounded border border-[#00FFA3]/50 bg-[#00FFA3]/15 px-2.5 py-1 text-[10px] text-[#00FFA3]">
                      <Play className="h-3 w-3" /> RUN
                    </button>
                    <button type="button" aria-label={`Delete automation ${a.name}`} onClick={() => delAuto(a.id, a.name)} className="rounded border border-[#FF2A2A]/40 px-2 py-1 text-[#FF8A8A]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </HudFrame>

        <HudFrame title="EXECUTION LOGS" badge={`${execs.length}`}>
          <div className="max-h-52 space-y-1.5 overflow-y-auto">
            {execs.map((e) => (
              <div key={e.id} className="font-mono-tech rounded border border-[#00E5FF]/15 bg-[#04070D]/80 p-2 text-[10px]">
                <div className="flex justify-between text-[#00E5FF]">
                  <span>STATUS: {e.status.toUpperCase()}</span>
                  <span>{new Date(e.started_at).toLocaleString()}</span>
                </div>
                <div className="mt-1 text-[#A7D2E6]">{JSON.stringify(e.step_logs)}</div>
              </div>
            ))}
          </div>
        </HudFrame>
      </div>
    </div>
  );
}

export function FileIntelligenceView({ onLockedError }: { onLockedError: (r: string) => void }) {
  const [relPath, setRelPath] = useState("");
  const [entries, setEntries] = useState<Array<{ name: string; is_dir: boolean; size_bytes: number; relative_path: string }>>([]);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<string>("");
  const [err, setErr] = useState<string | null>(null);

  const loadDir = useCallback(async (path: string) => {
    setErr(null);
    try {
      const res = await apiRequest<{ entries: typeof entries }>("/api/v1/companion/execute", {
        method: "POST",
        body: JSON.stringify({ tool_id: "list_workspace_files", params: { relative_path: path } }),
      }, onLockedError);
      setEntries(res.entries);
      setRelPath(path);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed listing workspace");
    }
  }, [onLockedError]);

  useEffect(() => { loadDir(""); }, [loadDir]);

  const openEntry = async (entry: typeof entries[0]) => {
    if (entry.is_dir) {
      await loadDir(entry.relative_path);
      return;
    }
    const res = await apiRequest<{ content: string }>("/api/v1/companion/execute", {
      method: "POST",
      body: JSON.stringify({ tool_id: "read_workspace_file", params: { relative_path: entry.relative_path } }),
    }, onLockedError);
    setSelectedFile(entry.relative_path);
    setFileContent(res.content);
  };

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <HudFrame title="WORKSPACE FILE INTELLIGENCE" subtitle="Strictly confined inside allowed workspace roots" badge={relPath || "/"}>
          {relPath && (
            <button type="button" onClick={() => loadDir("")} className="font-mono-tech mb-2 rounded border border-[#00E5FF]/40 px-2 py-1 text-[10px] text-[#00E5FF]">
              ← WORKSPACE ROOT
            </button>
          )}
          {err && <p className="mb-2 text-xs text-[#FF8080]">{err}</p>}
          <div className="max-h-[420px] space-y-1 overflow-y-auto">
            {entries.map((e) => (
              <button
                key={e.relative_path}
                type="button"
                onClick={() => openEntry(e)}
                className="font-mono-tech flex w-full items-center justify-between rounded border border-[#00E5FF]/15 bg-[#04070D]/80 px-2.5 py-1.5 text-left text-xs text-[#C6E8F8] hover:border-[#00E5FF]"
              >
                <span className="truncate"><Folder className="mr-1.5 inline h-3.5 w-3.5 text-[#00E5FF]" />{e.name}{e.is_dir ? "/" : ""}</span>
                <span className="text-[10px] text-[#6E92A6]">{e.is_dir ? "DIR" : `${e.size_bytes}B`}</span>
              </button>
            ))}
          </div>
        </HudFrame>
      </div>
      <div className="lg:col-span-7">
        <HudFrame title={selectedFile || "FILE PREVIEW"} badge="READ-ONLY SAFE">
          <pre className="font-mono-tech max-h-[450px] overflow-auto whitespace-pre-wrap rounded bg-[#02050A] p-3 text-[11px] text-[#CBEAF7]">
            {fileContent ?? "Select a file from the allowed workspace tree to inspect its contents."}
          </pre>
        </HudFrame>
      </div>
    </div>
  );
}

export function BrowserControlView({ onLockedError }: { onLockedError: (r: string) => void }) {
  const [url, setUrl] = useState("https://example.com");
  const [res, setRes] = useState<{ url: string; status_code: number; title: string; preview: string; untrusted_content_warning: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const inspect = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const data = await apiRequest<typeof res>("/api/v1/browser/inspect", {
        method: "POST",
        body: JSON.stringify({ url }),
      }, onLockedError);
      setRes(data);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "URL inspection blocked or failed");
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame title="BROWSER AGENT // SSRF-PROTECTED INSPECTOR" subtitle="Private/loopback networks blocked; fetched pages isolated as untrusted data">
        <form onSubmit={inspect} className="flex gap-2">
          <input value={url} onChange={(e) => setUrl(e.target.value)} className="font-mono-tech flex-1 rounded border border-[#00E5FF]/30 bg-[#04070D] px-3 py-2 text-xs text-white" />
          <button type="submit" className="font-hud inline-flex items-center gap-1.5 rounded border border-[#00E5FF]/70 bg-[#00E5FF]/20 px-4 py-2 text-xs text-[#00E5FF]">
            <Globe className="h-3.5 w-3.5" /> INSPECT
          </button>
        </form>
        {err && <p className="mt-2 text-xs text-[#FF8080]">{err}</p>}
        {res && (
          <div className="mt-3 space-y-2 text-xs">
            <div className="rounded border border-[#FFB020]/40 bg-[#FF5500]/10 p-2 text-[11px] text-[#FFE0A3]">{res.untrusted_content_warning}</div>
            <div className="font-mono-tech text-[#00E5FF]">HTTP {res.status_code} · TITLE: {res.title || "(none)"}</div>
            <pre className="font-mono-tech max-h-80 overflow-auto whitespace-pre-wrap rounded border border-[#00E5FF]/20 bg-[#02050A] p-3 text-[11px] text-[#CBEAF7]">{res.preview}</pre>
          </div>
        )}
      </HudFrame>
    </div>
  );
}

export function ActivityTimelineView({ onLockedError }: { onLockedError: (r: string) => void }) {
  const [data, setData] = useState<{
    audit_logs: Array<{ id: string; actor: string; action: string; resource: string; outcome: string; created_at: string }>;
    security_events: Array<{ id: string; event_type: string; severity: string; summary: string; created_at: string }>;
    notifications: Array<{ id: string; title: string; message: string; severity: string; created_at: string }>;
  } | null>(null);

  useEffect(() => {
    apiRequest<typeof data>("/api/v1/activity", {}, onLockedError).then(setData).catch(() => {});
  }, [onLockedError]);

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-2">
      <HudFrame title="AUDIT TRAIL" badge={`${data?.audit_logs.length ?? 0}`}>
        <div className="max-h-96 space-y-1.5 overflow-y-auto">
          {(data?.audit_logs || []).map((a) => (
            <div key={a.id} className="font-mono-tech flex justify-between rounded border border-[#00E5FF]/15 bg-[#04070D]/80 px-2.5 py-1.5 text-[11px]">
              <span className="text-white"><Activity className="mr-1 inline h-3 w-3 text-[#00E5FF]" />{a.action} ({a.resource})</span>
              <span className="text-[#00FFA3]">{a.outcome}</span>
            </div>
          ))}
        </div>
      </HudFrame>
      <HudFrame title="NOTIFICATIONS & SECURITY ALERTS" badge={`${data?.notifications.length ?? 0}`}>
        <div className="max-h-96 space-y-1.5 overflow-y-auto">
          {(data?.notifications || []).map((n) => (
            <div key={n.id} className="rounded border border-[#FFB020]/25 bg-[#04070D]/80 p-2 text-xs">
              <div className="font-semibold text-[#FFB020]">{n.title}</div>
              <div className="text-[#CBEAF7]">{n.message}</div>
            </div>
          ))}
        </div>
      </HudFrame>
    </div>
  );
}

export function AnalyticsDiagnosticsView({ onLockedError, telemetry, capabilities }: { onLockedError: (r: string) => void; telemetry: LiveTelemetry | null; capabilities: SystemCapabilities | null }) {
  const { qualityTierOverride, wsStatus, wsLastUpdatedAt, wsError } = useHudStore();
  const [analytics, setAnalytics] = useState<{ ai_responses_count: number; total_tokens: number; estimated_total_cost_usd: number; average_latency_ms: number; online_devices: number; security_events_total: number; usage_by_provider: Record<string, number> } | null>(null);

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
    apiRequest<typeof analytics>("/api/v1/analytics", {}, onLockedError).then(setAnalytics).catch(() => {});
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
        <span className="font-mono-tech text-[10px] text-[#7DA7BE]">
          GPU QUALITY: {qualityTierOverride}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "AI RESPONSES", val: analytics?.ai_responses_count ?? 0 },
          { label: "TOTAL TOKENS", val: analytics?.total_tokens ?? 0 },
          { label: "AVG LATENCY", val: `${analytics?.average_latency_ms ?? 0} ms` },
          { label: "EST COST USD", val: `$${analytics?.estimated_total_cost_usd ?? 0}` },
        ].map((kpi) => (
          <HudFrame key={kpi.label} title={kpi.label}>
            <div className="font-hud text-2xl font-bold text-[#00E5FF]">{kpi.val}</div>
          </HudFrame>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <HudFrame title="3D COMPUTE & MEMORY TOPOLOGY" badge={`${telemetry?.cpu.core_count ?? 0} THREADS`}>
          <Suspense fallback={<div className="h-[200px]" />}>
            <LazySystemTelemetryScene perCore={telemetry?.cpu.per_core ?? []} ramPercent={telemetry?.memory.percent ?? 0} />
          </Suspense>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {(telemetry?.cpu.per_core || []).map((pct, idx) => (
              <div key={idx} className="font-mono-tech rounded border border-[#00E5FF]/20 bg-[#04070D] p-2 text-[10px]">
                <div className="flex justify-between text-[#8AB6CB]"><span>CORE {idx}</span><span>{pct}%</span></div>
                <div className="mt-1 h-1.5 rounded bg-[#08101C]">
                  <div className="h-full bg-[#00E5FF]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </HudFrame>

        <HudFrame title="TOP HOST PROCESSES & CAPABILITIES">
          <div className="space-y-1.5">
            {(telemetry?.top_processes || []).map((p) => (
              <div key={p.pid} className="font-mono-tech flex justify-between rounded border border-[#00E5FF]/15 bg-[#04070D]/80 px-2.5 py-1 text-[11px]">
                <span className="text-white"><Cpu className="mr-1 inline h-3 w-3 text-[#FFB020]" />{p.name} ({p.pid})</span>
                <span className="text-[#00E5FF]">{p.memory_mb} MB</span>
              </div>
            ))}
          </div>
          {capabilities && (
            <div className="font-mono-tech mt-3 text-[10px] text-[#7DA7BE]">
              SENTINEL GRACE: {capabilities.sentinel_default_grace_seconds}s · SIMULATED SANDBOX: {String(capabilities.simulated_devices_enabled)}
            </div>
          )}
          {resourceInfo && (
            <div className="font-mono-tech mt-2 rounded border border-[#00E5FF]/20 bg-[#04070D]/80 p-2 text-[10px] text-[#9ED6EC]">
              <div>
                ADAPTIVE MODE: {resourceInfo.quality_mode.toUpperCase()} · VISION CAP: {resourceInfo.vision_target_fps} FPS · WHISPER: {resourceInfo.whisper_model_tier}
              </div>
              <div className="mt-0.5 text-[#7DA7BE]">
                FREE RAM: {resourceInfo.ram_available_gb}/{resourceInfo.ram_total_gb} GB · ONNX: {resourceInfo.onnx_providers.join(", ")}
              </div>
              {resourceInfo.warnings.length > 0 && (
                <div className="mt-1 text-[#FFB020]">{resourceInfo.warnings[0]}</div>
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
  perspective3D,
  reducedMotion,
  performanceMode,
  onUpdateUiSettings,
  onLockedError,
}: {
  user: UserProfileInfo;
  perspective3D: boolean;
  reducedMotion: boolean;
  performanceMode: boolean;
  onUpdateUiSettings: (patch: { perspective_3d?: boolean; reduced_motion?: boolean; performance_mode?: boolean; display_name?: string; callsign?: string }) => Promise<void>;
  onLockedError: (r: string) => void;
}) {
  const { qualityTierOverride, setQualityTierOverride, clock24h, setClock24h, accentColor, setAccentColor } = useHudStore();
  const [displayName, setDisplayName] = useState(user.display_name);
  const [callsign, setCallsign] = useState(user.callsign);
  const [pairInfo, setPairInfo] = useState<{ device_id: string; pair_token: string } | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateUiSettings({ display_name: displayName, callsign });
    setStatus("Operator HUD profile updated.");
  };

  const enrollPasskey = async () => {
    try {
      if (!window.PublicKeyCredential) {
        setStatus("WebAuthn is not available in this browser.");
        return;
      }
      const begin = await apiRequest<{ challenge_id: string; options: Record<string, unknown> }>("/api/v1/auth/webauthn/register/options", { method: "POST" }, onLockedError);
      const opts = begin.options as { challenge: string; user: { id: string } };
      const dec = (s: string) => {
        const pad = "=".repeat((4 - (s.length % 4)) % 4);
        const bin = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
        return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer;
      };
      const enc = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      const cred = (await navigator.credentials.create({
        publicKey: { ...opts, challenge: dec(opts.challenge), user: { ...opts.user, id: dec(opts.user.id) } } as PublicKeyCredentialCreationOptions,
      })) as PublicKeyCredential | null;
      if (!cred) return;
      const resp = cred.response as AuthenticatorAttestationResponse;
      await apiRequest("/api/v1/auth/webauthn/register/verify", {
        method: "POST",
        body: JSON.stringify({
          challenge_id: begin.challenge_id,
          label: "Windows Hello / Platform Passkey",
          credential: {
            id: cred.id,
            rawId: enc(cred.rawId),
            type: cred.type,
            response: { attestationObject: enc(resp.attestationObject), clientDataJSON: enc(resp.clientDataJSON) },
          },
        }),
      }, onLockedError);
      setStatus("Passkey enrolled successfully.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Passkey enrollment failed");
    }
  };

  const generateCompanionToken = async () => {
    const res = await apiRequest<{ device_id: string; pair_token: string }>("/api/v1/auth/companion/pair", {
      method: "POST",
      body: JSON.stringify({ device_name: "Windows Local Companion" }),
    }, onLockedError);
    setPairInfo(res);
  };

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-2">
      <HudFrame title="OPERATOR & HUD VISUAL ENGINE" badge={user.role}>
        <form onSubmit={saveProfile} className="space-y-3 text-xs">
          <div>
            <label className="font-mono-tech mb-1 block text-[10px] text-[#7DA7BE]">DISPLAY NAME</label>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-3 py-1.5 text-white" />
          </div>
          <div>
            <label className="font-mono-tech mb-1 block text-[10px] text-[#7DA7BE]">HUD CALLSIGN</label>
            <input value={callsign} onChange={(e) => setCallsign(e.target.value)} className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-3 py-1.5 text-white" />
          </div>
          <label className="flex items-center justify-between rounded border border-[#00E5FF]/20 bg-[#04070D]/80 p-2.5">
            <span>3D Perspective HUD Wings</span>
            <input type="checkbox" checked={perspective3D} onChange={(e) => onUpdateUiSettings({ perspective_3d: e.target.checked })} />
          </label>
          <div className="flex items-center justify-between rounded border border-[#00E5FF]/20 bg-[#04070D]/80 p-2.5">
            <span>3D Graphics Quality Tier</span>
            <select
              value={qualityTierOverride}
              onChange={(e) => setQualityTierOverride(e.target.value as QualityTier | "AUTO")}
              className="font-mono-tech rounded border border-[#00E5FF]/30 bg-[#08101C] px-2 py-1 text-[11px] text-[#00E5FF]"
            >
              <option value="AUTO">AUTO ADAPTIVE</option>
              <option value="HIGH">HIGH QUALITY</option>
              <option value="BALANCED">BALANCED</option>
              <option value="LOW">LOW (MOBILE/ECO)</option>
              <option value="FALLBACK">2D FALLBACK ONLY</option>
            </select>
          </div>
          <label className="flex items-center justify-between rounded border border-[#00E5FF]/20 bg-[#04070D]/80 p-2.5">
            <span>Reduced Motion Mode</span>
            <input type="checkbox" checked={reducedMotion} onChange={(e) => onUpdateUiSettings({ reduced_motion: e.target.checked })} />
          </label>
          <label className="flex items-center justify-between rounded border border-[#00E5FF]/20 bg-[#04070D]/80 p-2.5">
            <span>Low-GPU Performance Mode (Disables 3D Particles)</span>
            <input type="checkbox" checked={performanceMode} onChange={(e) => onUpdateUiSettings({ performance_mode: e.target.checked })} />
          </label>
          <label className="flex items-center justify-between rounded border border-[#00E5FF]/20 bg-[#04070D]/80 p-2.5">
            <span>24-Hour Digital Clock Format</span>
            <input type="checkbox" checked={clock24h} onChange={(e) => setClock24h(e.target.checked)} />
          </label>
          <div className="flex items-center justify-between rounded border border-[#00E5FF]/20 bg-[#04070D]/80 p-2.5">
            <span>HUD Illumination Accent</span>
            <select
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              className="font-mono-tech rounded border border-[#00E5FF]/30 bg-[#08101C] px-2 py-1 text-[11px] text-[#00D9F5]"
            >
              <option value="#00D9F5">Arc Cyan (#00D9F5)</option>
              <option value="#168BFF">Electric Blue (#168BFF)</option>
              <option value="#00B9C7">Teal Matrix (#00B9C7)</option>
            </select>
          </div>
          <button type="submit" className="font-hud w-full rounded border border-[#00E5FF]/70 bg-[#00E5FF]/20 py-2 text-[#00E5FF]">SAVE HUD PREFERENCES</button>
          {status && <p className="text-xs text-[#00FFA3]">{status}</p>}
        </form>
      </HudFrame>

      <HudFrame title="PASSKEYS & WINDOWS COMPANION PAIRING" badge="ZERO-TRUST">
        <div className="space-y-3 text-xs">
          <button type="button" onClick={enrollPasskey} className="font-hud flex w-full items-center justify-center gap-2 rounded border border-[#FFB020]/60 bg-[#FF5500]/15 py-2.5 text-[#FFB020]">
            <Fingerprint className="h-4 w-4" /> ENROLL PASSKEY / WINDOWS HELLO
          </button>

          <div className="border-t border-[#00E5FF]/15 pt-3">
            <p className="mb-2 text-[#9CC7DB]">
              Pair the Windows Loopback Companion (`127.0.0.1:8421`) with a short-lived HMAC token:
            </p>
            <button type="button" onClick={generateCompanionToken} className="font-mono-tech flex w-full items-center justify-center gap-2 rounded border border-[#00E5FF]/50 bg-[#00E5FF]/15 py-2 text-[#00E5FF]">
              <Key className="h-4 w-4" /> GENERATE COMPANION PAIRING TOKEN
            </button>
            {pairInfo && (
              <div className="font-mono-tech mt-2 rounded border border-[#00E5FF]/30 bg-[#02050A] p-2.5 text-[10px] break-all text-[#00FFA3]">
                <div>DEVICE: {pairInfo.device_id}</div>
                <div className="mt-1">X-Companion-Pair-Token: {pairInfo.pair_token}</div>
              </div>
            )}
          </div>
          <div className="rounded border border-[#00E5FF]/20 bg-[#04070D]/80 p-2.5 text-[11px] text-[#7DA7BE]">
            <Shield className="mr-1 inline h-3.5 w-3.5 text-[#00E5FF]" />
            Tauri 2 Rust shell source resides in `apps/desktop/src-tauri`; native Windows Edge WebView2 launcher runs via `python -m services.aether_core.cli serve --open-desktop`.
          </div>
        </div>
      </HudFrame>
    </div>
  );
}
