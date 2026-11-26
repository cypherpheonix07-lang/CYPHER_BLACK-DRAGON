import React, { Suspense, useEffect, useState } from "react";
import { Globe, Lock, Mic, Plus, Send, ShieldAlert, Trash2, Zap } from "lucide-react";
import { AetherCore } from "../components/AetherCore";
import { HudFrame } from "../components/HudFrame";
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
  const [clock, setClock] = useState(() => new Date());
  const [commandInput, setCommandInput] = useState("");
  const [lastReply, setLastReply] = useState<string>(
    "AETHER spatial command matrix ready. Type or speak an instruction."
  );
  const [activeModel, setActiveModel] = useState("aether-offline-v1");
  const [deviceCount, setDeviceCount] = useState(0);
  const [connectedServices, setConnectedServices] = useState(0);
  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [newNoteText, setNewNoteText] = useState("");
  const [audioPulse, setAudioPulse] = useState(0);
  const [telemetryView3D, setTelemetryView3D] = useState<"bars" | "compute3d" | "globe3d">("bars");

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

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
  const ramPct = telemetry?.memory.percent ?? 0;
  const dlKbps = telemetry?.network.download_kbps ?? 0;
  const ulKbps = telemetry?.network.upload_kbps ?? 0;
  const timeStr = clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  const dayNum = String(clock.getDate()).padStart(2, "0");
  const monthStr = clock.toLocaleString("en-US", { month: "short" }).toUpperCase();

  const matrixNodes = [
    { code: "CPU", ok: cpuPct < 90 },
    { code: "MEM", ok: ramPct < 90 },
    { code: "SEC", ok: sentinel?.state === "SECURE" },
    { code: "MIC", ok: Boolean(capabilities?.audio.python_mic_available) },
    { code: "TTS", ok: Boolean(capabilities?.audio.local_tts_available) },
    { code: "OAI", ok: Boolean(capabilities?.providers.openai_key_set) },
    { code: "GEM", ok: Boolean(capabilities?.providers.gemini_key_set) },
    { code: "CLD", ok: Boolean(capabilities?.providers.anthropic_key_set) },
    { code: "GGL", ok: Boolean(capabilities?.providers.google_oauth_set) },
  ];

  return (
    <div className="perspective-stage mx-auto grid max-w-[1640px] grid-cols-1 gap-4 px-3 pt-2 pb-24 xl:grid-cols-12">
      {/* LEFT PERSPECTIVE WING (Refs 03, 05, 06, 07) */}
      <aside className="space-y-3 xl:col-span-3">
        <SpatialPanel
          title={user.callsign || "OPERATOR-01"}
          badge="ONLINE"
          accent="amber"
          perspective3D={perspective3D && !reducedMotion}
          side="left"
          headerRight={
            <span className="font-mono-tech text-[10px] text-[#FFE0A3]">
              {user.display_name} · {user.role}
            </span>
          }
        >
          <div className="flex items-center justify-between gap-2">
              <div className="font-mono-tech text-[11px] text-[#B7DCEB]">
                <div>HOST: {telemetry?.hostname || "LOCAL-HOST"}</div>
                <div className="text-[10px] text-[#7DA7BE]">{telemetry?.os || "Telemetry Syncing..."}</div>
              </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#FFB020]/70 bg-[#FF5500]/15 text-[#FFB020]">
              <Zap className="h-5 w-5" />
            </div>
          </div>
          {/* Slanted Launch Tabs (Ref 05) */}
          <div className="mt-3 space-y-1.5">
            {SLANT_TABS.map((t) => (
              <button
                key={t.module}
                type="button"
                onClick={() => onNavigate(t.module)}
                className="hud-slant-tab font-mono-tech flex w-full items-center justify-between border border-[#00E5FF]/25 bg-[#081524]/85 px-3 py-1.5 text-[11px] tracking-wider text-[#B6E7FA] transition hover:border-[#00E5FF] hover:bg-[#00E5FF]/15 hover:text-white"
              >
                <span>{t.label}</span>
                <span className="text-[#00E5FF]">›</span>
              </button>
            ))}
          </div>
        </SpatialPanel>

        {/* SYSTEM DIAGNOSTICS / 3D TOPOLOGY SWITCHER (Refs 02, 03, 07) */}
        <SpatialPanel
          title="SYSTEM DIAGNOSTICS"
          badge={`${cpuPct.toFixed(0)}% CPU`}
          perspective3D={perspective3D && !reducedMotion}
          side="left"
          headerRight={
            <div className="flex gap-1">
              {(["bars", "compute3d", "globe3d"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTelemetryView3D(m)}
                  className={`font-mono-tech rounded border px-1.5 py-0.5 text-[9px] uppercase ${
                    telemetryView3D === m
                      ? "border-[#00E5FF] bg-[#00E5FF]/20 text-[#00E5FF]"
                      : "border-[#00E5FF]/20 text-[#7DA7BE]"
                  }`}
                >
                  {m === "bars" ? "2D" : m === "compute3d" ? "3D CPU" : "GLOBE"}
                </button>
              ))}
            </div>
          }
        >
          {telemetryView3D === "bars" && (
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: "CPU", val: cpuPct, color: "#00E5FF" },
                { label: "RAM", val: ramPct, color: "#FFB020" },
                { label: "DL", val: Math.min(100, dlKbps / 10), color: "#00FFA3" },
                { label: "UL", val: Math.min(100, ulKbps / 10), color: "#FF5500" },
              ].map((bar) => (
                <div key={bar.label} className="flex flex-col items-center">
                  <div className="flex h-24 w-5 flex-col-reverse gap-0.5 rounded border border-[#00E5FF]/20 bg-[#02050A] p-0.5">
                    {Array.from({ length: 10 }).map((_, idx) => {
                      const active = bar.val >= (idx + 1) * 10;
                      return (
                        <span
                          key={idx}
                          style={{ backgroundColor: active ? bar.color : "rgba(255,255,255,0.06)" }}
                          className="h-2 w-full rounded-[1px]"
                        />
                      );
                    })}
                  </div>
                  <span className="font-mono-tech mt-1 text-[10px] text-[#8BB6CA]">{bar.label}</span>
                </div>
              ))}
            </div>
          )}

          {telemetryView3D === "compute3d" && (
            <Suspense fallback={<div className="h-[200px]" />}>
              <LazySystemTelemetryScene
                perCore={telemetry?.cpu.per_core ?? []}
                ramPercent={ramPct}
                qualityOverride={qualityOverride}
                performanceMode={performanceMode}
              />
            </Suspense>
          )}

          {telemetryView3D === "globe3d" && (
            <Suspense fallback={<div className="h-[220px]" />}>
              <LazyInteractiveDataGlobe
                downloadKbps={dlKbps}
                uploadKbps={ulKbps}
                connectedCount={connectedServices}
                qualityOverride={qualityOverride}
                performanceMode={performanceMode}
              />
            </Suspense>
          )}

          <div className="font-mono-tech mt-3 grid grid-cols-2 gap-1.5 text-[10px] text-[#9BC4D8]">
            <div>RAM: {telemetry?.memory.used_gb ?? 0}/{telemetry?.memory.total_gb ?? 0} GB</div>
            <div>CORES: {telemetry?.cpu.core_count ?? "-"}</div>
            <div>DOWN: {dlKbps.toFixed(1)} KB/s</div>
            <div>UP: {ulKbps.toFixed(1)} KB/s</div>
          </div>

          {/* 3-Letter Micro LED Status Matrix (Ref 02) */}
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {matrixNodes.map((n) => (
              <div
                key={n.code}
                className="font-mono-tech flex items-center justify-between rounded border border-[#00E5FF]/20 bg-[#04070D]/80 px-2 py-1 text-[10px]"
              >
                <span className="text-[#9AC5DA]">{n.code}</span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    n.ok ? "bg-[#00FFA3] shadow-[0_0_6px_#00FFA3]" : "bg-[#FF5500]/60"
                  }`}
                />
              </div>
            ))}
          </div>

          {/* Lower-Left Concentric AETHER Core Dial */}
          <div className="mt-3 flex items-center justify-between rounded border border-[#00E5FF]/20 bg-[#04070D]/85 p-2.5">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[#00E5FF]/60">
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#00E5FF] bg-[#081524]">
                <span className="font-hud text-[8px] font-bold tracking-widest text-[#00E5FF]">AETHER</span>
              </div>
            </div>
            <div className="font-mono-tech text-right text-[10px] text-[#9CC7DB]">
              <div className="text-[#00E5FF]">POWER NOMINAL · 100%</div>
              <div>{deviceCount} DEVICES · {connectedServices} LINKS</div>
              <div>{telemetry?.cpu.core_count ?? "-"} CORES READY</div>
            </div>
          </div>
        </SpatialPanel>
      </aside>

      {/* CENTER COMMAND STAGE (Refs 01–07 + Attached Dense HUD Layout) */}
      <section className="flex flex-col items-center justify-between gap-3 xl:col-span-6">
        {/* Narrow Top Status Strip with Centered Ring Clock */}
        <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded border border-[#00E5FF]/20 bg-[#08101C]/75 px-3 py-1.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]" />
            <span className="font-hud text-[11px] tracking-[0.2em] text-[#00E5FF]">AETHER // CORE</span>
          </div>
          <div className="flex items-center gap-2 rounded border border-[#00E5FF]/25 bg-[#04070D]/80 px-2.5 py-0.5">
            <span className="h-3 w-3 rounded-full border-2 border-t-[#00E5FF] border-r-[#00E5FF]/30 border-b-[#00E5FF]/30 border-l-[#00E5FF]/30" />
            <span className="font-hud text-xs font-bold tracking-widest text-[#EAF7FF]">{timeStr}</span>
            <span className="font-mono-tech text-[9px] text-[#7DA7BE]">{monthStr} {dayNum}</span>
          </div>
          <div className="font-mono-tech flex flex-wrap items-center gap-2 text-[11px] text-[#8BB6CA]">
            <DataFreshnessBadge
              source="TELEMETRY"
              lastUpdatedAt={wsLastUpdatedAt}
              connectionStatus={wsStatus}
              error={wsError}
            />
            <span>UPTIME {Math.floor((telemetry?.uptime_seconds ?? 0) / 3600)}H</span>
            <button
              type="button"
              onClick={onLockNow}
              className="flex items-center gap-1 rounded border border-[#FF2A2A]/50 bg-[#FF2A2A]/15 px-2 py-0.5 text-[10px] text-[#FF8A8A] hover:bg-[#FF2A2A]/25"
            >
              <Lock className="h-3 w-3" /> LOCK
            </button>
          </div>
        </div>

        {/* Central Animated / 3D Core */}
        <AetherCore
          coreState={coreState}
          activeModel={activeModel}
          taskTitle={lastReply}
          deviceCount={deviceCount}
          cpuPercent={cpuPct}
          audioLevel={audioPulse}
          sentinelState={sentinel?.state || "SECURE"}
          reducedMotion={reducedMotion}
          performanceMode={performanceMode}
          qualityOverride={qualityOverride}
          onNavigate={onNavigate}
          onToggleListening={toggleCoreVoicePulse}
        />

        {/* Quick Natural Language & Voice Command Bar + Action Lifecycle Tracker */}
        <HudFrame title="COMMAND INPUT" badge="NLU + AGENT ROUTER" className="w-full">
          <form onSubmit={handleQuickCommand} className="flex gap-2">
            <button
              type="button"
              onClick={() => onNavigate("voice")}
              title="Open Voice Intelligence"
              className="flex items-center justify-center rounded border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3 text-[#00E5FF] hover:bg-[#00E5FF]/20"
            >
              <Mic className="h-4 w-4" />
            </button>
            <input
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder='Try: "Turn off the living room lights" or "Summarize today&#39;s activities"'
              className="font-mono-tech min-w-0 flex-1 rounded border border-[#00E5FF]/30 bg-[#04070D]/90 px-3 py-2 text-xs text-white placeholder-[#5B7D92] focus:border-[#00E5FF] focus:outline-none"
            />
            <button
              type="submit"
              className="font-hud flex items-center gap-1.5 rounded border border-[#00E5FF]/70 bg-[#00E5FF]/20 px-4 py-2 text-xs font-semibold tracking-wider text-[#00E5FF] hover:bg-[#00E5FF]/30"
            >
              <Send className="h-3.5 w-3.5" /> EXEC
            </button>
          </form>
          <div className="mt-2">
            <ActionLifecycleBar phase={actionPhase} detail={actionDetail} />
          </div>
          <p className="font-mono-tech mt-2 max-h-20 overflow-y-auto text-[11px] leading-relaxed text-[#B6E0F2]">
            {lastReply}
          </p>
        </HudFrame>
      </section>

      {/* RIGHT PERSPECTIVE WING (Attached Dense HUD Right Column: Prominent Day Block + Large Upper-Right Radar + Lower Diagnostic Wheel) */}
      <aside className="space-y-3 xl:col-span-3">
        <SpatialPanel
          title="SENTINEL // TACTICAL RADAR"
          badge={sentinel?.state || "SECURE"}
          accent={sentinel?.state === "GRACE_PERIOD" || sentinel?.state === "LOCKED" ? "crimson" : "cyan"}
          perspective3D={perspective3D && !reducedMotion}
          side="right"
          headerRight={
            <div className="flex items-center gap-1.5 rounded border border-[#FFB020]/50 bg-[#FF5500]/15 px-2 py-0.5">
              <span className="font-hud text-lg leading-none font-bold text-[#FFB020]">{dayNum}</span>
              <span className="font-mono-tech text-[9px] text-[#FFE0A3]">{monthStr}</span>
            </div>
          }
        >
          <div className="flex items-center gap-3">
            <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-full border-2 border-[#00E5FF]/60 bg-[#020810] shadow-[0_0_24px_rgba(0,229,255,0.2)]">
              <div className="absolute inset-3 rounded-full border border-[#00E5FF]/30" />
              <div className="absolute inset-7 rounded-full border border-[#00E5FF]/25" />
              <div className="absolute inset-x-0 top-1/2 h-px bg-[#00E5FF]/25" />
              <div className="absolute inset-y-0 left-1/2 w-px bg-[#00E5FF]/25" />
              <div
                className={`absolute inset-0 origin-center ${reducedMotion ? "" : "spin-slow"}`}
                style={{
                  background: "conic-gradient(from 0deg, rgba(0,229,255,0.48), transparent 65deg)",
                }}
              />
              <span
                className={`absolute top-6 right-7 h-2 w-2 rounded-full ${
                  sentinel?.monitoring_enabled ? "bg-[#00FFA3]" : "bg-[#FFB020]"
                }`}
              />
            </div>
            <div className="font-mono-tech space-y-1 text-[10px] text-[#9CC7DB]">
              <div>CAMERA: {sentinel?.monitoring_enabled ? "MONITORING" : "PAUSED"}</div>
              <div>
                GRACE:{" "}
                {sentinel?.remaining_grace_seconds
                  ? `${sentinel.remaining_grace_seconds.toFixed(1)}s REMAINING`
                  : `${sentinel?.grace_seconds ?? 8}s POLICY`}
              </div>
              <div>HOSTS: {connectedServices} LINKS</div>
              <button
                type="button"
                onClick={() => onNavigate("security")}
                className="mt-1 inline-flex items-center gap-1 rounded border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-2 py-1 text-[10px] text-[#00E5FF] hover:bg-[#00E5FF]/20"
              >
                <ShieldAlert className="h-3 w-3" /> OPEN SENTINEL
              </button>
            </div>
          </div>
        </SpatialPanel>

        {/* Lower-Right Segmented Amber/Cyan Diagnostic & Ecosystem Wheel */}
        <SpatialPanel
          title="NETWORK & DEVICE WHEEL"
          badge={`${deviceCount} ONLINE`}
          accent="amber"
          perspective3D={perspective3D && !reducedMotion}
          side="right"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4 border-t-[#FFB020] border-r-[#00E5FF]/50 border-b-[#1E3647] border-l-[#FF5500]">
              <div className="flex h-12 w-12 flex-col items-center justify-center rounded-full border border-[#00E5FF]/40 bg-[#04070D]">
                <span className="font-hud text-xs font-bold text-white">{Math.round(ramPct)}%</span>
                <span className="font-mono-tech text-[8px] text-[#00E5FF]">RAM</span>
              </div>
            </div>
            <div className="font-mono-tech flex-1 space-y-1 text-[10px] text-[#B7DCEB]">
              <div className="flex justify-between"><span>DOWNLINK</span><span className="text-[#00FFA3]">{dlKbps.toFixed(1)} KB/s</span></div>
              <div className="flex justify-between"><span>UPLINK</span><span className="text-[#FFB020]">{ulKbps.toFixed(1)} KB/s</span></div>
              <div className="flex justify-between"><span>SERVICES</span><span className="text-[#00E5FF]"><Globe className="mr-1 inline h-3 w-3" />{connectedServices} ACTIVE</span></div>
              <div className="flex gap-1 pt-1">
                <button type="button" onClick={() => onNavigate("devices")} className="flex-1 rounded border border-[#00E5FF]/30 bg-[#08101C] py-0.5 text-[9px] text-[#00E5FF]">DEVICES</button>
                <button type="button" onClick={() => onNavigate("integrations")} className="flex-1 rounded border border-[#FFB020]/30 bg-[#08101C] py-0.5 text-[9px] text-[#FFB020]">INTEGRATIONS</button>
              </div>
            </div>
          </div>
        </SpatialPanel>

        <SpatialPanel
          title="DISK & STORAGE INFO"
          badge={`${telemetry?.disks.length ?? 0} VOLS`}
          perspective3D={perspective3D && !reducedMotion}
          side="right"
        >
          <div className="space-y-2">
            {(telemetry?.disks || []).slice(0, 3).map((d) => (
              <div key={d.mountpoint} className="font-mono-tech text-[10px]">
                <div className="flex justify-between text-[#B7DCEB]">
                  <span>{d.mountpoint} ({d.fstype})</span>
                  <span>{d.percent}% ({d.free_gb}GB free)</span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded bg-[#02050A]">
                  <div className="h-full bg-[#00E5FF]" style={{ width: `${Math.min(100, d.percent)}%` }} />
                </div>
              </div>
            ))}
            {telemetry?.removable_drives && telemetry.removable_drives.length > 0 ? (
              telemetry.removable_drives.map((r) => (
                <div key={r.mountpoint} className="font-mono-tech flex justify-between text-[10px] text-[#FFB020]">
                  <span>USB {r.mountpoint}</span>
                  <span>{r.status}</span>
                </div>
              ))
            ) : (
              <div className="font-mono-tech text-[10px] text-[#6D93A8]">USB STORAGE: No removable drives mounted</div>
            )}
          </div>
        </SpatialPanel>

        <SpatialPanel
          title="HUD NOTES // SCRATCHPAD"
          badge={`${notes.length}`}
          perspective3D={perspective3D && !reducedMotion}
          side="right"
        >
          <form onSubmit={addNote} className="mb-2 flex gap-1.5">
            <input
              value={newNoteText}
              onChange={(e) => setNewNoteText(e.target.value)}
              placeholder="Add tactical note..."
              className="font-mono-tech min-w-0 flex-1 rounded border border-[#00E5FF]/25 bg-[#04070D]/90 px-2 py-1 text-[11px] text-white"
            />
            <button
              type="submit"
              aria-label="Add note"
              className="rounded border border-[#00E5FF]/50 bg-[#00E5FF]/15 px-2 text-[#00E5FF] hover:bg-[#00E5FF]/25"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
          <div className="max-h-28 space-y-1.5 overflow-y-auto">
            {notes.length === 0 ? (
              <p className="font-mono-tech text-[10px] text-[#6D93A8]">No pinned notes yet.</p>
            ) : (
              notes.map((n) => (
                <div
                  key={n.id}
                  className="font-mono-tech flex items-start justify-between gap-2 rounded border border-[#00E5FF]/15 bg-[#04070D]/75 px-2 py-1 text-[10px] text-[#BDE5F7]"
                >
                  <span>• {n.content}</span>
                  <button
                    type="button"
                    aria-label="Delete note"
                    onClick={() => removeNote(n.id)}
                    className="text-[#FF6B6B] hover:text-[#FF2A2A]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        </SpatialPanel>
      </aside>
    </div>
  );
}
