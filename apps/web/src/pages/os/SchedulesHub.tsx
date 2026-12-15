import { useCallback, useEffect, useState } from "react";
import { Play, Plus, Power, Trash2 } from "lucide-react";
import {
  AgentSwimlaneChart,
  type SwimlaneRun,
} from "../../components/os/OsCharts";
import {
  OsEmptyState,
  OsPanel,
  StatusPill,
} from "../../components/os/OsPrimitives";
import { apiRequest } from "../../services/api";

interface AutomationRow {
  id: string;
  name: string;
  description: string;
  is_enabled?: boolean;
  trigger_type: string;
  actions: unknown[];
  requires_approval: boolean;
  last_run_at?: string | null;
}

interface AutomationExecRow {
  id: string;
  automation_id: string;
  status: string;
  step_logs: Array<Record<string, unknown>>;
  error_message?: string | null;
  started_at: string;
}

export function SchedulesHub({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const [autos, setAutos] = useState<AutomationRow[]>([]);
  const [execs, setExecs] = useState<AutomationExecRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [triggerType, setTriggerType] = useState("schedule");

  const load = useCallback(async () => {
    const res = await apiRequest<{
      automations: AutomationRow[];
      executions: AutomationExecRow[];
    }>("/api/v1/automations", {}, onLockedError);
    setAutos(res.automations);
    setExecs(res.executions);
    setSelectedId((prev) => prev ?? res.automations[0]?.id ?? null);
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
  }, [load]);

  const createJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await apiRequest(
      "/api/v1/automations",
      {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          trigger_type: triggerType,
          conditions: [],
          ai_processing: { enabled: true },
          actions: [
            {
              type: "notify",
              title: name.trim(),
              message: "Scheduled workflow finished.",
            },
          ],
          requires_approval: false,
        }),
      },
      onLockedError,
    );
    setName("");
    setShowCreate(false);
    await load();
  };

  const toggleJob = async (job: AutomationRow) => {
    await apiRequest(
      `/api/v1/automations/${job.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ is_enabled: !(job.is_enabled ?? true) }),
      },
      onLockedError,
    );
    await load();
  };

  const runJob = async (id: string) => {
    await apiRequest(
      `/api/v1/automations/${id}/run`,
      {
        method: "POST",
        body: JSON.stringify({
          trigger_payload: { source: "schedules_hub" },
          approved: true,
        }),
      },
      onLockedError,
    );
    await load();
  };

  const deleteJob = async (job: AutomationRow) => {
    if (!window.confirm(`Delete scheduled job "${job.name}"?`)) return;
    await apiRequest(
      `/api/v1/automations/${job.id}`,
      { method: "DELETE" },
      onLockedError,
    );
    await load();
  };

  const lanes = [
    { slug: "personal_assistant", label: "CORE" },
    { slug: "research_agent", label: "RESEARCH" },
    { slug: "coding_agent", label: "ENGINEERING" },
    { slug: "system_agent", label: "SYSTEM" },
    { slug: "security_agent", label: "SECURITY" },
  ];

  const runs: SwimlaneRun[] = execs.map((ex, idx) => {
    const dt = new Date(ex.started_at);
    const auto = autos.find((a) => a.id === ex.automation_id);
    const laneSlug = lanes[idx % lanes.length].slug;
    return {
      id: ex.id,
      agentSlug: laneSlug,
      label: auto?.name ?? "Automation Run",
      startHour: dt.getHours() + dt.getMinutes() / 60,
      durationHours: 0.5,
      status: ex.status,
    };
  });

  const now = new Date();
  const nowHour = now.getHours() + now.getMinutes() / 60;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Scheduled Jobs (Screenshot 04 Left) */}
      <div className="lg:col-span-4">
        <OsPanel
          title="SCHEDULED JOBS"
          badge={`${autos.length} JOBS`}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="aether-mono inline-flex items-center gap-1 text-[10px] underline"
              style={{ color: "rgb(var(--os-accent-rgb))" }}
            >
              <Plus className="h-3 w-3" /> NEW JOB
            </button>
          }
        >
          {showCreate && (
            <form
              onSubmit={createJob}
              className="mb-3 space-y-2 border p-3"
              style={{
                borderColor: "rgb(var(--os-accent-rgb) / 0.35)",
                backgroundColor: "var(--os-bg-canvas)",
              }}
            >
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Job name (e.g. Morning Digest)"
                className="aether-mono w-full border bg-transparent px-2.5 py-1.5 text-xs outline-none"
                style={{ borderColor: "rgb(var(--os-border-rgb) / 0.25)" }}
              />
              <select
                value={triggerType}
                onChange={(e) => setTriggerType(e.target.value)}
                className="aether-mono w-full border px-2.5 py-1.5 text-xs"
                style={{
                  borderColor: "rgb(var(--os-border-rgb) / 0.25)",
                  backgroundColor: "var(--os-bg-surface)",
                }}
              >
                <option value="schedule">Scheduled Routine</option>
                <option value="manual">Manual Trigger</option>
                <option value="security_event">Sentinel Security Event</option>
                <option value="gmail_event">Priority Gmail Arrival</option>
              </select>
              <button
                type="submit"
                className="aether-mono w-full py-1.5 text-xs font-bold"
                style={{
                  backgroundColor: "rgb(var(--os-accent-rgb))",
                  color: "var(--os-on-accent, #02060b)",
                }}
              >
                CREATE AUTOMATION
              </button>
            </form>
          )}

          {autos.length === 0 ? (
            <OsEmptyState
              title="NO SCHEDULED JOBS"
              detail="Create an automation workflow to run and track executions here."
            />
          ) : (
            <ul className="space-y-2">
              {autos.map((job) => {
                const selected = job.id === selectedId;
                const enabled = job.is_enabled ?? true;
                return (
                  <li
                    key={job.id}
                    onClick={() => setSelectedId(job.id)}
                    className="cursor-pointer border p-3 transition"
                    style={{
                      borderColor: selected
                        ? "rgb(var(--os-accent-rgb))"
                        : "rgb(var(--os-border-rgb) / 0.2)",
                      backgroundColor: selected
                        ? "rgb(var(--os-accent-rgb) / 0.08)"
                        : "var(--os-bg-canvas)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{job.name}</span>
                      <StatusPill
                        label={enabled ? "OK" : "PAUSED"}
                        tone={enabled ? "ok" : "muted"}
                      />
                    </div>
                    <div
                      className="aether-mono mt-1 flex items-center justify-between text-[10px]"
                      style={{ color: "var(--os-text-muted)" }}
                    >
                      <span>{job.trigger_type}</span>
                      <span>
                        {job.last_run_at
                          ? new Date(job.last_run_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "never run"}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          runJob(job.id);
                        }}
                        className="aether-mono inline-flex items-center gap-1 border px-2 py-0.5 text-[10px]"
                        style={{
                          borderColor: "rgb(var(--os-accent-rgb) / 0.45)",
                          color: "rgb(var(--os-accent-rgb))",
                        }}
                      >
                        <Play className="h-3 w-3" /> RUN
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleJob(job);
                        }}
                        className="aether-mono inline-flex items-center gap-1 border px-2 py-0.5 text-[10px]"
                        style={{
                          borderColor: "rgb(var(--os-border-rgb) / 0.3)",
                        }}
                      >
                        <Power className="h-3 w-3" />{" "}
                        {enabled ? "PAUSE" : "RESUME"}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteJob(job);
                        }}
                        aria-label={`Delete ${job.name}`}
                        className="ml-auto border p-1"
                        style={{
                          borderColor: "rgb(var(--os-crit-rgb) / 0.4)",
                          color: "rgb(var(--os-crit-rgb))",
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </OsPanel>
      </div>

      {/* Right Column: Swimlanes + Overnight Execution Ledger (Screenshot 04 Right) */}
      <div className="space-y-4 lg:col-span-8">
        <OsPanel
          title="TODAY ACROSS AGENTS"
          badge={`NOW ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })}`}
        >
          <AgentSwimlaneChart lanes={lanes} runs={runs} nowHour={nowHour} />
        </OsPanel>

        <OsPanel title="EXECUTION LEDGER" badge={`${execs.length} RUNS`}>
          {execs.length === 0 ? (
            <OsEmptyState
              title="NO EXECUTIONS RECORDED"
              detail="Trigger a workflow job to populate step-level execution verification logs."
            />
          ) : (
            <ul className="space-y-2 text-xs">
              {execs.slice(0, 12).map((ex) => {
                const auto = autos.find((a) => a.id === ex.automation_id);
                return (
                  <li
                    key={ex.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"
                    style={{ borderColor: "rgb(var(--os-border-rgb) / 0.14)" }}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="aether-mono text-[10.5px]"
                        style={{ color: "var(--os-text-muted)" }}
                      >
                        {new Date(ex.started_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        })}
                      </span>
                      <span className="font-medium">
                        {auto?.name ?? ex.automation_id}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {ex.error_message && (
                        <span
                          className="text-[11px]"
                          style={{ color: "rgb(var(--os-crit-rgb))" }}
                        >
                          {ex.error_message}
                        </span>
                      )}
                      <StatusPill
                        label={ex.status}
                        tone={
                          ex.status === "succeeded"
                            ? "ok"
                            : ex.status === "failed"
                              ? "crit"
                              : "warn"
                        }
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </OsPanel>
      </div>
    </div>
  );
}
