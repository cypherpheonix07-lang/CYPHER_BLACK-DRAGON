import { useCallback, useEffect, useState } from "react";
import { Send } from "lucide-react";
import { CognitivePlanTraceCard } from "../../components/os/AffectAgentCards";
import { OsPanel, StatusPill } from "../../components/os/OsPrimitives";
import {
  cognitiveOsApi,
  type AgentListResponse,
} from "../../services/cognitiveOsApi";

export function TasksHub({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const [data, setData] = useState<AgentListResponse | null>(null);
  const [command, setCommand] = useState("");
  const [replyEcho, setReplyEcho] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedTask, setSelectedTask] = useState<
    AgentListResponse["tasks"][number] | null
  >(null);

  const load = useCallback(async () => {
    const res = await cognitiveOsApi.getAgentsAndTasks(onLockedError);
    setData(res);
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
  }, [load]);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim() || busy) return;
    setBusy(true);
    try {
      const res = await cognitiveOsApi.dispatchTask(
        { prompt: command.trim(), model_identifier: "auto" },
        onLockedError,
      );
      setReplyEcho(
        `Routed via ${res.agent_slug} (${res.provider}/${res.model})`,
      );
      setCommand("");
      await load();
    } catch (err) {
      setReplyEcho(err instanceof Error ? err.message : "Dispatch failed");
    } finally {
      setBusy(false);
    }
  };

  const tasks = data?.tasks ?? [];
  const queued = tasks.filter((t) => t.status === "queued");
  const running = tasks.filter(
    (t) => t.status === "running" || t.status === "in_progress",
  );
  const review = tasks.filter((t) => t.status === "awaiting_approval");
  const done = tasks.filter(
    (t) => t.status === "completed" || t.status === "rejected",
  );

  const columns = [
    { key: "QUEUED", items: queued, tone: "muted" as const },
    { key: "RUNNING", items: running, tone: "accent" as const },
    { key: "REVIEW", items: review, tone: "warn" as const },
    { key: "DONE", items: done, tone: "ok" as const },
  ];

  return (
    <div className="space-y-4">
      <OsPanel title="COMMAND" badge={busy ? "EXECUTING" : "LISTENING"}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex-1 space-y-1.5">
            <form
              onSubmit={handleDispatch}
              className="flex items-center gap-2 border px-3 py-2"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.25)",
                backgroundColor: "var(--os-bg-canvas)",
              }}
            >
              <span
                className="aether-mono text-[10px] font-bold"
                style={{ color: "rgb(var(--os-accent-rgb))" }}
              >
                ASK AETHER
              </span>
              <input
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="Tell AETHER what you need researched, coded, checked, or scheduled..."
                className="min-w-0 flex-1 bg-transparent text-xs outline-none"
                style={{ color: "var(--os-text-primary)" }}
              />
              <button
                type="submit"
                disabled={busy}
                className="aether-mono inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold"
                style={{
                  backgroundColor: "rgb(var(--os-accent-rgb))",
                  color: "var(--os-on-accent, #02060b)",
                }}
              >
                <Send className="h-3 w-3" /> {busy ? "ROUTING" : "RUN"}
              </button>
            </form>
            {replyEcho && (
              <div
                className="aether-mono text-[11px]"
                style={{ color: "rgb(var(--os-accent-rgb))" }}
              >
                {replyEcho}
              </div>
            )}
          </div>

          <div className="aether-mono flex shrink-0 gap-5 text-xs">
            <div>
              <div
                className="text-[9.5px]"
                style={{ color: "var(--os-text-muted)" }}
              >
                DONE
              </div>
              <div className="text-xl font-bold">{done.length}</div>
            </div>
            <div>
              <div
                className="text-[9.5px]"
                style={{ color: "var(--os-text-muted)" }}
              >
                RUNNING
              </div>
              <div
                className="text-xl font-bold"
                style={{ color: "rgb(var(--os-accent-rgb))" }}
              >
                {running.length}
              </div>
            </div>
            <div>
              <div
                className="text-[9.5px]"
                style={{ color: "var(--os-text-muted)" }}
              >
                IN REVIEW
              </div>
              <div
                className="text-xl font-bold"
                style={{ color: "rgb(var(--os-warn-rgb))" }}
              >
                {review.length}
              </div>
            </div>
            <div>
              <div
                className="text-[9.5px]"
                style={{ color: "var(--os-text-muted)" }}
              >
                QUEUED
              </div>
              <div className="text-xl font-bold">{queued.length}</div>
            </div>
          </div>
        </div>
      </OsPanel>

      <OsPanel title="TASK BOARD" badge={`${tasks.length} TASKS`}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {columns.map((col) => (
            <div key={col.key} className="space-y-2">
              <div
                className="aether-mono flex items-center justify-between border-b pb-1.5 text-[10.5px]"
                style={{
                  borderColor: "rgb(var(--os-border-rgb) / 0.2)",
                  color: "var(--os-text-secondary)",
                }}
              >
                <span>{col.key}</span>
                <span>{col.items.length}</span>
              </div>
              {col.items.length === 0 ? (
                <div
                  className="aether-mono py-4 text-[10.5px]"
                  style={{ color: "var(--os-text-muted)" }}
                >
                  Empty
                </div>
              ) : (
                col.items.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTask(t)}
                    className="aether-os-focus block w-full border p-3 text-left transition"
                    style={{
                      borderColor:
                        selectedTask?.id === t.id
                          ? "rgb(var(--os-accent-rgb))"
                          : "rgb(var(--os-border-rgb) / 0.2)",
                      backgroundColor: "var(--os-bg-canvas)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-medium">{t.title}</div>
                      <StatusPill label={t.status} tone={col.tone} />
                    </div>
                    <div
                      className="aether-mono mt-1.5 flex items-center justify-between text-[10px]"
                      style={{ color: "rgb(var(--os-accent-rgb))" }}
                    >
                      <span>
                        {t.agent_slug.replace("_agent", "").toUpperCase()}
                      </span>
                      <span style={{ color: "var(--os-text-muted)" }}>
                        {new Date(t.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          ))}
        </div>

        {selectedTask && (
          <div
            className="mt-4 border p-3.5"
            style={{
              borderColor: "rgb(var(--os-accent-rgb) / 0.35)",
              backgroundColor: "var(--os-bg-canvas)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold">{selectedTask.title}</div>
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                className="aether-mono text-[10px] underline"
                style={{ color: "var(--os-text-muted)" }}
              >
                CLOSE
              </button>
            </div>
            {selectedTask.result_summary && (
              <p
                className="mt-1 text-xs"
                style={{ color: "var(--os-text-secondary)" }}
              >
                {selectedTask.result_summary}
              </p>
            )}
            <CognitivePlanTraceCard steps={selectedTask.plan_steps} />
          </div>
        )}
      </OsPanel>
    </div>
  );
}
