import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Pause, Play, Search, Trash2 } from "lucide-react";
import { useHudStore } from "../../stores/hudStore";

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
            <Search
              className="pointer-events-none absolute top-2 left-2 h-3 w-3"
              style={{ color: "var(--os-text-muted)" }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter console events..."
              className="aether-mono aether-os-input w-full py-1 pr-2 pl-6 text-[10.5px]"
            />
          </div>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as typeof severityFilter)}
            aria-label="Filter console severity"
            className="aether-mono aether-os-input px-2 py-1 text-[10px]"
          >
            <option value="all">ALL LEVELS</option>
            <option value="info">INFO</option>
            <option value="warn">WARN</option>
            <option value="error">ERROR</option>
          </select>
        </div>

        <div className="aether-mono flex flex-wrap items-center gap-1 text-[10px]">
          <button
            type="button"
            onClick={() => setConsolePaused(!consolePaused)}
            className={`inline-flex items-center gap-1 px-2 py-1 ${
              consolePaused ? "aether-os-btn-warn" : "aether-os-btn-ghost"
            }`}
          >
            {consolePaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {consolePaused ? "RESUME" : "PAUSE"}
          </button>
          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            className={`px-2 py-1 ${autoScroll ? "aether-os-btn-primary" : "aether-os-btn-ghost"}`}
          >
            AUTO-SCROLL: {autoScroll ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            onClick={clearConsoleEntries}
            className="aether-os-btn-crit inline-flex items-center gap-1 px-2 py-1"
          >
            <Trash2 className="h-3 w-3" /> CLEAR
          </button>
          <button
            type="button"
            onClick={exportLogs}
            className="aether-os-btn-primary inline-flex items-center gap-1 px-2 py-1"
          >
            <Download className="h-3 w-3" /> EXPORT
          </button>
        </div>
      </div>

      <div className={`${maxHeightClass} aether-os-inset space-y-1 overflow-y-auto p-2`}>
        {filtered.length === 0 ? (
          <p className="aether-mono p-2 text-[10.5px]" style={{ color: "var(--os-text-muted)" }}>
            No sanitized event logs match your filter.
          </p>
        ) : (
          filtered.map((entry) => {
            const sevColor =
              entry.severity === "error"
                ? "rgb(var(--os-crit-rgb))"
                : entry.severity === "warn"
                  ? "rgb(var(--os-warn-rgb))"
                  : "rgb(var(--os-accent-rgb))";
            return (
              <div
                key={entry.id}
                className="aether-mono flex flex-wrap items-baseline gap-2 border-b pb-1 text-[10px]"
                style={{ borderColor: "rgb(var(--os-border-rgb) / 0.14)" }}
              >
                <span className="shrink-0" style={{ color: "var(--os-text-muted)" }}>
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </span>
                <span className="shrink-0 uppercase" style={{ color: sevColor }}>
                  [{entry.severity}]
                </span>
                <span className="shrink-0" style={{ color: "rgb(var(--os-accent-sec-rgb))" }}>
                  {entry.source}
                </span>
                <span className="font-semibold" style={{ color: "var(--os-text-primary)" }}>
                  {entry.event}
                </span>
                <span className="min-w-0 truncate" style={{ color: "var(--os-text-secondary)" }}>
                  {entry.message}
                </span>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
}
