import React, { Suspense, useCallback, useEffect, useState } from "react";
import {
  Activity,
  FolderKanban,
  GitBranch,
  HardDrive,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Wifi,
  Zap,
} from "lucide-react";
import { AetherCore } from "../components/AetherCore";
import { SystemTaskBar } from "../components/console/SystemConsolePrimitives";
import { HUDFrame } from "../components/hud/HUDFrame";
import { StatusIndicator } from "../components/hud/HudPrimitives";
import { DataFreshnessBadge } from "../components/status/DataFreshnessBadge";
import {
  ActivityStream,
  ConnectionCard,
  RadialGauge,
  SystemClock,
} from "../components/telemetry/TelemetryWidgets";
import { apiRequest } from "../services/api";
import { useHudStore } from "../stores/hudStore";
import type { QualityTier } from "../styles/tokens";
import { LazyInteractiveDataGlobe, LazySystemTelemetryScene } from "../three";
import type {
  CoreVisualState,
  LiveTelemetry,
  ModuleId,
  ProviderHealthSnapshot,
  SentinelState,
  SystemCapabilities,
  UserProfileInfo,
} from "../types/aether";

interface CommandCentreProps {
  user: UserProfileInfo;
  telemetry: LiveTelemetry | null;
  sentinel: SentinelState | null;
  capabilities: SystemCapabilities | null;
  coreState: CoreVisualState;
  setCoreState: (s: CoreVisualState) => void;
  perspective3D: boolean;
  reducedMotion: boolean;
  performanceMode?: boolean;
  qualityOverride?: QualityTier | "AUTO";
  onNavigate: (mod: ModuleId) => void;
  onLockNow: () => void;
  onLockedError: (reason: string) => void;
}

interface QuickNote {
  id: string;
  title: string;
  content: string;
}

export function CommandCentreView({
  user,
  telemetry,
  sentinel,
  capabilities,
  coreState,
  setCoreState,
  perspective3D,
  reducedMotion,
  performanceMode = false,
  qualityOverride = "AUTO",
  onNavigate,
  onLockNow,
  onLockedError,
}: CommandCentreProps) {
  const {
    wsStatus,
    wsLastUpdatedAt,
    providerHealth,
    setProviderHealth,
    setActionLifecycle,
    realtimeEvents,
    clock24h,
  } = useHudStore();

  const [commandInput, setCommandInput] = useState("");
  const [lastReply, setLastReply] = useState<string>(
    "AETHER spatial command matrix ready. Issue natural language, API, or GitHub commands."
  );
  const [activeModel, setActiveModel] = useState("aether-offline-v1");
  const [deviceCount, setDeviceCount] = useState(0);
  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [newNoteText, setNewNoteText] = useState("");
  const [validatingSlug, setValidatingSlug] = useState<string | null>(null);
  const [refreshingHealth, setRefreshingHealth] = useState(false);
  const [telemetryView, setTelemetryView] = useState<"gauges" | "compute3d" | "globe3d">("gauges");

  const loadWorkspaceSummary = useCallback(() => {
    apiRequest<{ devices: Array<{ is_online: boolean }> }>("/api/v1/devices", {}, onLockedError)
      .then((d) => setDeviceCount(d.devices.filter((x) => x.is_online).length))
      .catch(() => {});
    apiRequest<{ notes: QuickNote[] }>("/api/v1/notes", {}, onLockedError)
      .then((n) => setNotes(n.notes))
      .catch(() => {});
    apiRequest<{ providers: ProviderHealthSnapshot[] }>("/api/v1/providers/health", {}, onLockedError)
      .then((h) => setProviderHealth(h.providers))
      .catch(() => {});
  }, [onLockedError, setProviderHealth]);

  useEffect(() => {
    loadWorkspaceSummary();
  }, [loadWorkspaceSummary]);

  const validateSingleProvider = async (slug: string) => {
    if (slug === "github") {
      setRefreshingHealth(true);
      try {
        const res = await apiRequest<{ providers: ProviderHealthSnapshot[] }>(
          "/api/v1/providers/health/refresh",
          { method: "POST" },
          onLockedError
        );
        setProviderHealth(res.providers);
      } finally {
        setRefreshingHealth(false);
      }
      return;
    }
    setValidatingSlug(slug);
    setActionLifecycle("EXECUTING", `Validating ${slug.toUpperCase()} upstream credential`);
    try {
      const res = await apiRequest<{ valid: boolean; message: string }>(
        `/api/v1/providers/${slug}/validate`,
        { method: "POST", body: JSON.stringify({}) },
        onLockedError
      );
      setActionLifecycle(res.valid ? "VERIFIED" : "FAILED", res.message);
      setLastReply(res.message);
      loadWorkspaceSummary();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Validation failed";
      setActionLifecycle("FAILED", msg);
    } finally {
      setValidatingSlug(null);
    }
  };

  const refreshSafeHealth = async () => {
    setRefreshingHealth(true);
    try {
      const res = await apiRequest<{ providers: ProviderHealthSnapshot[] }>(
        "/api/v1/providers/health/refresh",
        { method: "POST" },
        onLockedError
      );
      setProviderHealth(res.providers);
      setActionLifecycle("VERIFIED", "Refreshed backend & GitHub non-paid connectivity");
    } catch {
      setActionLifecycle("FAILED", "Failed refreshing connectivity");
    } finally {
      setRefreshingHealth(false);
    }
  };

  const handleQuickCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    const prompt = commandInput.trim();
    setCommandInput("");
    setCoreState("PROCESSING");
    setActionLifecycle("REQUESTED", `Dispatching "${prompt}" to NLU router`);
    try {
      const res = await apiRequest<{
        intent: string;
        route_module?: ModuleId | null;
        response_text: string;
        executed?: boolean;
        awaiting_confirmation?: boolean;
        ai_result?: { model: string };
      }>(
        "/api/v1/voice/interpret",
        { method: "POST", body: JSON.stringify({ transcript: prompt, execute: true }) },
        onLockedError
      );
      setLastReply(res.response_text);
      if (res.ai_result?.model) setActiveModel(res.ai_result.model);
      if (res.awaiting_confirmation) {
        setActionLifecycle("PERMISSION_REQUIRED", res.response_text);
        setCoreState("WARNING");
      } else {
        setActionLifecycle(res.executed ? "VERIFIED" : "ACKNOWLEDGED", `Intent ${res.intent} handled`);
        setCoreState("RESPONDING");
      }
      if (res.route_module) {
        setTimeout(() => onNavigate(res.route_module as ModuleId), 450);
      }
      setTimeout(() => setCoreState("IDLE"), 1600);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Command failed";
      setLastReply(msg);
      setActionLifecycle("FAILED", msg);
      setCoreState("WARNING");
      setTimeout(() => setCoreState("IDLE"), 1500);
    }
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    const created = await apiRequest<QuickNote>(
      "/api/v1/notes",
      { method: "POST", body: JSON.stringify({ title: "HUD Note", content: newNoteText.trim() }) },
      onLockedError
    );
    setNotes((prev) => [created, ...prev]);
    setNewNoteText("");
  };

  const removeNote = async (id: string) => {
    await apiRequest(`/api/v1/notes/${id}`, { method: "DELETE" }, onLockedError);
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const cpuPct = telemetry ? telemetry.cpu.percent : null;
  const memPct = telemetry ? telemetry.memory.percent : null;
  const primaryDisk = telemetry?.disks?.[0];
  const dlKbps = telemetry ? telemetry.network.download_kbps : null;
  const ulKbps = telemetry ? telemetry.network.upload_kbps : null;
  const dlBarsPct = dlKbps !== null ? Math.min(100, Math.max(4, Math.round((dlKbps / 2048) * 100))) : 0;

  return (
    <div className="perspective-stage mx-auto w-full max-w-[1660px] px-2 pt-1 pb-24 lg:pb-6">
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        {/* LEFT COLUMN (Image 3: Network/Wi-Fi telemetry + Quick Launch + Live Activity) */}
        <section className={`order-2 space-y-3 xl:order-1 xl:col-span-3 ${perspective3D ? "wing-left-3d" : ""}`}>
          <HUDFrame
            title="NETWORK & BACKEND BUS"
            badge={wsStatus.toUpperCase()}
            rightSlot={<DataFreshnessBadge source="WS" lastUpdatedAt={wsLastUpdatedAt} connectionStatus={wsStatus} />}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="font-mono-tech flex items-center gap-1.5 text-xs text-[#EAF7FC]">
                  <Wifi className="h-4 w-4 text-[#00D9F5]" />
                  <span>{telemetry?.hostname ?? "AETHER HOST"}</span>
                </div>
                <div className="font-mono-tech text-[10px] text-[#8BA4B3]">
                  DOWNLINK: {dlKbps !== null ? `${dlKbps.toFixed(1)} KB/s` : "UNAVAILABLE"}
                </div>
                <div className="font-mono-tech text-[10px] text-[#8BA4B3]">
                  UPLINK: {ulKbps !== null ? `${ulKbps.toFixed(1)} KB/s` : "UNAVAILABLE"}
                </div>
                <div className="font-mono-tech text-[10px] text-[#506471]">
                  OPERATOR: {user.callsign}
                </div>
              </div>
              <RadialGauge label="LINK" value={wsStatus === "connected" ? Math.max(25, dlBarsPct) : null} size={92} />
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#05080D]">
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${dlBarsPct}%`, background: "linear-gradient(90deg, #168BFF, #00D9F5)" }}
              />
            </div>
          </HUDFrame>

          <HUDFrame title="QUICK MODULE LINKS" badge="DIRECT">
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: "ai-models" as ModuleId, label: "AI Providers", Icon: Zap },
                { id: "api-testing-lab" as ModuleId, label: "API Testing Lab", Icon: Activity },
                { id: "github-explorer" as ModuleId, label: "GitHub Explorer", Icon: GitBranch },
                { id: "projects" as ModuleId, label: "Projects", Icon: FolderKanban },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onNavigate(id)}
                  className="hud-slant-tab font-mono-tech flex items-center gap-1.5 border border-[#263944] bg-[#090F16] px-2.5 py-2 text-left text-[10px] text-[#EAF7FC] transition hover:border-[#00D9F5] hover:bg-[#151F29]"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[#00D9F5]" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </HUDFrame>

          <HUDFrame title="LIVE ACTIVITY FEED" badge={`${realtimeEvents.length}`}>
            <ActivityStream events={realtimeEvents} />
          </HUDFrame>
        </section>

        {/* CENTER COLUMN (Region C Dominant Circular Reactor + Region F Bottom Control Area) */}
        <section className="order-1 flex flex-col items-center gap-3 xl:order-2 xl:col-span-6">
          <AetherCore
            coreState={coreState}
            activeModel={activeModel}
            taskTitle={lastReply}
            deviceCount={deviceCount}
            cpuPercent={cpuPct ?? 0}
            audioLevel={0}
            sentinelState={sentinel?.state ?? "ONLINE"}
            reducedMotion={reducedMotion}
            performanceMode={performanceMode}
            qualityOverride={qualityOverride}
            onNavigate={onNavigate}
          />

          <SystemTaskBar
            commandInput={commandInput}
            onCommandInputChange={setCommandInput}
            onSubmitCommand={handleQuickCommand}
            onRefreshHealth={refreshSafeHealth}
            onNavigate={onNavigate}
            refreshing={refreshingHealth}
          />
        </section>

        {/* RIGHT COLUMN (Image 3 Section 5: Clock + Env + AI Provider Health + Dual Circular Gauges + Storage/Notes) */}
        <section className={`order-3 space-y-3 xl:order-3 xl:col-span-3 ${perspective3D ? "wing-right-3d" : ""}`}>
          <SystemClock use24h={clock24h} />

          {/* Environment Summary (strictly real backend info, zero invented device claims) */}
          <HUDFrame
            title="ENVIRONMENT TELEMETRY"
            badge={telemetry ? "HOST LIVE" : "AWAITING"}
            rightSlot={
              <button
                type="button"
                onClick={onLockNow}
                className="font-mono-tech inline-flex items-center gap-1 rounded-[2px] border border-[#FF515B]/50 px-1.5 py-0.5 text-[9px] text-[#FF8A91] hover:bg-[#FF515B]/15"
              >
                <Lock className="h-2.5 w-2.5" /> LOCK
              </button>
            }
          >
            <div className="font-mono-tech grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="rounded-[2px] border border-[#263944] bg-[#090F16] px-2 py-1">
                <div className="text-[8.5px] text-[#506471]">PLATFORM</div>
                <div className="truncate text-[#EAF7FC]">{capabilities?.platform ?? telemetry?.os ?? "UNKNOWN"}</div>
              </div>
              <div className="rounded-[2px] border border-[#263944] bg-[#090F16] px-2 py-1">
                <div className="text-[8.5px] text-[#506471]">SIMULATED SANDBOX</div>
                <div className="text-[#F3B34C]">
                  {capabilities?.simulated_devices_enabled ? "LABELED DEMO" : "OFF"}
                </div>
              </div>
            </div>
          </HUDFrame>

          {/* AI Provider & GitHub Verified Health Panel */}
          <HUDFrame
            title="AI & GITHUB STATUS"
            rightSlot={
              <button
                type="button"
                onClick={refreshSafeHealth}
                className="font-mono-tech inline-flex items-center gap-1 text-[9.5px] text-[#00D9F5] hover:underline"
              >
                <RefreshCw className={`h-2.5 w-2.5 ${refreshingHealth ? "animate-spin" : ""}`} /> PROBE
              </button>
            }
          >
            <div className="space-y-2">
              {providerHealth.length === 0 ? (
                <div className="flex items-center justify-between text-xs text-[#8BA4B3]">
                  <span>Awaiting health snapshot...</span>
                  <StatusIndicator state="unknown" />
                </div>
              ) : (
                providerHealth.map((prov) => (
                  <ConnectionCard
                    key={prov.slug}
                    provider={prov}
                    busy={validatingSlug === prov.slug}
                    onValidate={() => validateSingleProvider(prov.slug)}
                    onInspect={() =>
                      onNavigate(prov.slug === "github" ? "github-explorer" : "api-testing-lab")
                    }
                  />
                ))
              )}
            </div>
          </HUDFrame>

          {/* Image 3 Dual Analog Gauges (Real Host CPU / RAM / Storage or Explicit UNAVAILABLE) */}
          <HUDFrame
            title="RESOURCE TELEMETRY"
            rightSlot={
              <div className="font-mono-tech flex gap-1 text-[9px]">
                {(["gauges", "compute3d", "globe3d"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTelemetryView(m)}
                    className={`rounded-[2px] border px-1.5 py-0.5 ${
                      telemetryView === m ? "border-[#00D9F5] text-[#00D9F5]" : "border-[#263944] text-[#8BA4B3]"
                    }`}
                  >
                    {m === "gauges" ? "DIALS" : m === "compute3d" ? "3D" : "NET"}
                  </button>
                ))}
              </div>
            }
          >
            {telemetryView === "gauges" ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <RadialGauge
                    label="CPU"
                    value={cpuPct}
                    size={98}
                    subText={telemetry ? `${telemetry.cpu.core_count} cores` : "UNAVAILABLE"}
                  />
                  <RadialGauge
                    label="MEMORY"
                    value={memPct}
                    size={98}
                    subText={
                      telemetry ? `${telemetry.memory.used_gb}/${telemetry.memory.total_gb} GB` : "UNAVAILABLE"
                    }
                  />
                </div>
                <div className="rounded-[2px] border border-[#263944] bg-[#090F16] px-2.5 py-1.5">
                  <div className="font-mono-tech flex items-center justify-between text-[10px]">
                    <span className="flex items-center gap-1 text-[#8BA4B3]">
                      <HardDrive className="h-3 w-3 text-[#00D9F5]" />
                      {primaryDisk ? `DISK (${primaryDisk.mountpoint})` : "STORAGE"}
                    </span>
                    <span className="text-[#EAF7FC]">
                      {primaryDisk ? `${primaryDisk.percent}% (${primaryDisk.free_gb}GB free)` : "UNAVAILABLE"}
                    </span>
                  </div>
                </div>
              </div>
            ) : telemetryView === "compute3d" ? (
              <Suspense fallback={<div className="h-44" />}>
                <LazySystemTelemetryScene
                  perCore={telemetry?.cpu.per_core ?? []}
                  ramPercent={memPct ?? 0}
                  qualityOverride={qualityOverride}
                  performanceMode={performanceMode}
                />
              </Suspense>
            ) : (
              <Suspense fallback={<div className="h-44" />}>
                <LazyInteractiveDataGlobe
                  downloadKbps={dlKbps ?? 0}
                  uploadKbps={ulKbps ?? 0}
                  connectedCount={Math.max(1, deviceCount)}
                  qualityOverride={qualityOverride}
                  performanceMode={performanceMode}
                />
              </Suspense>
            )}
          </HUDFrame>

          <HUDFrame title="OPERATOR NOTES" badge={`${notes.length}`}>
            <form onSubmit={addNote} className="mb-2 flex gap-1.5">
              <input
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
                placeholder="Pin operator note..."
                className="font-mono-tech flex-1 rounded-[2px] border border-[#263944] bg-[#05080D] px-2 py-1 text-[10.5px] text-white focus:border-[#00D9F5] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add HUD note"
                className="rounded-[2px] border border-[#00D9F5]/50 bg-[#168BFF]/20 px-2 text-[#00D9F5]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
            <div className="max-h-24 space-y-1 overflow-y-auto">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className="font-mono-tech flex items-center justify-between gap-2 rounded-[2px] border border-[#263944] bg-[#090F16] px-2 py-1 text-[10px] text-[#EAF7FC]"
                >
                  <span className="truncate">• {n.content}</span>
                  <button
                    type="button"
                    aria-label="Delete note"
                    onClick={() => removeNote(n.id)}
                    className="shrink-0 text-[#FF515B]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </HUDFrame>
        </section>
      </div>
    </div>
  );
}
