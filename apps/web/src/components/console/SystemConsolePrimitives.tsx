import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Bell,
  ChevronDown,
  ChevronUp,
  Download,
  Pause,
  Play,
  RefreshCw,
  Search,
  Send,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { useHudStore } from "../../stores/hudStore";
import type { ModuleId } from "../../types/aether";
import { ActionLifecycleBar } from "../status/ActionLifecycleBar";
import { ALL_MODULES } from "../TacticalDock";

export function LiveConsole({ maxHeightClass = "max-h-60" }: { maxHeightClass?: string }) {
  const { consoleEntries, consolePaused, setConsolePaused, clearConsoleEntries } = useHudStore();
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState<"all" | "info" | "warn" | "error">("all");
  const [autoScroll, setAutoScroll] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return consoleEntries.filter((e) => {
      if (severityFilter !== "all" && e.severity !== severityFilter) return false;
      if (q && !`${e.event} ${e.source} ${e.message}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [consoleEntries, search, severityFilter]);

  useEffect(() => {
    if (autoScroll && endRef.current) {
      endRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [filtered.length, autoScroll]);

  const exportLogs = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aether-console-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          <div className="relative min-w-[160px] flex-1">
            <Search className="pointer-events-none absolute top-2 left-2 h-3 w-3 text-[#506471]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter console events..."
              className="font-mono-tech w-full rounded-[2px] border border-[#263944] bg-[#05080D] py-1 pr-2 pl-6 text-[10.5px] text-[#EAF7FC] focus:border-[#00D9F5] focus:outline-none"
            />
          </div>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as typeof severityFilter)}
            aria-label="Filter console severity"
            className="font-mono-tech rounded-[2px] border border-[#263944] bg-[#05080D] px-2 py-1 text-[10px] text-[#EAF7FC]"
          >
            <option value="all">ALL LEVELS</option>
            <option value="info">INFO</option>
            <option value="warn">WARN</option>
            <option value="error">ERROR</option>
          </select>
        </div>

        <div className="font-mono-tech flex flex-wrap items-center gap-1 text-[10px]">
          <button
            type="button"
            onClick={() => setConsolePaused(!consolePaused)}
            className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-1 ${
              consolePaused ? "border-[#F3B34C] text-[#F3B34C]" : "border-[#263944] text-[#8BA4B3] hover:text-white"
            }`}
          >
            {consolePaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {consolePaused ? "RESUME" : "PAUSE"}
          </button>
          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            className={`rounded-[2px] border px-2 py-1 ${
              autoScroll ? "border-[#00D9F5]/60 text-[#00D9F5]" : "border-[#263944] text-[#8BA4B3]"
            }`}
          >
            AUTO-SCROLL: {autoScroll ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            onClick={clearConsoleEntries}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[#263944] px-2 py-1 text-[#8BA4B3] hover:border-[#FF515B] hover:text-[#FF515B]"
          >
            <Trash2 className="h-3 w-3" /> CLEAR
          </button>
          <button
            type="button"
            onClick={exportLogs}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[#263944] px-2 py-1 text-[#00D9F5] hover:border-[#00D9F5]"
          >
            <Download className="h-3 w-3" /> EXPORT
          </button>
        </div>
      </div>

      <div className={`${maxHeightClass} space-y-1 overflow-y-auto rounded-[2px] border border-[#263944] bg-[#05080D] p-2`}>
        {filtered.length === 0 ? (
          <p className="font-mono-tech p-2 text-[10.5px] text-[#506471]">No sanitized event logs match your filter.</p>
        ) : (
          filtered.map((entry) => (
            <div
              key={entry.id}
              className="font-mono-tech flex flex-wrap items-baseline gap-2 border-b border-[#263944]/40 pb-1 text-[10px]"
            >
              <span className="shrink-0 text-[#506471]">{new Date(entry.timestamp).toLocaleTimeString()}</span>
              <span
                className={`shrink-0 uppercase ${
                  entry.severity === "error"
                    ? "text-[#FF515B]"
                    : entry.severity === "warn"
                      ? "text-[#F3B34C]"
                      : "text-[#00D9F5]"
                }`}
              >
                [{entry.severity}]
              </span>
              <span className="shrink-0 text-[#168BFF]">{entry.source}</span>
              <span className="font-semibold text-[#EAF7FC]">{entry.event}</span>
              <span className="min-w-0 truncate text-[#8BA4B3]">{entry.message}</span>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (id: ModuleId) => void;
}) {
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_MODULES.slice(0, 10);
    return ALL_MODULES.filter((m) => `${m.label} ${m.group} ${m.id}`.toLowerCase().includes(q));
  }, [query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AETHER Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-20 backdrop-blur-xs"
    >
      <div className="hud-elevated hud-chamfer w-full max-w-xl p-4">
        <div className="mb-3 flex items-center justify-between border-b border-[#263944] pb-2">
          <span className="font-hud text-xs font-semibold tracking-[0.2em] text-[#00D9F5] uppercase">
            COMMAND PALETTE
          </span>
          <button type="button" onClick={onClose} aria-label="Close command palette" className="text-[#8BA4B3] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search any module (e.g. 'API Testing', 'GitHub', 'Projects')..."
          className="font-mono-tech mb-3 w-full rounded-[2px] border border-[#00D9F5]/50 bg-[#05080D] px-3 py-2 text-xs text-[#EAF7FC] focus:outline-none"
        />

        <div className="max-h-72 space-y-1 overflow-y-auto">
          {matches.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onNavigate(m.id);
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-[2px] border border-[#263944] bg-[#101820] px-3 py-2 text-left text-xs text-[#EAF7FC] hover:border-[#00D9F5] hover:bg-[#151F29]"
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-[#00D9F5]" />
                  <span>{m.label}</span>
                </span>
                <span className="font-mono-tech text-[10px] text-[#8BA4B3]">{m.group}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function NotificationCenter({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { notifications, realtimeEvents, clearNotifications } = useHudStore();
  if (!open) return null;

  return (
    <div className="border-t border-[#263944] bg-[#090F16]/95 p-4 backdrop-blur-xl">
      <div className="mx-auto grid max-w-[1640px] grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="font-hud text-xs text-[#00D9F5]">
              OPERATOR NOTIFICATIONS ({notifications.length})
            </span>
            <button
              type="button"
              onClick={clearNotifications}
              className="font-mono-tech text-[10px] text-[#8BA4B3] hover:text-white"
            >
              CLEAR ALL
            </button>
          </div>
          <div className="max-h-48 space-y-1.5 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="font-mono-tech text-[11px] text-[#506471]">No notifications captured yet.</p>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="rounded-[2px] border border-[#263944] bg-[#101820] p-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#EAF7FC]">{n.title}</span>
                    <span className="font-mono-tech text-[9px] text-[#506471]">
                      {new Date(n.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="font-mono-tech text-[10px] text-[#8BA4B3]">{n.detail}</div>
                </div>
              ))
            )}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="font-hud text-xs text-[#168BFF]">
              REALTIME EVENT FEED ({realtimeEvents.length})
            </span>
            <button type="button" onClick={onClose} aria-label="Close notifications" className="text-[#8BA4B3] hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="max-h-48 space-y-1 overflow-y-auto">
            {realtimeEvents.slice(0, 10).map((ev) => (
              <div
                key={ev.event_id}
                className="font-mono-tech flex justify-between rounded-[2px] border border-[#263944] bg-[#101820]/80 px-2 py-1 text-[10px]"
              >
                <span className="text-[#00D9F5]">{ev.event}</span>
                <span className="text-[#506471]">{new Date(ev.timestamp).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SystemTaskBar({
  commandInput,
  onCommandInputChange,
  onSubmitCommand,
  onRefreshHealth,
  onNavigate,
  onToggleNotifications,
  refreshing = false,
}: {
  commandInput: string;
  onCommandInputChange: (val: string) => void;
  onSubmitCommand: (e: React.FormEvent) => void;
  onRefreshHealth: () => void;
  onNavigate: (id: ModuleId) => void;
  onToggleNotifications?: () => void;
  refreshing?: boolean;
}) {
  const { actionPhase, actionDetail, consoleOpen, setConsoleOpen, notifications, wsStatus, realtimeEvents } = useHudStore();

  return (
    <section
      aria-label="Bottom Command & Activity Control Bar"
      className="hud-elevated hud-chamfer w-full p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-tech inline-flex items-center gap-1 rounded-[2px] border border-[#263944] bg-[#05080D] px-2 py-0.5 text-[10px] text-[#00D9F5]">
            <Activity className="h-3 w-3" /> {wsStatus.toUpperCase()} · {realtimeEvents.length} EVENTS
          </span>
          <ActionLifecycleBar phase={actionPhase} detail={actionDetail} />
        </div>

        <div className="font-mono-tech flex flex-wrap items-center gap-1.5 text-[10px]">
          <button
            type="button"
            disabled={refreshing}
            onClick={onRefreshHealth}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[#263944] bg-[#090F16] px-2 py-1 text-[#8BA4B3] hover:border-[#00D9F5] hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} /> REFRESH
          </button>
          <button
            type="button"
            onClick={() => setConsoleOpen(!consoleOpen)}
            aria-expanded={consoleOpen}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[#00D9F5]/45 bg-[#168BFF]/15 px-2.5 py-1 text-[#00D9F5] hover:bg-[#00D9F5]/20"
          >
            <Terminal className="h-3 w-3" /> CONSOLE
            {consoleOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
          </button>
          {onToggleNotifications && (
            <button
              type="button"
              onClick={onToggleNotifications}
              className="inline-flex items-center gap-1 rounded-[2px] border border-[#263944] bg-[#090F16] px-2 py-1 text-[#8BA4B3] hover:text-[#F3B34C]"
            >
              <Bell className="h-3 w-3" /> {notifications.length}
            </button>
          )}
        </div>
      </div>

      <form onSubmit={onSubmitCommand} className="flex flex-wrap gap-2">
        <input
          value={commandInput}
          onChange={(e) => onCommandInputChange(e.target.value)}
          placeholder="Dispatch natural command (e.g. 'open github explorer', 'turn on desk lamp')..."
          className="font-mono-tech min-w-[220px] flex-1 rounded-[2px] border border-[#263944] bg-[#05080D] px-3 py-2 text-xs text-[#EAF7FC] placeholder-[#506471] focus:border-[#00D9F5] focus:outline-none"
        />
        <button
          type="button"
          onClick={() => onNavigate("api-testing-lab")}
          className="font-mono-tech rounded-[2px] border border-[#263944] bg-[#101820] px-2.5 py-2 text-[10px] text-[#00D9F5] hover:border-[#00D9F5]"
        >
          API LAB
        </button>
        <button
          type="submit"
          className="font-hud flex items-center gap-1.5 rounded-[2px] border border-[#00D9F5]/70 bg-[#168BFF]/25 px-3.5 py-2 text-xs font-semibold text-[#EAF7FC] hover:bg-[#00D9F5]/25"
        >
          <Send className="h-3.5 w-3.5 text-[#00D9F5]" /> DISPATCH
        </button>
      </form>

      {consoleOpen && (
        <div className="mt-3 border-t border-[#263944] pt-3">
          <LiveConsole maxHeightClass="max-h-44" />
        </div>
      )}
    </section>
  );
}
