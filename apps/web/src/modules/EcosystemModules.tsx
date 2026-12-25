import React, { Suspense, useCallback, useEffect, useState } from "react";
import {
  Calendar,
  Lightbulb,
  Mail,
  Plug,
  Send,
  Thermometer,
  Wifi,
} from "lucide-react";
import { HUDFrame as HudFrame } from "../components/hud/HUDFrame";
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

export function DeviceEcosystemView({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const { actionPhase, actionDetail, setActionLifecycle, qualityTierOverride } =
    useHudStore();
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [commands, setCommands] = useState<
    Array<{
      id: string;
      command: string;
      status: string;
      acknowledged: boolean;
      result_message: string;
    }>
  >([]);
  const [haUrl, setHaUrl] = useState("");
  const [haToken, setHaToken] = useState("");
  const [newExtId, setNewExtId] = useState("");
  const [newName, setNewName] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiRequest<{
      devices: DeviceItem[];
      recent_commands: typeof commands;
    }>("/api/v1/devices", {}, onLockedError);
    setDevices(res.devices);
    setCommands(res.recent_commands);
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
  }, [load]);

  const sendCmd = async (
    dev: DeviceItem,
    command: string,
    params: Record<string, unknown> = {},
  ) => {
    setActionLifecycle(
      "REQUESTED",
      `Command '${command}' queued for ${dev.name}`,
    );
    let confirmed = !dev.requires_confirmation;
    if (dev.requires_confirmation) {
      setActionLifecycle(
        "PERMISSION_REQUIRED",
        `Awaiting approval for '${command}' on ${dev.name}`,
      );
      confirmed = window.confirm(
        `Confirm sensitive command '${command}' on ${dev.name}?`,
      );
      if (!confirmed) {
        setActionLifecycle("CANCELLED", "Device command cancelled by operator");
        return;
      }
    }
    setActionLifecycle(
      "AUTHORIZED",
      `Dispatching '${command}' via ${dev.adapter_type}`,
    );
    setActionLifecycle(
      "EXECUTING",
      `Awaiting device acknowledgement from ${dev.name}`,
    );
    try {
      const res = await apiRequest<{
        status: string;
        acknowledged: boolean;
        result_message: string;
      }>(
        `/api/v1/devices/${dev.id}/command`,
        {
          method: "POST",
          body: JSON.stringify({ command, params, confirmed }),
        },
        onLockedError,
      );
      setActionLifecycle(
        res.acknowledged ? "VERIFIED" : "ACKNOWLEDGED",
        res.result_message,
      );
      setStatusMsg(
        `${dev.name}: ${res.status.toUpperCase()} — ${res.result_message}`,
      );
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
      const res = await apiRequest<{ imported: number }>(
        "/api/v1/devices/home-assistant/sync",
        {
          method: "POST",
          body: JSON.stringify({ url: haUrl || null, token: haToken || null }),
        },
        onLockedError,
      );
      setStatusMsg(`Synchronized ${res.imported} Home Assistant entities.`);
      await load();
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : "Home Assistant sync failed",
      );
    }
  };

  const addMqttDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExtId.trim() || !newName.trim()) return;
    await apiRequest(
      "/api/v1/devices",
      {
        method: "POST",
        body: JSON.stringify({
          external_id: newExtId.trim(),
          name: newName.trim(),
          category: "switch",
          adapter_type: "mqtt",
          is_simulated: false,
        }),
      },
      onLockedError,
    );
    setNewExtId("");
    setNewName("");
    await load();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame
        title="SPATIAL DEVICE MATRIX // 3D"
        badge={`${devices.filter((d) => d.is_online).length}/${devices.length} ONLINE`}
      >
        <Suspense fallback={<div className="h-[190px]" />}>
          <LazyDeviceVisualization
            devices={devices}
            qualityOverride={qualityTierOverride}
          />
        </Suspense>
        <div className="mt-2">
          <ActionLifecycleBar phase={actionPhase} detail={actionDetail} />
        </div>
      </HudFrame>

      {statusMsg && (
        <div className="aether-mono aether-os-alert-info px-4 py-2 text-xs">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <HudFrame
          title="HOME ASSISTANT BRIDGE"
          subtitle="Connect live Home Assistant REST API"
        >
          <form onSubmit={syncHA} className="flex flex-wrap gap-2">
            <input
              value={haUrl}
              onChange={(e) => setHaUrl(e.target.value)}
              placeholder="http://homeassistant.local:8123"
              className="aether-mono aether-os-input flex-1 px-2.5 py-1.5 text-xs"
            />
            <input
              type="password"
              value={haToken}
              onChange={(e) => setHaToken(e.target.value)}
              placeholder="Long-lived token"
              className="aether-mono aether-os-input flex-1 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="aether-mono aether-os-btn-primary px-3 py-1.5 text-xs"
            >
              SYNC HA
            </button>
          </form>
        </HudFrame>

        <HudFrame
          title="REGISTER MQTT / MATTER DEVICE"
          subtitle="Requires MQTT_BROKER_HOST in .env for live dispatch"
        >
          <form onSubmit={addMqttDevice} className="flex flex-wrap gap-2">
            <input
              value={newExtId}
              onChange={(e) => setNewExtId(e.target.value)}
              placeholder="mqtt/desk-relay"
              className="aether-mono aether-os-input flex-1 px-2.5 py-1.5 text-xs"
            />
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Lab Desk Relay"
              className="aether-mono aether-os-input flex-1 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="aether-mono aether-os-btn-warn px-3 py-1.5 text-xs"
            >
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
            badge={
              d.is_simulated ? "SIMULATED" : d.is_online ? "ONLINE" : "OFFLINE"
            }
            accent={d.is_simulated ? "amber" : "cyan"}
          >
            <div
              className="aether-mono space-y-1 text-[11px]"
              style={{ color: "var(--os-text-secondary)" }}
            >
              <div>STATE: {JSON.stringify(d.state_json)}</div>
              <div>POWER DRAW: {d.energy_watts} W</div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {d.capabilities.includes("toggle") && (
                <button
                  type="button"
                  onClick={() => sendCmd(d, "toggle")}
                  className="aether-mono aether-os-btn-primary px-2.5 py-1 text-[10px]"
                >
                  TOGGLE
                </button>
              )}
              {d.capabilities.includes("set_temperature") && (
                <button
                  type="button"
                  onClick={() =>
                    sendCmd(d, "set_temperature", { target_c: 23 })
                  }
                  className="aether-mono aether-os-btn-warn px-2.5 py-1 text-[10px]"
                >
                  SET 23°C
                </button>
              )}
              {d.capabilities.includes("activate_night_mode") && (
                <button
                  type="button"
                  onClick={() =>
                    sendCmd(d, "activate_night_mode", { enabled: true })
                  }
                  className="aether-mono aether-os-btn-ok px-2.5 py-1 text-[10px]"
                >
                  NIGHT MODE
                </button>
              )}
            </div>
          </HudFrame>
        ))}
      </div>

      <HudFrame
        title="COMMAND ACKNOWLEDGEMENT AUDIT"
        badge={`${commands.length}`}
      >
        <div className="max-h-52 space-y-1.5 overflow-y-auto">
          {commands.map((c) => (
            <div
              key={c.id}
              className="aether-mono aether-os-inset flex justify-between px-3 py-1.5 text-[11px]"
            >
              <span>
                {c.command} — {c.result_message}
              </span>
              <span
                style={{
                  color: c.acknowledged
                    ? "rgb(var(--os-ok-rgb))"
                    : "rgb(var(--os-warn-rgb))",
                }}
              >
                {c.status.toUpperCase()}
              </span>
            </div>
          ))}
        </div>
      </HudFrame>
    </div>
  );
}

export function SmartHomeView({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const [devices, setDevices] = useState<DeviceItem[]>([]);

  const load = useCallback(async () => {
    const res = await apiRequest<{ devices: DeviceItem[] }>(
      "/api/v1/devices",
      {},
      onLockedError,
    );
    setDevices(res.devices);
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
  }, [load]);

  const totalWatts = devices.reduce((acc, d) => acc + (d.energy_watts || 0), 0);

  const cmd = async (
    d: DeviceItem,
    command: string,
    params: Record<string, unknown> = {},
  ) => {
    const confirmed = d.requires_confirmation
      ? window.confirm(`Confirm ${command} on ${d.name}?`)
      : true;
    if (!confirmed) return;
    await apiRequest(
      `/api/v1/devices/${d.id}/command`,
      {
        method: "POST",
        body: JSON.stringify({ command, params, confirmed: true }),
      },
      onLockedError,
    );
    await load();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame
        title="SMART HOME ENVIRONMENT"
        subtitle="Simulated sandbox devices clearly badged until Home Assistant / MQTT connected"
        badge={`${totalWatts.toFixed(1)} W LOAD`}
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {devices.map((d) => (
            <div key={d.id} className="aether-os-inset p-3">
              <div className="flex items-center justify-between">
                <div
                  className="flex items-center gap-2 text-xs font-semibold"
                  style={{ color: "var(--os-text-primary)" }}
                >
                  {d.category === "light" ? (
                    <Lightbulb
                      className="h-4 w-4"
                      style={{ color: "rgb(var(--os-warn-rgb))" }}
                    />
                  ) : d.category === "thermostat" ? (
                    <Thermometer
                      className="h-4 w-4"
                      style={{ color: "rgb(var(--os-accent-rgb))" }}
                    />
                  ) : d.category === "plug" ? (
                    <Plug
                      className="h-4 w-4"
                      style={{ color: "rgb(var(--os-ok-rgb))" }}
                    />
                  ) : (
                    <Wifi
                      className="h-4 w-4"
                      style={{ color: "rgb(var(--os-accent-rgb))" }}
                    />
                  )}
                  {d.name}
                </div>
                <span className="aether-mono aether-os-alert-warn px-1.5 py-0.5 text-[9px]">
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
                    onChange={(e) =>
                      cmd(d, "set_brightness", {
                        brightness: Number(e.target.value),
                      })
                    }
                    className="w-full"
                    style={{ accentColor: "rgb(var(--os-warn-rgb))" }}
                  />
                  <button
                    type="button"
                    onClick={() => cmd(d, "toggle")}
                    className="aether-mono aether-os-btn-primary w-full py-1 text-[11px]"
                  >
                    POWER: {String(d.state_json.power || "off").toUpperCase()}
                  </button>
                </div>
              )}
              {d.category === "thermostat" && (
                <div className="mt-3 flex items-center justify-between">
                  <span
                    className="aether-mono text-xl font-bold"
                    style={{ color: "rgb(var(--os-accent-rgb))" }}
                  >
                    {String(d.state_json.target_c ?? 23)}°C
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        cmd(d, "set_temperature", {
                          target_c: Number(d.state_json.target_c ?? 23) - 1,
                        })
                      }
                      className="aether-os-btn-ghost px-2.5 py-1 text-xs"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        cmd(d, "set_temperature", {
                          target_c: Number(d.state_json.target_c ?? 23) + 1,
                        })
                      }
                      className="aether-os-btn-ghost px-2.5 py-1 text-xs"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
              {d.category !== "light" && d.category !== "thermostat" && (
                <div className="mt-3">
                  <div
                    className="aether-mono text-[10px]"
                    style={{ color: "var(--os-text-secondary)" }}
                  >
                    {JSON.stringify(d.state_json)}
                  </div>
                  {d.capabilities.includes("toggle") && (
                    <button
                      type="button"
                      onClick={() => cmd(d, "toggle")}
                      className="aether-mono aether-os-btn-primary mt-2 w-full py-1 text-[11px]"
                    >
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

export function GmailCommandView({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const [data, setData] = useState<{
    connected: boolean;
    configured: boolean;
    status_message?: string;
    messages: Array<{
      id: string;
      from: string;
      subject: string;
      snippet: string;
      date: string;
      unread: boolean;
    }>;
  } | null>(null);
  const [query, setQuery] = useState("in:inbox");
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [wizard, setWizard] = useState<{
    auth_url?: string;
    instructions?: string[];
    redirect_uri?: string;
  } | null>(null);
  const [msgStatus, setMsgStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiRequest<typeof data>(
      `/api/v1/integrations/gmail/messages?query=${encodeURIComponent(query)}`,
      {},
      onLockedError,
    );
    setData(res);
  }, [onLockedError, query]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
  }, [load]);

  const startOAuth = async () => {
    const res = await apiRequest<typeof wizard>(
      "/api/v1/integrations/google/oauth/start",
      { method: "POST" },
      onLockedError,
    );
    if (res?.auth_url) {
      window.open(res.auth_url, "_blank", "noopener,noreferrer");
    } else {
      setWizard(res);
    }
  };

  const sendOrDraft = async (sendNow: boolean) => {
    if (sendNow && !window.confirm(`Authorize sending real email to ${to}?`))
      return;
    try {
      const res = await apiRequest<{ mode: string; id: string }>(
        "/api/v1/integrations/gmail/compose",
        {
          method: "POST",
          body: JSON.stringify({
            to,
            subject,
            body,
            send_immediately: sendNow,
            confirmed: sendNow,
          }),
        },
        onLockedError,
      );
      setMsgStatus(`Gmail ${res.mode} succeeded (ID: ${res.id})`);
      setTo("");
      setSubject("");
      setBody("");
    } catch (err) {
      setMsgStatus(
        err instanceof Error ? err.message : "Gmail operation failed",
      );
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame
        title="GMAIL COMMAND"
        badge={data?.connected ? "OAUTH VERIFIED" : "OAUTH REQUIRED"}
        accent={data?.connected ? "cyan" : "amber"}
      >
        {!data?.connected ? (
          <div className="space-y-3 text-xs">
            <p style={{ color: "rgb(var(--os-warn-rgb))" }}>
              {data?.status_message || "Gmail OAuth is not connected yet."}
            </p>
            <button
              type="button"
              onClick={startOAuth}
              className="aether-mono aether-os-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs"
            >
              <Mail className="h-4 w-4" /> AUTHORIZE GOOGLE GMAIL OAUTH
            </button>
            {wizard?.instructions && (
              <div className="aether-os-alert-warn p-3">
                <p className="aether-mono text-[11px] font-semibold">
                  GOOGLE OAUTH SETUP CHECKLIST
                </p>
                <ul
                  className="mt-1.5 list-disc space-y-1 pl-4"
                  style={{ color: "var(--os-text-primary)" }}
                >
                  {wizard.instructions.map((ins, i) => (
                    <li key={i}>{ins}</li>
                  ))}
                </ul>
                <p
                  className="aether-mono mt-2 text-[10px]"
                  style={{ color: "rgb(var(--os-accent-rgb))" }}
                >
                  Redirect URI: {wizard.redirect_uri}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-7">
              <div className="flex gap-2">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="aether-mono aether-os-input flex-1 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={load}
                  className="aether-mono aether-os-btn-primary px-3 text-xs"
                >
                  SEARCH
                </button>
              </div>
              {data.messages.map((m) => (
                <div key={m.id} className="aether-os-inset p-2.5 text-xs">
                  <div
                    className="flex justify-between font-semibold"
                    style={{ color: "var(--os-text-primary)" }}
                  >
                    <span>{m.subject}</span>
                    {m.unread && (
                      <span
                        className="aether-mono text-[10px]"
                        style={{ color: "rgb(var(--os-ok-rgb))" }}
                      >
                        UNREAD
                      </span>
                    )}
                  </div>
                  <div
                    className="aether-mono text-[10px]"
                    style={{ color: "var(--os-text-muted)" }}
                  >
                    {m.from} · {m.date}
                  </div>
                  <p
                    className="mt-1"
                    style={{ color: "var(--os-text-secondary)" }}
                  >
                    {m.snippet}
                  </p>
                </div>
              ))}
            </div>
            <div className="space-y-2 lg:col-span-5">
              <h4
                className="aether-mono text-xs font-semibold"
                style={{ color: "rgb(var(--os-accent-rgb))" }}
              >
                DRAFT / AUTHORIZED SEND
              </h4>
              <input
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="Recipient email"
                className="aether-mono aether-os-input w-full px-2.5 py-1.5 text-xs"
              />
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject"
                className="aether-mono aether-os-input w-full px-2.5 py-1.5 text-xs"
              />
              <textarea
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Message body..."
                className="aether-mono aether-os-input w-full px-2.5 py-1.5 text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => sendOrDraft(false)}
                  className="aether-mono aether-os-btn-primary flex-1 py-1.5 text-xs"
                >
                  SAVE DRAFT
                </button>
                <button
                  type="button"
                  onClick={() => sendOrDraft(true)}
                  className="aether-mono aether-os-btn-warn flex-1 py-1.5 text-xs"
                >
                  <Send className="mr-1 inline h-3 w-3" />
                  SEND
                </button>
              </div>
              {msgStatus && (
                <p
                  className="text-xs"
                  style={{ color: "rgb(var(--os-ok-rgb))" }}
                >
                  {msgStatus}
                </p>
              )}
            </div>
          </div>
        )}
      </HudFrame>
    </div>
  );
}

export function CalendarCommandView({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const [data, setData] = useState<{
    connected: boolean;
    status_message?: string;
    events: Array<{
      id: string;
      summary: string;
      start: string;
      end: string;
      location: string;
    }>;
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
    const res = await apiRequest<typeof data>(
      "/api/v1/integrations/calendar/events",
      {},
      onLockedError,
    );
    setData(res);
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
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
          body: JSON.stringify({
            summary,
            start_iso: startIso,
            end_iso: endIso,
          }),
        },
        onLockedError,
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
  const monthDaysCount = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    0,
  ).getDate();

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame
        title="GOOGLE CALENDAR COMMAND"
        badge={data?.connected ? "CONNECTED" : "OAUTH REQUIRED"}
        accent={data?.connected ? "cyan" : "amber"}
      >
        {!data?.connected ? (
          <p className="text-xs" style={{ color: "rgb(var(--os-warn-rgb))" }}>
            {data?.status_message ||
              "Authorize Google OAuth in Gmail Command or Digital Integrations to manage live Calendar events."}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="aether-mono text-[10px]"
                  style={{ color: "var(--os-text-muted)" }}
                >
                  {data.events.length} UPCOMING EVENTS
                </span>
                <div className="flex gap-1">
                  {(["agenda", "week", "month"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCalView(mode)}
                      className={`aether-mono px-2 py-0.5 text-[10px] uppercase ${
                        calView === mode
                          ? "aether-os-btn-primary"
                          : "aether-os-btn-ghost"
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
                    <p
                      className="aether-mono text-xs"
                      style={{ color: "var(--os-text-muted)" }}
                    >
                      No upcoming calendar events found.
                    </p>
                  ) : (
                    data.events.map((ev) => (
                      <div key={ev.id} className="aether-os-inset p-3 text-xs">
                        <div
                          className="font-semibold"
                          style={{ color: "var(--os-text-primary)" }}
                        >
                          <Calendar
                            className="mr-1.5 inline h-3.5 w-3.5"
                            style={{ color: "rgb(var(--os-accent-rgb))" }}
                          />
                          {ev.summary}
                        </div>
                        <div
                          className="aether-mono mt-1 text-[10px]"
                          style={{ color: "var(--os-text-secondary)" }}
                        >
                          {new Date(ev.start).toLocaleString()} →{" "}
                          {new Date(ev.end).toLocaleTimeString()}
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
                    const dayEvs = data.events.filter((ev) =>
                      ev.start.startsWith(key),
                    );
                    return (
                      <div key={key} className="aether-os-inset min-h-24 p-2">
                        <div
                          className="aether-mono text-[10px]"
                          style={{ color: "rgb(var(--os-accent-rgb))" }}
                        >
                          {d.toLocaleDateString([], {
                            weekday: "short",
                            day: "numeric",
                          })}
                        </div>
                        <div className="mt-1 space-y-1">
                          {dayEvs.map((ev) => (
                            <div
                              key={ev.id}
                              className="truncate px-1 py-0.5 text-[9px]"
                              style={{
                                backgroundColor:
                                  "rgb(var(--os-accent-rgb) / 0.14)",
                                color: "var(--os-text-primary)",
                              }}
                            >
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
                    const count = data.events.filter((ev) =>
                      ev.start.startsWith(isoPrefix),
                    ).length;
                    return (
                      <div
                        key={day}
                        className="flex h-12 flex-col justify-between border p-1"
                        style={
                          day === today.getDate()
                            ? {
                                borderColor: "rgb(var(--os-accent-rgb))",
                                backgroundColor:
                                  "rgb(var(--os-accent-rgb) / 0.14)",
                              }
                            : {
                                borderColor: "rgb(var(--os-border-rgb) / 0.18)",
                                backgroundColor: "var(--os-bg-canvas)",
                              }
                        }
                      >
                        <span
                          className="aether-mono text-[9px]"
                          style={{ color: "var(--os-text-secondary)" }}
                        >
                          {day}
                        </span>
                        {count > 0 && (
                          <span
                            className="aether-mono self-end px-1 text-[8px]"
                            style={{
                              backgroundColor: "rgb(var(--os-warn-rgb) / 0.2)",
                              color: "rgb(var(--os-warn-rgb))",
                            }}
                          >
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
              <h4
                className="aether-mono text-xs font-semibold"
                style={{ color: "rgb(var(--os-accent-rgb))" }}
              >
                SCHEDULE EVENT
              </h4>
              <div>
                <label
                  className="aether-mono mb-1 block text-[10px]"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  TITLE
                </label>
                <input
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Architecture Review"
                  className="aether-mono aether-os-input w-full px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label
                  className="aether-mono mb-1 block text-[10px]"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  START DATE & TIME
                </label>
                <input
                  type="datetime-local"
                  required
                  value={startLocal}
                  onChange={(e) => setStartLocal(e.target.value)}
                  className="aether-mono aether-os-input w-full px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label
                  className="aether-mono mb-1 block text-[10px]"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  END DATE & TIME
                </label>
                <input
                  type="datetime-local"
                  required
                  value={endLocal}
                  onChange={(e) => setEndLocal(e.target.value)}
                  className="aether-mono aether-os-input w-full px-2.5 py-1.5 text-xs"
                />
              </div>
              <button
                type="submit"
                className="aether-mono aether-os-btn-solid w-full py-2 text-xs font-bold"
              >
                CREATE EVENT
              </button>
              {status && (
                <p
                  className="text-xs"
                  style={{ color: "rgb(var(--os-ok-rgb))" }}
                >
                  {status}
                </p>
              )}
            </form>
          </div>
        )}
      </HudFrame>
    </div>
  );
}

export function DigitalIntegrationsView({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const [integrations, setIntegrations] = useState<
    Array<{
      id: string;
      slug: string;
      name: string;
      category: string;
      status: string;
      required_scopes: string[];
      available_actions: string[];
      health_message: string;
    }>
  >([]);
  const [tokenInputs, setTokenInputs] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiRequest<{ integrations: typeof integrations }>(
      "/api/v1/integrations",
      {},
      onLockedError,
    );
    setIntegrations(res.integrations);
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
  }, [load]);

  const verifyConnect = async (slug: string) => {
    setNote(null);
    try {
      const res = await apiRequest<{ account: string }>(
        `/api/v1/integrations/${slug}/connect-token`,
        {
          method: "POST",
          body: JSON.stringify({ token: tokenInputs[slug] || "" }),
        },
        onLockedError,
      );
      setNote(`Verified ${slug} connection (${res.account}).`);
      setTokenInputs((p) => ({ ...p, [slug]: "" }));
      await load();
    } catch (err) {
      setNote(
        err instanceof Error ? err.message : "Connector verification failed",
      );
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame
        title="AETHER CONNECT // INTEGRATION MARKETPLACE"
        subtitle="Connectors never report connected until real OAuth or API verification succeeds"
        badge={`${integrations.length} CONNECTORS`}
      >
        {note && (
          <p
            className="aether-mono mb-3 text-xs"
            style={{ color: "rgb(var(--os-accent-rgb))" }}
          >
            {note}
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {integrations.map((i) => (
            <div key={i.id} className="aether-os-inset p-3 text-xs">
              <div className="flex items-center justify-between">
                <span
                  className="aether-mono text-xs font-semibold"
                  style={{ color: "var(--os-text-primary)" }}
                >
                  {i.name}
                </span>
                <span
                  className="aether-mono border px-1.5 py-0.5 text-[9px] uppercase"
                  style={
                    i.status === "connected" || i.status === "ready"
                      ? {
                          borderColor: "rgb(var(--os-ok-rgb) / 0.45)",
                          backgroundColor: "rgb(var(--os-ok-rgb) / 0.12)",
                          color: "rgb(var(--os-ok-rgb))",
                        }
                      : {
                          borderColor: "rgb(var(--os-warn-rgb) / 0.45)",
                          backgroundColor: "rgb(var(--os-warn-rgb) / 0.12)",
                          color: "rgb(var(--os-warn-rgb))",
                        }
                  }
                >
                  {i.status}
                </span>
              </div>
              <p
                className="aether-mono mt-1 text-[10px]"
                style={{ color: "var(--os-text-secondary)" }}
              >
                {i.health_message}
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {i.available_actions.slice(0, 4).map((a) => (
                  <span
                    key={a}
                    className="aether-mono border px-1.5 py-0.5 text-[9px]"
                    style={{
                      borderColor: "rgb(var(--os-border-rgb) / 0.25)",
                      color: "var(--os-text-muted)",
                    }}
                  >
                    {a}
                  </span>
                ))}
              </div>
              {["github", "gitlab", "notion", "slack"].includes(i.slug) && (
                <div className="mt-2.5 flex gap-1.5">
                  <input
                    type="password"
                    value={tokenInputs[i.slug] || ""}
                    onChange={(e) =>
                      setTokenInputs((p) => ({
                        ...p,
                        [i.slug]: e.target.value,
                      }))
                    }
                    placeholder="Personal / Bot Token"
                    className="aether-mono aether-os-input flex-1 px-2 py-1 text-[10px]"
                  />
                  <button
                    type="button"
                    onClick={() => verifyConnect(i.slug)}
                    className="aether-mono aether-os-btn-primary px-2 py-1 text-[10px]"
                  >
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
