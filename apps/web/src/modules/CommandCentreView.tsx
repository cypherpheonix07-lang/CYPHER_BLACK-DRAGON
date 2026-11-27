import React, { Suspense, useEffect, useState } from "react";
import {
  Cpu,
  HardDrive,
  Lock,
  Mic,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  Zap,
} from "lucide-react";
import { AetherCore } from "../components/AetherCore";
import { ActionLifecycleBar } from "../components/status/ActionLifecycleBar";
import { DataFreshnessBadge } from "../components/status/DataFreshnessBadge";
import { apiRequest } from "../services/api";
import { useHudStore } from "../stores/hudStore";
import type { QualityTier } from "../styles/tokens";
import {
  LazyInteractiveDataGlobe,
  LazySystemTelemetryScene,
  SpatialPanel,
} from "../three";
import type {
  CoreVisualState,
  LiveTelemetry,
  ModuleId,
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

const SLANT_TABS: Array<{ label: string; module: ModuleId }> = [
  { label: "AI ASSISTANT", module: "ai-assistant" },
  { label: "AGENT COMMAND", module: "agents" },
  { label: "VOICE ENGINE", module: "voice" },
  { label: "GESTURE STUDIO", module: "gestures" },
  { label: "GMAIL COMMAND", module: "gmail" },
  { label: "CALENDAR", module: "calendar" },
  { label: "AUTOMATION", module: "automation" },
];

function CalibratedVerticalMeter({
  label,
  valueText,
  percent,
  criticalThreshold = 82,
}: {
  label: string;
  valueText: string;
  percent: number;
  criticalThreshold?: number;
}) {
  const clamped = Math.min(100, Math.max(2, Math.round(percent)));
  const hot = clamped >= criticalThreshold;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex h-28 items-end gap-1">
        <div className="hud-ruler-y h-full w-2.5 opacity-80" aria-hidden="true" />
        <div className="relative flex h-full w-3.5 items-end overflow-hidden rounded-xs border border-[#CBE0F4]/25 bg-[#02050A]">
          <div
            className="w-full transition-all duration-300"
            style={{
              height: `${clamped}%`,
              background: hot
                ? "linear-gradient(to top, #991B1B, #FF2A2A)"
                : "linear-gradient(to top, #1D4ED8, #00E5FF)",
              boxShadow: hot ? "0 0 10px rgba(255,42,42,0.45)" : "0 0 10px rgba(0,229,255,0.35)",
            }}
          />
        </div>
      </div>
      <span className="font-mono-tech text-[9px] font-semibold text-white">{valueText}</span>
      <span className="font-mono-tech text-[8px] tracking-wider text-[#94B8D4] uppercase">{label}</span>
    </div>
  );
}

function AetherDiagnosticSilhouette({ cpuPct, memPct }: { cpuPct: number; memPct: number }) {
  const thermalFill = cpuPct > 75 || memPct > 82 ? "#FF2A2A" : cpuPct > 45 ? "#B91C1C" : "#1E3A5F";
  const armHeat = cpuPct > 55 ? "#DC2626" : "#2563EB";
  return (
    <svg
      viewBox="0 0 150 215"
      className="h-44 w-auto shrink-0 select-none sm:h-48"
      aria-label="AETHER Chassis Telemetry Mesh"
    >
      <defs>
        <linearGradient id="chassisRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#CBE0F4" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.52" />
        </linearGradient>
      </defs>
      {/* Articulated Neural Helm */}
      <polygon
        points="75,12 91,20 93,41 85,54 65,54 57,41 59,20"
        fill="#1E293B"
        fillOpacity="0.72"
        stroke="url(#chassisRim)"
        strokeWidth="1.2"
      />
      <line x1="65" y1="30" x2="85" y2="30" stroke="#00E5FF" strokeWidth="1.8" />
      {/* Neck & Collar Node */}
      <polygon
        points="64,55 86,55 96,68 54,68"
        fill="#0F172A"
        stroke="#93C5FD"
        strokeWidth="0.9"
      />
      {/* Shoulder Pauldrons (thermal active) */}
      <polygon
        points="54,68 28,77 20,104 38,108 50,86"
        fill={thermalFill}
        fillOpacity="0.48"
        stroke="#CBE0F4"
        strokeOpacity="0.65"
        strokeWidth="1"
      />
      <polygon
        points="96,68 122,77 130,104 112,108 100,86"
        fill={thermalFill}
        fillOpacity="0.48"
        stroke="#CBE0F4"
        strokeOpacity="0.65"
        strokeWidth="1"
      />
      {/* Armored Torso Core & Rib Segments */}
      <polygon
        points="50,68 100,68 108,96 93,144 57,144 42,96"
        fill="#0A1220"
        fillOpacity="0.9"
        stroke="#CBE0F4"
        strokeOpacity="0.7"
        strokeWidth="1.15"
      />
      <polygon
        points="58,76 92,76 97,94 86,120 64,120 53,94"
        fill={thermalFill}
        fillOpacity="0.34"
        stroke="#38BDF8"
        strokeOpacity="0.65"
        strokeWidth="0.9"
      />
      {/* Original AETHER Geometric Core Aperture (Triangle + Hex Core) */}
      <polygon points="75,86 84,100 66,100" fill="#00E5FF" fillOpacity="0.72" stroke="#FFFFFF" strokeWidth="0.9" />
      <line x1="62" y1="126" x2="88" y2="126" stroke="#9CC7EB" strokeOpacity="0.6" strokeWidth="1" />
      <line x1="64" y1="134" x2="86" y2="134" stroke="#9CC7EB" strokeOpacity="0.5" strokeWidth="1" />
      {/* Articulated Forearms & Gauntlets */}
      <polygon
        points="38,108 20,104 12,148 26,154 40,126"
        fill={armHeat}
        fillOpacity="0.42"
        stroke="#CBE0F4"
        strokeOpacity="0.62"
        strokeWidth="1"
      />
      <polygon
        points="112,108 130,104 138,148 124,154 110,126"
        fill="#1E3A5F"
        fillOpacity="0.5"
        stroke="#CBE0F4"
        strokeOpacity="0.62"
        strokeWidth="1"
      />
      {/* Pelvis & Upper Greaves Mesh */}
      <polygon
        points="57,144 93,144 102,202 82,204 75,166 68,204 48,202"
        fill="#0F172A"
        fillOpacity="0.72"
        stroke="#93C5FD"
        strokeOpacity="0.55"
        strokeWidth="1"
      />
    </svg>
  );
}

function DiskDialGauge({ primaryPercent, label }: { primaryPercent: number; label: string }) {
  const pct = Math.min(100, Math.max(0, Math.round(primaryPercent)));
  const needleAngle = (pct / 100) * 270 - 135;
  const rad = ((needleAngle - 90) * Math.PI) / 180;
  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg viewBox="0 0 110 110" className="h-full w-full">
        <circle cx="55" cy="55" r="50" fill="#02050A" stroke="#CBE0F4" strokeOpacity="0.45" strokeWidth="1.2" />
        <circle cx="55" cy="55" r="42" fill="none" stroke="#CBE0F4" strokeOpacity="0.25" strokeWidth="0.9" />
        {Array.from({ length: 36 }).map((_, i) => {
          const deg = (i * 360) / 36 - 90;
          const r1 = i % 3 === 0 ? 41 : 45;
          const tRad = (deg * Math.PI) / 180;
          return (
            <line
              key={i}
              x1={55 + Math.cos(tRad) * r1}
              y1={55 + Math.sin(tRad) * r1}
              x2={55 + Math.cos(tRad) * 49}
              y2={55 + Math.sin(tRad) * 49}
              stroke={i % 3 === 0 ? "#FFFFFF" : "#64748B"}
              strokeWidth={i % 3 === 0 ? 1.2 : 0.7}
            />
          );
        })}
        <line x1="18" y1="55" x2="92" y2="55" stroke="#CBE0F4" strokeOpacity="0.2" strokeWidth="0.8" />
        <line x1="55" y1="18" x2="55" y2="92" stroke="#CBE0F4" strokeOpacity="0.2" strokeWidth="0.8" />
        <line
          x1="55"
          y1="55"
          x2={55 + Math.cos(rad) * 34}
          y2={55 + Math.sin(rad) * 34}
          stroke="#00E5FF"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="55" cy="55" r="4" fill="#FFFFFF" />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end pb-2.5 text-center">
        <span className="font-hud text-[11px] font-bold text-white">{pct}%</span>
        <span className="font-mono-tech text-[7px] text-[#8DA6B8]">{label}</span>
      </div>
    </div>
  );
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
  const { wsStatus, wsLastUpdatedAt, wsError, actionPhase, actionDetail, setActionLifecycle } =
    useHudStore();
  const [commandInput, setCommandInput] = useState("");
  const [lastReply, setLastReply] = useState<string>(
    "AETHER orbital command matrix ready. Issue natural language or voice commands."
  );
  const [activeModel, setActiveModel] = useState("aether-offline-v1");
  const [deviceCount, setDeviceCount] = useState(0);
  const [connectedServices, setConnectedServices] = useState(0);
  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [newNoteText, setNewNoteText] = useState("");
  const [audioPulse, setAudioPulse] = useState(0);
  const [telemetryView3D, setTelemetryView3D] = useState<"bars" | "compute3d" | "globe3d">("bars");

  useEffect(() => {
    apiRequest<{ devices: Array<{ is_online: boolean }> }>("/api/v1/devices", {}, onLockedError)
      .then((d) => setDeviceCount(d.devices.filter((x) => x.is_online).length))
      .catch(() => {});
    apiRequest<{ notes: QuickNote[] }>("/api/v1/notes", {}, onLockedError)
      .then((n) => setNotes(n.notes))
      .catch(() => {});
    apiRequest<{ integrations: Array<{ status: string }> }>("/api/v1/integrations", {}, onLockedError)
      .then((i) =>
        setConnectedServices(i.integrations.filter((x) => x.status === "connected" || x.status === "ready").length)
      )
      .catch(() => {});
  }, [onLockedError]);

  const handleQuickCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    const prompt = commandInput.trim();
    setCommandInput("");
    setCoreState("PROCESSING");
    setActionLifecycle("REQUESTED", `Dispatching "${prompt}" to NLU router`);
    try {
      setActionLifecycle("AUTHORIZED", "Session & operator clearance valid");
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
      setActionLifecycle("EXECUTING", `Intent matched: ${res.intent}`);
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
      setTimeout(() => setCoreState("IDLE"), 1800);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Command failed";
      setLastReply(msg);
      setActionLifecycle("FAILED", msg);
      setCoreState("WARNING");
      setTimeout(() => setCoreState("IDLE"), 1600);
    }
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    try {
      const created = await apiRequest<QuickNote>(
        "/api/v1/notes",
        { method: "POST", body: JSON.stringify({ title: "HUD Note", content: newNoteText.trim() }) },
        onLockedError
      );
      setNotes((prev) => [created, ...prev]);
      setNewNoteText("");
    } catch {
      // handled
    }
  };

  const removeNote = async (id: string) => {
    try {
      await apiRequest(`/api/v1/notes/${id}`, { method: "DELETE" }, onLockedError);
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch {
      // handled
    }
  };

  const toggleCoreVoicePulse = () => {
    if (coreState === "LISTENING") {
      setCoreState("IDLE");
      setAudioPulse(0);
    } else {
      setAudioPulse(0);
      onNavigate("voice");
    }
  };

  const cpuPct = telemetry?.cpu.percent ?? 0;
  const memPct = telemetry?.memory.percent ?? 0;
  const dlKbps = telemetry?.network.download_kbps ?? 0;
  const ulKbps = telemetry?.network.upload_kbps ?? 0;
  const dlPct = Math.min(100, Math.round((dlKbps / 2048) * 100));
  const ulPct = Math.min(100, Math.round((ulKbps / 1024) * 100));
  const primaryDisk = telemetry?.disks?.[0];
  const primaryDiskPct = primaryDisk?.percent ?? 0;
  const removableDrives = telemetry?.removable_drives ?? [];
  const onlineProviders = capabilities
    ? Object.values(capabilities.providers).filter(Boolean).length
    : 0;

  return (
    <div className="perspective-stage mx-auto w-full max-w-[1640px] px-1 pt-1 pb-24">
      <div className="grid grid-cols-1 items-center gap-4 xl:grid-cols-12 xl:gap-2">
        {/* LEFT ORBITAL STACK: Blade 1 (SYSTEM DIAGNOSTICS) + Blade 2 (DISK STATUS) */}
        <section className="z-10 order-2 flex flex-col gap-4 xl:order-1 xl:col-span-4 xl:-mr-3">
          {/* BLADE 1: SYSTEM DIAGNOSTICS */}
          <div
            aria-label="System Diagnostics Blade"
            className={`hud-glass hud-blade-diag relative overflow-hidden p-4 ${
              perspective3D ? "blade-diag-tilt" : ""
            }`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#CBE0F4]/20 pb-2">
              <div className="flex items-center gap-2">
                <Cpu className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span className="font-hud text-[11px] font-bold tracking-[0.2em] text-white uppercase">
                  SYSTEM DIAGNOSTICS
                </span>
              </div>
              <div className="font-mono-tech flex items-center gap-1 text-[9px]">
                {(
                  [
                    { id: "bars", label: "HUD" },
                    { id: "compute3d", label: "3D CORE" },
                    { id: "globe3d", label: "GLOBE" },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setTelemetryView3D(mode.id)}
                    className={`rounded border px-1.5 py-0.5 transition ${
                      telemetryView3D === mode.id
                        ? "border-[#00E5FF] bg-[#2563EB]/30 text-white"
                        : "border-[#CBE0F4]/20 text-[#94B8D4] hover:border-[#00E5FF]/50"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {telemetryView3D === "bars" ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  {/* Vertical rotated margin title matching reference blade */}
                  <span className="font-hud hidden text-[10px] font-semibold tracking-[0.28em] text-white/85 xl:inline-block xl:[writing-mode:vertical-rl] xl:rotate-180">
                    TELEMETRY
                  </span>

                  {/* 4 Graduated Ruler Meters */}
                  <div className="grid flex-1 grid-cols-4 gap-2">
                    <CalibratedVerticalMeter label="CPU" valueText={`${Math.round(cpuPct)}%`} percent={cpuPct} />
                    <CalibratedVerticalMeter label="RAM" valueText={`${Math.round(memPct)}%`} percent={memPct} />
                    <CalibratedVerticalMeter
                      label="DOWN"
                      valueText={`${Math.round(dlKbps)}K`}
                      percent={Math.max(4, dlPct)}
                      criticalThreshold={95}
                    />
                    <CalibratedVerticalMeter
                      label="UP"
                      valueText={`${Math.round(ulKbps)}K`}
                      percent={Math.max(4, ulPct)}
                      criticalThreshold={95}
                    />
                  </div>

                  {/* Original AETHER Bio-Cybernetic Chassis Mesh */}
                  <AetherDiagnosticSilhouette cpuPct={cpuPct} memPct={memPct} />
                </div>

                {/* Calibrated Horizontal Download / Upload Bars */}
                <div className="space-y-1.5 border-t border-[#CBE0F4]/15 pt-2">
                  <div>
                    <div className="font-mono-tech mb-0.5 flex justify-between text-[10px] text-[#CFE6F8]">
                      <span>Download</span>
                      <span>{dlKbps.toFixed(1)} KB/s</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-xs border border-[#CBE0F4]/25 bg-[#02050A]">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${Math.max(5, dlPct)}%`,
                          background: "linear-gradient(90deg, #1D4ED8, #00E5FF)",
                        }}
                      />
                    </div>
                    <div className="hud-ruler-x mt-0.5 h-1.5 w-full opacity-65" />
                  </div>
                  <div>
                    <div className="font-mono-tech mb-0.5 flex justify-between text-[10px] text-[#CFE6F8]">
                      <span>Upload</span>
                      <span>{ulKbps.toFixed(1)} KB/s</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-xs border border-[#CBE0F4]/25 bg-[#02050A]">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${Math.max(5, ulPct)}%`,
                          background: "linear-gradient(90deg, #2563EB, #38BDF8)",
                        }}
                      />
                    </div>
                    <div className="hud-ruler-x mt-0.5 h-1.5 w-full opacity-65" />
                  </div>
                </div>
              </div>
            ) : telemetryView3D === "compute3d" ? (
              <Suspense
                fallback={
                  <div className="font-mono-tech flex h-52 items-center justify-center text-xs text-[#00E5FF]">
                    Loading 3D Compute Matrix...
                  </div>
                }
              >
                <LazySystemTelemetryScene
                  perCore={telemetry?.cpu.per_core ?? []}
                  ramPercent={memPct}
                  qualityOverride={qualityOverride}
                  performanceMode={performanceMode}
                />
              </Suspense>
            ) : (
              <Suspense
                fallback={
                  <div className="font-mono-tech flex h-52 items-center justify-center text-xs text-[#00E5FF]">
                    Loading 3D Network Globe...
                  </div>
                }
              >
                <LazyInteractiveDataGlobe
                  downloadKbps={dlKbps}
                  uploadKbps={ulKbps}
                  connectedCount={Math.max(1, connectedServices + deviceCount)}
                  qualityOverride={qualityOverride}
                  performanceMode={performanceMode}
                />
              </Suspense>
            )}
          </div>

          {/* BLADE 2: DISK STATUS */}
          <div
            aria-label="Disk Status Blade"
            className={`hud-glass hud-blade-disk relative overflow-hidden p-4 ${
              perspective3D ? "blade-disk-tilt" : ""
            }`}
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#CBE0F4]/20 pb-1.5">
              <span className="font-hud text-[11px] font-bold tracking-[0.2em] text-white uppercase">
                DISK STATUS
              </span>
              <DataFreshnessBadge
                source="TELEMETRY"
                lastUpdatedAt={wsLastUpdatedAt}
                connectionStatus={wsStatus}
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-2.5">
                {(telemetry?.disks ?? []).length === 0 ? (
                  <p className="font-mono-tech text-[11px] text-[#94B8D4]">
                    Awaiting host drive telemetry...
                  </p>
                ) : (
                  (telemetry?.disks ?? []).slice(0, 3).map((d) => (
                    <div key={d.mountpoint}>
                      <div className="font-mono-tech mb-0.5 flex items-baseline justify-between gap-2 text-[10px]">
                        <span className="truncate font-semibold text-white">{d.mountpoint}</span>
                        <span className="font-hud text-sm font-bold text-[#38BDF8]">{d.percent}%</span>
                      </div>
                      <div className="h-4 w-full overflow-hidden border border-[#CBE0F4]/30 bg-[#02050A]">
                        <div
                          className="h-full transition-all duration-300"
                          style={{
                            width: `${Math.max(4, d.percent)}%`,
                            background: "linear-gradient(90deg, #1D4ED8 0%, #2563EB 55%, #00E5FF 100%)",
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="hud-ruler-x mt-0.5 h-1.5 w-3/4 opacity-70" />
                        <span className="font-mono-tech text-[8.5px] text-[#94B8D4]">
                          {d.used_gb}/{d.total_gb}GB
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <DiskDialGauge
                primaryPercent={primaryDiskPct}
                label={primaryDisk?.mountpoint ?? "DISK"}
              />
            </div>
          </div>
        </section>

        {/* CENTER STAGE: ORBITAL PRECISION COMPASS CORE + NLU COMMAND CONSOLE */}
        <section className="z-20 order-1 flex flex-col items-center gap-3 xl:order-2 xl:col-span-5">
          <AetherCore
            coreState={coreState}
            activeModel={activeModel}
            taskTitle={lastReply}
            deviceCount={deviceCount}
            cpuPercent={cpuPct}
            audioLevel={audioPulse}
            sentinelState={sentinel?.state ?? "ONLINE"}
            reducedMotion={reducedMotion}
            performanceMode={performanceMode}
            qualityOverride={qualityOverride}
            onCoreClick={toggleCoreVoicePulse}
            onNavigate={onNavigate}
          />

          {/* Compact Obsidian Natural-Language & Voice Dispatch Console */}
          <div className="hud-glass hud-chamfer w-full max-w-[540px] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-tech text-[10px] tracking-wider text-[#94B8D4]">
                OPERATOR: <strong className="text-white">{user.callsign}</strong> ·{" "}
                <span className="text-[#00E5FF]">{onlineProviders} AI PROVIDERS</span>
              </span>
              <span className="font-mono-tech text-[10px] text-[#64748B]">
                {wsError ? "RECONNECTING" : `${telemetry?.hostname ?? "AETHER-NODE"}`}
              </span>
            </div>

            <div className="mb-2">
              <ActionLifecycleBar phase={actionPhase} detail={actionDetail} />
            </div>

            <form onSubmit={handleQuickCommand} className="flex gap-2">
              <input
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="Command AETHER (e.g. 'open calendar', 'turn on desk lamp')"
                className="font-mono-tech flex-1 rounded border border-[#CBE0F4]/25 bg-[#02050A] px-3 py-2 text-xs text-white placeholder-[#5B758C] focus:border-[#00E5FF] focus:outline-none"
              />
              <button
                type="button"
                onClick={toggleCoreVoicePulse}
                title="Open Voice Engine"
                aria-label="Open Voice Engine"
                className="rounded border border-[#CBE0F4]/25 bg-[#02050A] px-2.5 text-[#00E5FF] transition hover:border-[#00E5FF] hover:bg-[#2563EB]/20"
              >
                <Mic className="h-4 w-4" />
              </button>
              <button
                type="submit"
                className="font-hud flex items-center gap-1 rounded border border-[#00E5FF]/60 bg-[#2563EB]/25 px-3 py-2 text-[10px] font-semibold tracking-wider text-white transition hover:bg-[#00E5FF]/25"
              >
                <Send className="h-3.5 w-3.5 text-[#00E5FF]" />
                EXEC
              </button>
            </form>
          </div>
        </section>

        {/* RIGHT ORBITAL STACK: Matrix Shortcuts & Notes + Lower-Right USB Storage Blade */}
        <section className="z-10 order-3 flex flex-col gap-4 xl:order-3 xl:col-span-3 xl:-ml-3">
          {/* Upper-Right Compact Quick Matrix & Pinned HUD Notes */}
          <SpatialPanel
            title="ORBITAL MATRIX"
            badge={`${connectedServices} LINKED`}
            perspective3D={perspective3D}
            side="right"
            accent="cyan"
          >
            <div className="mb-3 grid grid-cols-2 gap-1.5">
              {SLANT_TABS.map((tab) => (
                <button
                  key={tab.module}
                  type="button"
                  onClick={() => onNavigate(tab.module)}
                  className="hud-slant-tab font-mono-tech border border-[#CBE0F4]/20 bg-[#030914] px-2.5 py-1.5 text-left text-[9.5px] tracking-wider text-[#CFE6F8] transition hover:border-[#00E5FF] hover:bg-[#2563EB]/20 hover:text-white"
                >
                  {tab.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onNavigate("devices")}
                className="hud-slant-tab font-mono-tech flex items-center gap-1 border border-[#00E5FF]/35 bg-[#2563EB]/20 px-2.5 py-1.5 text-left text-[9.5px] tracking-wider text-[#00E5FF] transition hover:text-white"
              >
                <Zap className="h-3 w-3 shrink-0" />
                DEVICES ({deviceCount})
              </button>
            </div>

            <div className="border-t border-[#CBE0F4]/15 pt-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-mono-tech text-[10px] tracking-widest text-[#94B8D4] uppercase">
                  OPERATOR NOTES
                </span>
                <span className="font-mono-tech text-[9px] text-[#64748B]">{notes.length}</span>
              </div>
              <form onSubmit={addNote} className="mb-2 flex gap-1.5">
                <input
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Pin note..."
                  className="font-mono-tech flex-1 rounded border border-[#CBE0F4]/20 bg-[#02050A] px-2 py-1 text-[10.5px] text-white placeholder-[#5B758C] focus:border-[#00E5FF] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Add HUD note"
                  className="rounded border border-[#00E5FF]/45 bg-[#2563EB]/20 px-2 text-[#00E5FF] hover:bg-[#00E5FF]/25"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>
              <div className="max-h-24 space-y-1 overflow-y-auto">
                {notes.length === 0 ? (
                  <p className="font-mono-tech text-[10px] text-[#64748B]">No pinned notes yet.</p>
                ) : (
                  notes.map((n) => (
                    <div
                      key={n.id}
                      className="font-mono-tech flex items-start justify-between gap-2 rounded border border-[#CBE0F4]/15 bg-[#02050A]/90 px-2 py-1 text-[10px] text-[#CFE6F8]"
                    >
                      <span className="truncate">• {n.content}</span>
                      <button
                        type="button"
                        aria-label="Delete note"
                        onClick={() => removeNote(n.id)}
                        className="shrink-0 text-[#FF6B6B] hover:text-[#FF2A2A]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </SpatialPanel>

          {/* BLADE 3: USB STORAGE INFO + NETWORK MB ARC */}
          <div
            aria-label="USB Storage Info Blade"
            className={`hud-glass hud-blade-usb relative overflow-hidden p-4 ${
              perspective3D ? "blade-usb-tilt" : ""
            }`}
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#CBE0F4]/20 pb-2">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded border border-[#CBE0F4]/35 bg-gradient-to-br from-[#1E293B] to-[#02050A] shadow-inner">
                  <HardDrive className="h-3.5 w-3.5 text-[#00E5FF]" />
                </div>
                <div>
                  <div className="font-hud text-[10.5px] font-bold tracking-[0.18em] text-white uppercase">
                    USB STORAGE INFO
                  </div>
                  <div className="font-mono-tech text-[9px] text-[#94B8D4]">
                    {removableDrives.length} REMOVABLE MOUNTED
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onLockNow}
                className="font-mono-tech flex items-center gap-1 rounded border border-[#FF2A2A]/50 bg-[#FF2A2A]/15 px-2 py-1 text-[9px] text-[#FCA5A5] hover:bg-[#FF2A2A]/25"
                title="Lock Session Immediately"
              >
                <Lock className="h-3 w-3" />
                LOCK
              </button>
            </div>

            {/* Removable Drives Graduated Fill List */}
            <div className="mb-3 space-y-2">
              {removableDrives.length === 0 ? (
                <div className="rounded border border-[#CBE0F4]/20 bg-[#02050A]/90 px-2.5 py-2">
                  <div className="font-mono-tech flex items-center justify-between text-[10px] text-[#94B8D4]">
                    <span>REMOVABLE BUS</span>
                    <span className="text-[#00E5FF]">0 ACTIVE</span>
                  </div>
                  <div className="hud-ruler-x mt-1 h-1.5 w-full opacity-45" />
                </div>
              ) : (
                removableDrives.map((usb) => (
                  <div key={usb.mountpoint}>
                    <div className="font-mono-tech mb-0.5 flex items-baseline justify-between text-[10px]">
                      <span className="truncate font-semibold text-white">
                        ({usb.mountpoint}) {usb.status}
                      </span>
                      <span className="font-hud text-sm font-bold text-[#00E5FF]">{usb.percent}%</span>
                    </div>
                    <div className="h-3 w-full overflow-hidden border border-[#CBE0F4]/25 bg-[#02050A]">
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.max(4, usb.percent)}%`,
                          background: "linear-gradient(90deg, #1D4ED8, #00E5FF)",
                        }}
                      />
                    </div>
                    <div className="hud-ruler-x mt-0.5 h-1.5 w-full opacity-70" />
                  </div>
                ))
              )}
            </div>

            {/* Network MB Badges + Sentinel Footer */}
            <div className="grid grid-cols-2 gap-2 border-t border-[#CBE0F4]/15 pt-2.5">
              <div className="rounded border border-[#2563EB]/45 bg-[#2563EB]/15 px-2 py-1.5">
                <div className="font-mono-tech text-[8.5px] text-[#93C5FD] uppercase">DWN MB</div>
                <div className="font-hud text-xs font-bold text-white">
                  {telemetry ? telemetry.network.bytes_recv_mb.toFixed(0) : "0"}
                </div>
              </div>
              <div className="rounded border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2 py-1.5">
                <div className="font-mono-tech text-[8.5px] text-[#BAE6FD] uppercase">UPL MB</div>
                <div className="font-hud text-xs font-bold text-white">
                  {telemetry ? telemetry.network.bytes_sent_mb.toFixed(0) : "0"}
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 text-[10px]">
              <span className="font-mono-tech truncate text-[#94B8D4]">
                Sentinel: <strong className="text-white">{sentinel?.state ?? "ONLINE"}</strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigate("security")}
                className="font-mono-tech flex items-center gap-1 text-[#FFB020] hover:underline"
              >
                <ShieldAlert className="h-3 w-3" />
                SENTINEL
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
