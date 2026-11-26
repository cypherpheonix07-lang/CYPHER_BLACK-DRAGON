import React, { Suspense, useCallback, useEffect, useState } from "react";
import { Calendar, CheckCircle2, Cpu, ExternalLink, Lightbulb, Mail, Plug, RefreshCw, Send, Thermometer, Wifi } from "lucide-react";
import { HudFrame } from "../components/HudFrame";
import { ActionLifecycleBar } from "../components/status/ActionLifecycleBar";
import { apiRequest } from "../services/api";
import { useHudStore } from "../stores/hudStore";
import { LazyDeviceVisualization } from "../three";

interface DeviceItem {
  id: string;
  external_id: string;
  name: string;
  category: string;
  room: string;
  adapter_type: string;
  is_simulated: boolean;
  is_online: boolean;
  state_json: Record<string, unknown>;
  capabilities: string[];
  requires_confirmation: boolean;
  energy_watts: number;
}

export function DeviceEcosystemView({ onLockedError }: { onLockedError: (r: string) => void }) {
  const { actionPhase, actionDetail, setActionLifecycle, qualityTierOverride } = useHudStore();
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [commands, setCommands] = useState<Array<{ id: string; command: string; status: string; acknowledged: boolean; result_message: string }>>([]);
  const [haUrl, setHaUrl] = useState("");
  const [haToken, setHaToken] = useState("");
  const [newExtId, setNewExtId] = useState("");
  const [newName, setNewName] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiRequest<{ devices: DeviceItem[]; recent_commands: typeof commands }>("/api/v1/devices", {}, onLockedError);
    setDevices(res.devices);
    setCommands(res.recent_commands);
  }, [onLockedError]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  const sendCmd = async (dev: DeviceItem, command: string, params: Record<string, unknown> = {}) => {
    setActionLifecycle("REQUESTED", `Command '${command}' queued for ${dev.name}`);
    let confirmed = !dev.requires_confirmation;
    if (dev.requires_confirmation) {
      setActionLifecycle("PERMISSION_REQUIRED", `Awaiting approval for '${command}' on ${dev.name}`);
      confirmed = window.confirm(`Confirm sensitive command '${command}' on ${dev.name}?`);
      if (!confirmed) {
        setActionLifecycle("CANCELLED", "Device command cancelled by operator");
        return;
      }
    }
    setActionLifecycle("AUTHORIZED", `Dispatching '${command}' via ${dev.adapter_type}`);
    setActionLifecycle("EXECUTING", `Awaiting device acknowledgement from ${dev.name}`);
    try {
      const res = await apiRequest<{ status: string; acknowledged: boolean; result_message: string }>(
        `/api/v1/devices/${dev.id}/command`,
        { method: "POST", body: JSON.stringify({ command, params, confirmed }) },
        onLockedError
      );
      setActionLifecycle(res.acknowledged ? "VERIFIED" : "ACKNOWLEDGED", res.result_message);
      setStatusMsg(`${dev.name}: ${res.status.toUpperCase()} — ${res.result_message}`);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Device command failed";
      setActionLifecycle("FAILED", msg);
      setStatusMsg(msg);
    }
  };

  const syncHA = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ imported: number }>("/api/v1/devices/home-assistant/sync", {
        method: "POST",
        body: JSON.stringify({ url: haUrl || null, token: haToken || null }),
      }, onLockedError);
      setStatusMsg(`Synchronized ${res.imported} Home Assistant entities.`);
      await load();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Home Assistant sync failed");
    }
  };

  const addMqttDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExtId.trim() || !newName.trim()) return;
    await apiRequest("/api/v1/devices", {
      method: "POST",
      body: JSON.stringify({ external_id: newExtId.trim(), name: newName.trim(), category: "switch", adapter_type: "mqtt", is_simulated: false }),
    }, onLockedError);
    setNewExtId("");
    setNewName("");
    await load();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame title="SPATIAL DEVICE MATRIX // 3D" badge={`${devices.filter((d) => d.is_online).length}/${devices.length} ONLINE`}>
        <Suspense fallback={<div className="h-[190px]" />}>
          <LazyDeviceVisualization devices={devices} qualityOverride={qualityTierOverride} />
        </Suspense>
        <div className="mt-2">
          <ActionLifecycleBar phase={actionPhase} detail={actionDetail} />
        </div>
      </HudFrame>

      {statusMsg && (
        <div className="font-mono-tech rounded border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-2 text-xs text-[#9EEFFF]">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <HudFrame title="HOME ASSISTANT BRIDGE" subtitle="Connect live Home Assistant REST API">
          <form onSubmit={syncHA} className="flex flex-wrap gap-2">
            <input value={haUrl} onChange={(e) => setHaUrl(e.target.value)} placeholder="http://homeassistant.local:8123" className="font-mono-tech flex-1 rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white" />
            <input type="password" value={haToken} onChange={(e) => setHaToken(e.target.value)} placeholder="Long-lived token" className="font-mono-tech flex-1 rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white" />
            <button type="submit" className="font-mono-tech rounded border border-[#00E5FF]/60 bg-[#00E5FF]/15 px-3 py-1.5 text-xs text-[#00E5FF]">
              SYNC HA
            </button>
          </form>
        </HudFrame>

        <HudFrame title="REGISTER MQTT / MATTER DEVICE" subtitle="Requires MQTT_BROKER_HOST in .env for live dispatch">
          <form onSubmit={addMqttDevice} className="flex flex-wrap gap-2">
            <input value={newExtId} onChange={(e) => setNewExtId(e.target.value)} placeholder="mqtt/desk-relay" className="font-mono-tech flex-1 rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white" />
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Lab Desk Relay" className="font-mono-tech flex-1 rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white" />
            <button type="submit" className="font-mono-tech rounded border border-[#FFB020]/60 bg-[#FF5500]/15 px-3 py-1.5 text-xs text-[#FFB020]">
              REGISTER
            </button>
          </form>
        </HudFrame>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {devices.map((d) => (
          <HudFrame
            key={d.id}
            title={d.name}
            subtitle={`${d.room} · ${d.adapter_type.toUpperCase()}`}
            badge={d.is_simulated ? "SIMULATED" : d.is_online ? "ONLINE" : "OFFLINE"}
            accent={d.is_simulated ? "amber" : "cyan"}
          >
            <div className="font-mono-tech space-y-1 text-[11px] text-[#9CC7DB]">
              <div>STATE: {JSON.stringify(d.state_json)}</div>
              <div>POWER DRAW: {d.energy_watts} W</div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {d.capabilities.includes("toggle") && (
                <button type="button" onClick={() => sendCmd(d, "toggle")} className="font-mono-tech rounded border border-[#00E5FF]/50 bg-[#00E5FF]/15 px-2.5 py-1 text-[10px] text-[#00E5FF]">
                  TOGGLE
                </button>
              )}
              {d.capabilities.includes("set_temperature") && (
                <button type="button" onClick={() => sendCmd(d, "set_temperature", { target_c: 23 })} className="font-mono-tech rounded border border-[#FFB020]/50 bg-[#FF5500]/15 px-2.5 py-1 text-[10px] text-[#FFB020]">
                  SET 23°C
                </button>
              )}
              {d.capabilities.includes("activate_night_mode") && (
                <button type="button" onClick={() => sendCmd(d, "activate_night_mode", { enabled: true })} className="font-mono-tech rounded border border-[#00FFA3]/50 bg-[#00FFA3]/15 px-2.5 py-1 text-[10px] text-[#00FFA3]">
                  NIGHT MODE
                </button>
              )}
            </div>
          </HudFrame>
        ))}
      </div>

      <HudFrame title="COMMAND ACKNOWLEDGEMENT AUDIT" badge={`${commands.length}`}>
        <div className="max-h-52 space-y-1.5 overflow-y-auto">
          {commands.map((c) => (
            <div key={c.id} className="font-mono-tech flex justify-between rounded border border-[#00E5FF]/15 bg-[#04070D]/80 px-3 py-1.5 text-[11px]">
              <span className="text-white">{c.command} — {c.result_message}</span>
              <span className={c.acknowledged ? "text-[#00FFA3]" : "text-[#FFB020]"}>{c.status.toUpperCase()}</span>
            </div>
          ))}
        </div>
      </HudFrame>
    </div>
  );
}

export function SmartHomeView({ onLockedError }: { onLockedError: (r: string) => void }) {
  const [devices, setDevices] = useState<DeviceItem[]>([]);

  const load = useCallback(async () => {
    const res = await apiRequest<{ devices: DeviceItem[] }>("/api/v1/devices", {}, onLockedError);
    setDevices(res.devices);
  }, [onLockedError]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  const totalWatts = devices.reduce((acc, d) => acc + (d.energy_watts || 0), 0);

  const cmd = async (d: DeviceItem, command: string, params: Record<string, unknown> = {}) => {
    const confirmed = d.requires_confirmation ? window.confirm(`Confirm ${command} on ${d.name}?`) : true;
    if (!confirmed) return;
    await apiRequest(`/api/v1/devices/${d.id}/command`, { method: "POST", body: JSON.stringify({ command, params, confirmed: true }) }, onLockedError);
    await load();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame title="SMART HOME ENVIRONMENT" subtitle="Simulated sandbox devices clearly badged until Home Assistant / MQTT connected" badge={`${totalWatts.toFixed(1)} W LOAD`}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {devices.map((d) => (
            <div key={d.id} className="rounded border border-[#00E5FF]/25 bg-[#04070D]/85 p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  {d.category === "light" ? <Lightbulb className="h-4 w-4 text-[#FFB020]" /> : d.category === "thermostat" ? <Thermometer className="h-4 w-4 text-[#00E5FF]" /> : d.category === "plug" ? <Plug className="h-4 w-4 text-[#00FFA3]" /> : <Wifi className="h-4 w-4 text-[#00E5FF]" />}
                  {d.name}
                </div>
                <span className="font-mono-tech rounded bg-[#FF5500]/15 px-1.5 py-0.5 text-[9px] text-[#FFB020]">
                  {d.is_simulated ? "SIMULATED" : "REAL"}
                </span>
              </div>
              {d.category === "light" && (
                <div className="mt-3 space-y-2">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Number(d.state_json.brightness ?? 50)}
                    onChange={(e) => cmd(d, "set_brightness", { brightness: Number(e.target.value) })}
                    className="w-full accent-[#FFB020]"
                  />
                  <button type="button" onClick={() => cmd(d, "toggle")} className="font-mono-tech w-full rounded border border-[#00E5FF]/40 bg-[#00E5FF]/10 py-1 text-[11px] text-[#00E5FF]">
                    POWER: {String(d.state_json.power || "off").toUpperCase()}
                  </button>
                </div>
              )}
              {d.category === "thermostat" && (
                <div className="mt-3 flex items-center justify-between">
                  <span className="font-hud text-xl text-[#00E5FF]">{String(d.state_json.target_c ?? 23)}°C</span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => cmd(d, "set_temperature", { target_c: Number(d.state_json.target_c ?? 23) - 1 })} className="rounded border border-[#00E5FF]/40 px-2.5 py-1 text-xs text-white">-</button>
                    <button type="button" onClick={() => cmd(d, "set_temperature", { target_c: Number(d.state_json.target_c ?? 23) + 1 })} className="rounded border border-[#00E5FF]/40 px-2.5 py-1 text-xs text-white">+</button>
                  </div>
                </div>
              )}
              {d.category !== "light" && d.category !== "thermostat" && (
                <div className="mt-3">
                  <div className="font-mono-tech text-[10px] text-[#8BB6CA]">{JSON.stringify(d.state_json)}</div>
                  {d.capabilities.includes("toggle") && (
                    <button type="button" onClick={() => cmd(d, "toggle")} className="font-mono-tech mt-2 w-full rounded border border-[#00E5FF]/40 bg-[#00E5FF]/10 py-1 text-[11px] text-[#00E5FF]">
                      TOGGLE SWITCH
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </HudFrame>
    </div>
  );
}

export function GmailCommandView({ onLockedError }: { onLockedError: (r: string) => void }) {
  const [data, setData] = useState<{ connected: boolean; configured: boolean; status_message?: string; messages: Array<{ id: string; from: string; subject: string; snippet: string; date: string; unread: boolean }> } | null>(null);
  const [query, setQuery] = useState("in:inbox");
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [wizard, setWizard] = useState<{ auth_url?: string; instructions?: string[]; redirect_uri?: string } | null>(null);
  const [msgStatus, setMsgStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiRequest<typeof data>(`/api/v1/integrations/gmail/messages?query=${encodeURIComponent(query)}`, {}, onLockedError);
    setData(res);
  }, [onLockedError, query]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  const startOAuth = async () => {
    const res = await apiRequest<typeof wizard>("/api/v1/integrations/google/oauth/start", { method: "POST" }, onLockedError);
    if (res?.auth_url) {
      window.open(res.auth_url, "_blank", "noopener,noreferrer");
    } else {
      setWizard(res);
    }
  };

  const sendOrDraft = async (sendNow: boolean) => {
    if (sendNow && !window.confirm(`Authorize sending real email to ${to}?`)) return;
    try {
      const res = await apiRequest<{ mode: string; id: string }>("/api/v1/integrations/gmail/compose", {
        method: "POST",
        body: JSON.stringify({ to, subject, body, send_immediately: sendNow, confirmed: sendNow }),
      }, onLockedError);
      setMsgStatus(`Gmail ${res.mode} succeeded (ID: ${res.id})`);
      setTo(""); setSubject(""); setBody("");
    } catch (err) {
      setMsgStatus(err instanceof Error ? err.message : "Gmail operation failed");
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame title="GMAIL COMMAND" badge={data?.connected ? "OAUTH VERIFIED" : "OAUTH REQUIRED"} accent={data?.connected ? "cyan" : "amber"}>
        {!data?.connected ? (
          <div className="space-y-3 text-xs">
            <p className="text-[#FFE0A3]">{data?.status_message || "Gmail OAuth is not connected yet."}</p>
            <button type="button" onClick={startOAuth} className="font-hud inline-flex items-center gap-2 rounded border border-[#00E5FF]/60 bg-[#00E5FF]/20 px-4 py-2 text-xs text-[#00E5FF]">
              <Mail className="h-4 w-4" /> AUTHORIZE GOOGLE GMAIL OAUTH
            </button>
            {wizard?.instructions && (
              <div className="rounded border border-[#FFB020]/40 bg-[#04070D]/90 p-3 text-[#BEE5F6]">
                <p className="font-hud text-[11px] text-[#FFB020]">GOOGLE OAUTH SETUP CHECKLIST</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  {wizard.instructions.map((ins, i) => <li key={i}>{ins}</li>)}
                </ul>
                <p className="font-mono-tech mt-2 text-[10px] text-[#00E5FF]">Redirect URI: {wizard.redirect_uri}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-7">
              <div className="flex gap-2">
                <input value={query} onChange={(e) => setQuery(e.target.value)} className="font-mono-tech flex-1 rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white" />
                <button type="button" onClick={load} className="font-mono-tech rounded border border-[#00E5FF]/50 bg-[#00E5FF]/15 px-3 text-xs text-[#00E5FF]">SEARCH</button>
              </div>
              {data.messages.map((m) => (
                <div key={m.id} className="rounded border border-[#00E5FF]/20 bg-[#04070D]/85 p-2.5 text-xs">
                  <div className="flex justify-between font-semibold text-white">
                    <span>{m.subject}</span>
                    {m.unread && <span className="font-mono-tech text-[10px] text-[#00FFA3]">UNREAD</span>}
                  </div>
                  <div className="font-mono-tech text-[10px] text-[#7DA7BE]">{m.from} · {m.date}</div>
                  <p className="mt-1 text-[#BEE5F6]">{m.snippet}</p>
                </div>
              ))}
            </div>
            <div className="space-y-2 lg:col-span-5">
              <h4 className="font-hud text-xs text-[#00E5FF]">DRAFT / AUTHORIZED SEND</h4>
              <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="Recipient email" className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white" />
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white" />
              <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Message body..." className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white" />
              <div className="flex gap-2">
                <button type="button" onClick={() => sendOrDraft(false)} className="font-mono-tech flex-1 rounded border border-[#00E5FF]/50 bg-[#00E5FF]/15 py-1.5 text-xs text-[#00E5FF]">SAVE DRAFT</button>
                <button type="button" onClick={() => sendOrDraft(true)} className="font-mono-tech flex-1 rounded border border-[#FFB020]/50 bg-[#FF5500]/15 py-1.5 text-xs text-[#FFB020]"><Send className="mr-1 inline h-3 w-3" />SEND</button>
              </div>
              {msgStatus && <p className="text-xs text-[#00FFA3]">{msgStatus}</p>}
            </div>
          </div>
        )}
      </HudFrame>
    </div>
  );
}

export function CalendarCommandView({ onLockedError }: { onLockedError: (r: string) => void }) {
  const [data, setData] = useState<{
    connected: boolean;
    status_message?: string;
    events: Array<{ id: string; summary: string; start: string; end: string; location: string }>;
  } | null>(null);
  const [calView, setCalView] = useState<"agenda" | "week" | "month">("agenda");
  const [summary, setSummary] = useState("");
  const [startLocal, setStartLocal] = useState(() => {
    const d = new Date(Date.now() + 3600_000);
    return d.toISOString().slice(0, 16);
  });
  const [endLocal, setEndLocal] = useState(() => {
    const d = new Date(Date.now() + 5400_000);
    return d.toISOString().slice(0, 16);
  });
  const [status, setStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiRequest<typeof data>("/api/v1/integrations/calendar/events", {}, onLockedError);
    setData(res);
  }, [onLockedError]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const createEv = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const startIso = new Date(startLocal).toISOString();
      const endIso = new Date(endLocal).toISOString();
      const res = await apiRequest<{ id: string }>(
        "/api/v1/integrations/calendar/events",
        {
          method: "POST",
          body: JSON.stringify({ summary, start_iso: startIso, end_iso: endIso }),
        },
        onLockedError
      );
      setStatus(`Created Google Calendar event ${res.id}`);
      setSummary("");
      await load();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed creating event");
    }
  };

  const today = new Date();
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return d;
  });
  const monthDaysCount = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame
        title="GOOGLE CALENDAR COMMAND"
        badge={data?.connected ? "CONNECTED" : "OAUTH REQUIRED"}
        accent={data?.connected ? "cyan" : "amber"}
      >
        {!data?.connected ? (
          <p className="text-xs text-[#FFE0A3]">
            {data?.status_message ||
              "Authorize Google OAuth in Gmail Command or Digital Integrations to manage live Calendar events."}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-tech text-[10px] text-[#7DA7BE]">
                  {data.events.length} UPCOMING EVENTS
                </span>
                <div className="flex gap-1">
                  {(["agenda", "week", "month"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCalView(mode)}
                      className={`font-mono-tech rounded border px-2 py-0.5 text-[10px] uppercase ${
                        calView === mode
                          ? "border-[#00E5FF] bg-[#00E5FF]/20 text-[#00E5FF]"
                          : "border-[#00E5FF]/25 text-[#8DA6B8]"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {calView === "agenda" && (
                <div className="space-y-2">
                  {data.events.length === 0 ? (
                    <p className="font-mono-tech text-xs text-[#6E92A6]">No upcoming calendar events found.</p>
                  ) : (
                    data.events.map((ev) => (
                      <div key={ev.id} className="rounded border border-[#00E5FF]/20 bg-[#04070D]/85 p-3 text-xs">
                        <div className="font-semibold text-white">
                          <Calendar className="mr-1.5 inline h-3.5 w-3.5 text-[#00E5FF]" />
                          {ev.summary}
                        </div>
                        <div className="font-mono-tech mt-1 text-[10px] text-[#8AB6CB]">
                          {new Date(ev.start).toLocaleString()} → {new Date(ev.end).toLocaleTimeString()}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {calView === "week" && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
                  {weekDays.map((d) => {
                    const key = d.toISOString().slice(0, 10);
                    const dayEvs = data.events.filter((ev) => ev.start.startsWith(key));
                    return (
                      <div key={key} className="min-h-24 rounded border border-[#00E5FF]/20 bg-[#04070D]/85 p-2">
                        <div className="font-mono-tech text-[10px] text-[#00E5FF]">
                          {d.toLocaleDateString([], { weekday: "short", day: "numeric" })}
                        </div>
                        <div className="mt-1 space-y-1">
                          {dayEvs.map((ev) => (
                            <div key={ev.id} className="truncate rounded bg-[#00E5FF]/15 px-1 py-0.5 text-[9px] text-white">
                              {ev.summary}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {calView === "month" && (
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: monthDaysCount }, (_, idx) => {
                    const day = idx + 1;
                    const isoPrefix = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                    const count = data.events.filter((ev) => ev.start.startsWith(isoPrefix)).length;
                    return (
                      <div
                        key={day}
                        className={`flex h-12 flex-col justify-between rounded border p-1 ${
                          day === today.getDate()
                            ? "border-[#00E5FF] bg-[#00E5FF]/15"
                            : "border-[#00E5FF]/15 bg-[#04070D]/80"
                        }`}
                      >
                        <span className="font-mono-tech text-[9px] text-[#9CC7DB]">{day}</span>
                        {count > 0 && (
                          <span className="font-mono-tech self-end rounded bg-[#FFB020]/25 px-1 text-[8px] text-[#FFB020]">
                            {count}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <form onSubmit={createEv} className="space-y-2.5 lg:col-span-5">
              <h4 className="font-hud text-xs text-[#00E5FF]">SCHEDULE EVENT</h4>
              <div>
                <label className="font-mono-tech mb-1 block text-[10px] text-[#7DA7BE]">TITLE</label>
                <input
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Architecture Review"
                  className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="font-mono-tech mb-1 block text-[10px] text-[#7DA7BE]">START DATE & TIME</label>
                <input
                  type="datetime-local"
                  required
                  value={startLocal}
                  onChange={(e) => setStartLocal(e.target.value)}
                  className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="font-mono-tech mb-1 block text-[10px] text-[#7DA7BE]">END DATE & TIME</label>
                <input
                  type="datetime-local"
                  required
                  value={endLocal}
                  onChange={(e) => setEndLocal(e.target.value)}
                  className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <button type="submit" className="font-hud w-full rounded border border-[#00E5FF]/60 bg-[#00E5FF]/20 py-2 text-xs text-[#00E5FF]">
                CREATE EVENT
              </button>
              {status && <p className="text-xs text-[#00FFA3]">{status}</p>}
            </form>
          </div>
        )}
      </HudFrame>
    </div>
  );
}

export function DigitalIntegrationsView({ onLockedError }: { onLockedError: (r: string) => void }) {
  const [integrations, setIntegrations] = useState<Array<{
    id: string; slug: string; name: string; category: string; status: string;
    required_scopes: string[]; available_actions: string[]; health_message: string;
  }>>([]);
  const [tokenInputs, setTokenInputs] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiRequest<{ integrations: typeof integrations }>("/api/v1/integrations", {}, onLockedError);
    setIntegrations(res.integrations);
  }, [onLockedError]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  const verifyConnect = async (slug: string) => {
    setNote(null);
    try {
      const res = await apiRequest<{ account: string }>(`/api/v1/integrations/${slug}/connect-token`, {
        method: "POST",
        body: JSON.stringify({ token: tokenInputs[slug] || "" }),
      }, onLockedError);
      setNote(`Verified ${slug} connection (${res.account}).`);
      setTokenInputs((p) => ({ ...p, [slug]: "" }));
      await load();
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Connector verification failed");
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame title="AETHER CONNECT // INTEGRATION MARKETPLACE" subtitle="Connectors never report connected until real OAuth or API verification succeeds" badge={`${integrations.length} CONNECTORS`}>
        {note && <p className="font-mono-tech mb-3 text-xs text-[#00E5FF]">{note}</p>}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {integrations.map((i) => (
            <div key={i.id} className="rounded border border-[#00E5FF]/25 bg-[#04070D]/85 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-hud text-xs font-semibold text-white">{i.name}</span>
                <span className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] uppercase ${
                  i.status === "connected" || i.status === "ready" ? "bg-[#00FFA3]/15 text-[#00FFA3]" : "bg-[#FF5500]/15 text-[#FFB020]"
                }`}>
                  {i.status}
                </span>
              </div>
              <p className="font-mono-tech mt-1 text-[10px] text-[#8AB6CB]">{i.health_message}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {i.available_actions.slice(0, 4).map((a) => (
                  <span key={a} className="font-mono-tech rounded border border-[#00E5FF]/20 px-1.5 py-0.5 text-[9px] text-[#7DA7BE]">{a}</span>
                ))}
              </div>
              {["github", "gitlab", "notion", "slack"].includes(i.slug) && (
                <div className="mt-2.5 flex gap-1.5">
                  <input
                    type="password"
                    value={tokenInputs[i.slug] || ""}
                    onChange={(e) => setTokenInputs((p) => ({ ...p, [i.slug]: e.target.value }))}
                    placeholder="Personal / Bot Token"
                    className="font-mono-tech flex-1 rounded border border-[#00E5FF]/25 bg-[#08101C] px-2 py-1 text-[10px] text-white"
                  />
                  <button type="button" onClick={() => verifyConnect(i.slug)} className="font-mono-tech rounded border border-[#00E5FF]/50 bg-[#00E5FF]/15 px-2 py-1 text-[10px] text-[#00E5FF]">
                    VERIFY
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </HudFrame>
    </div>
  );
}
