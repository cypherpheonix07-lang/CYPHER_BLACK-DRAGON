import { useCallback, useEffect, useState } from "react";
import { ArrowRight, RefreshCw, Send } from "lucide-react";
import { ApprovalDecisionCard } from "../../components/os/AffectAgentCards";
import { OsSparkline } from "../../components/os/OsCharts";
import {
  OsPanel,
  SegmentedMeter,
  StatusPill,
} from "../../components/os/OsPrimitives";
import { RadialFleetCore } from "../../components/os/RadialFleetCore";
import {
  cognitiveOsApi,
  type AgentListResponse,
  type OverviewResponse,
  type UsageSummaryResponse,
} from "../../services/cognitiveOsApi";
import type {
  CoreVisualState,
  LiveTelemetry,
  ModuleId,
  UserProfileInfo,
} from "../../types/aether";

export function OverviewHub({
  user,
  telemetry,
  coreState,
  onNavigate,
  onLockedError,
}: {
  user: UserProfileInfo;
  telemetry: LiveTelemetry | null;
  coreState: CoreVisualState;
  onNavigate: (mod: ModuleId) => void;
  onLockedError: (reason: string) => void;
}) {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [agentsData, setAgentsData] = useState<AgentListResponse | null>(null);
  const [usage, setUsage] = useState<UsageSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [quickPrompt, setQuickPrompt] = useState("");
  const [dispatching, setDispatching] = useState(false);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [ov, ag, us] = await Promise.all([
        cognitiveOsApi.getOverview(onLockedError),
        cognitiveOsApi.getAgentsAndTasks(onLockedError),
        cognitiveOsApi.getUsageSummary(onLockedError),
      ]);
      setOverview(ov);
      setAgentsData(ag);
      setUsage(us);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load Cognitive OS overview",
      );
    } finally {
      setLoading(false);
    }
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadAll();
    });
  }, [loadAll]);

  const handleDecision = async (taskId: string, approved: boolean) => {
    setBusyId(taskId);
    try {
      await cognitiveOsApi.decideApproval(taskId, approved, onLockedError);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim() || dispatching) return;
    setDispatching(true);
    try {
      await cognitiveOsApi.dispatchTask(
        { prompt: quickPrompt.trim(), model_identifier: "auto" },
        onLockedError,
      );
      setQuickPrompt("");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Command dispatch failed");
    } finally {
      setDispatching(false);
    }
  };

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const specialists = (agentsData?.agents ?? []).filter(
    (a) => a.specialist_role !== "SPECIALIST",
  );
  const spendSpark = (usage?.daily_14d ?? []).map((d) => d.total_usd);
  const hourPulse = telemetry
    ? [
        telemetry.cpu.percent * 0.6,
        telemetry.cpu.percent,
        telemetry.memory.percent * 0.85,
        telemetry.cpu.percent * 0.9,
      ]
    : [0, 0];

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="aether-mono flex items-center justify-between border px-3 py-2 text-xs"
          style={{
            borderColor: "rgb(var(--os-crit-rgb) / 0.5)",
            backgroundColor: "rgb(var(--os-crit-rgb) / 0.1)",
            color: "rgb(var(--os-crit-rgb))",
          }}
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1 underline"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        </div>
      )}

      {/* 3-Column Hub-and-Spoke Overview Grid (Screenshot 06 Architecture) */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN (Telemetry / Limits / Schedule / Pulse) */}
        <div className="order-2 space-y-4 lg:order-1 lg:col-span-3">
          <OsPanel
            title="MODEL & QUOTA LIMITS"
            badge={
              usage?.external_quota_limits.status === "unavailable"
                ? "EXTERNAL N/A"
                : "OK"
            }
            badgeTone="muted"
          >
            <div className="space-y-2.5 text-xs">
              <div>
                <div className="aether-mono mb-1 flex justify-between text-[10.5px]">
                  <span>GATEWAY REQUESTS</span>
                  <span style={{ color: "rgb(var(--os-accent-rgb))" }}>
                    {overview?.gateway.totals.requests ?? 0} REQ
                  </span>
                </div>
                <SegmentedMeter
                  value={
                    overview?.gateway.totals.requests
                      ? Math.min(100, overview.gateway.totals.requests * 5)
                      : 0
                  }
                  segments={18}
                  label="Gateway activity"
                />
              </div>
              <div>
                <div className="aether-mono mb-1 flex justify-between text-[10.5px]">
                  <span>MONTHLY BUDGET USED</span>
                  <span style={{ color: "rgb(var(--os-accent-rgb))" }}>
                    ${usage?.budget.spent_month_usd.toFixed(2) ?? "0.00"} / $
                    {usage?.budget.monthly_limit_usd.toFixed(0) ?? "120"}
                  </span>
                </div>
                <SegmentedMeter
                  value={usage?.budget.spent_month_usd ?? 0}
                  max={usage?.budget.monthly_limit_usd ?? 120}
                  warnAt={usage?.budget.alert_threshold_pct ?? 80}
                  segments={18}
                  label="Monthly spend budget"
                />
              </div>
              <p
                className="text-[11px]"
                style={{ color: "var(--os-text-muted)" }}
              >
                External 5h/weekly quota windows unavailable from provider SDKs.
              </p>
            </div>
          </OsPanel>

          <OsPanel
            title="TODAY / SCHEDULE"
            badge={`${overview?.schedule_preview.filter((s) => s.is_enabled).length ?? 0} ACTIVE`}
            rightSlot={
              <button
                type="button"
                onClick={() => onNavigate("schedules")}
                className="aether-mono text-[10px] underline"
                style={{ color: "rgb(var(--os-accent-rgb))" }}
              >
                VIEW
              </button>
            }
          >
            {overview && overview.schedule_preview.length > 0 ? (
              <ul className="space-y-2 text-xs">
                {overview.schedule_preview.slice(0, 5).map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-medium">{item.name}</span>
                    <StatusPill
                      label={item.is_enabled ? item.trigger_type : "PAUSED"}
                      tone={item.is_enabled ? "accent" : "muted"}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p
                className="aether-mono text-[11px]"
                style={{ color: "var(--os-text-muted)" }}
              >
                No scheduled automations configured.
              </p>
            )}
          </OsPanel>

          <OsPanel
            title="HOST & FLEET PULSE"
            badge={telemetry ? "PSUTIL LIVE" : "OFFLINE"}
            badgeTone={telemetry ? "ok" : "warn"}
          >
            <div className="mb-2 flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-bold">
                  {overview?.fleet.total_tasks ?? 0}
                </span>
                <span
                  className="aether-mono ml-1.5 text-[10px]"
                  style={{ color: "var(--os-text-muted)" }}
                >
                  TOTAL TASKS
                </span>
              </div>
              <span
                className="aether-mono text-xs"
                style={{ color: "rgb(var(--os-accent-rgb))" }}
              >
                CPU{" "}
                {telemetry ? `${Math.round(telemetry.cpu.percent)}%` : "N/A"} ·
                RAM{" "}
                {telemetry ? `${Math.round(telemetry.memory.percent)}%` : "N/A"}
              </span>
            </div>
            <OsSparkline
              values={hourPulse}
              height={42}
              ariaLabel="Host telemetry pulse"
            />
          </OsPanel>
        </div>

        {/* CENTER COLUMN (Greeting + Cognitive Core Dial + Command + Waiting On You) */}
        <div className="order-1 flex flex-col items-center space-y-4 lg:order-2 lg:col-span-6">
          <div className="text-center">
            <h1
              className="text-2xl font-semibold tracking-tight sm:text-3xl"
              style={{ color: "var(--os-text-primary)" }}
            >
              {greeting},{" "}
              <span style={{ color: "rgb(var(--os-accent-rgb))" }}>
                {user.callsign || user.display_name}
              </span>
              .
            </h1>
            <p
              className="mt-1 text-xs sm:text-sm"
              style={{ color: "var(--os-text-secondary)" }}
            >
              {loading
                ? "Synchronizing Cognitive State Engine..."
                : `${overview?.fleet.closed_24h ?? 0} tasks completed in 24h · ${overview?.fleet.pending_approvals ?? 0} awaiting your approval.`}
            </p>
          </div>

          <RadialFleetCore
            activeAgents={
              specialists.filter((s) => s.is_enabled).length ||
              overview?.fleet.specialists_count ||
              5
            }
            totalAgents={overview?.fleet.total_agents || 5}
            pendingApprovals={overview?.fleet.pending_approvals ?? 0}
            runningTasks={overview?.fleet.running_tasks ?? 0}
            coreState={coreState}
            onClick={() => onNavigate("agents")}
          />

          {/* Quick Cognitive Directive Dispatch */}
          <form
            onSubmit={handleQuickCommand}
            className="aether-os-panel flex w-full items-center gap-2 px-3 py-2"
          >
            <span
              className="aether-mono shrink-0 text-[10px] font-bold"
              style={{ color: "rgb(var(--os-accent-rgb))" }}
            >
              DIRECTIVE
            </span>
            <input
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Ask CORE to inspect, research, verify, or schedule..."
              aria-label="Cognitive directive input"
              className="min-w-0 flex-1 bg-transparent text-xs outline-none"
              style={{ color: "var(--os-text-primary)" }}
            />
            <button
              type="submit"
              disabled={dispatching}
              className="aether-mono aether-os-focus inline-flex min-h-[34px] items-center gap-1 px-3 py-1 text-[10px] font-bold uppercase disabled:opacity-50"
              style={{
                backgroundColor: "rgb(var(--os-accent-rgb))",
                color: "var(--os-on-accent, #02060b)",
              }}
            >
              <Send className="h-3 w-3" /> {dispatching ? "ROUTING" : "RUN"}
            </button>
          </form>

          {/* WAITING ON YOU Inline Approval Queue */}
          <OsPanel
            title="WAITING ON YOU"
            badge={`${overview?.fleet.pending_approvals ?? 0} PENDING`}
            badgeTone={
              (overview?.fleet.pending_approvals ?? 0) > 0 ? "warn" : "ok"
            }
            rightSlot={
              <button
                type="button"
                onClick={() => onNavigate("approvals")}
                className="aether-mono inline-flex items-center gap-1 text-[10px] underline"
                style={{ color: "rgb(var(--os-accent-rgb))" }}
              >
                OPEN QUEUE <ArrowRight className="h-3 w-3" />
              </button>
            }
            className="w-full"
          >
            {overview && overview.waiting_on_you.length > 0 ? (
              <div className="space-y-2">
                {overview.waiting_on_you.map((item) => (
                  <ApprovalDecisionCard
                    key={item.id}
                    id={item.id}
                    agentLabel={item.agent_slug
                      .replace("_agent", "")
                      .toUpperCase()}
                    title={item.title}
                    timestamp={item.created_at}
                    busy={busyId === item.id}
                    onApprove={(id) => handleDecision(id, true)}
                    onDeny={(id) => handleDecision(id, false)}
                    onInspect={() => onNavigate("approvals")}
                  />
                ))}
              </div>
            ) : (
              <div
                className="aether-mono py-3 text-center text-xs"
                style={{ color: "var(--os-text-secondary)" }}
              >
                Queue clear — no pending mutations require operator sign-off.
              </div>
            )}
          </OsPanel>
        </div>

        {/* RIGHT COLUMN (Spend / Specialist Roster / Activity Live) */}
        <div className="order-3 space-y-4 lg:order-3 lg:col-span-3">
          <OsPanel
            title="SPEND TODAY"
            badge={usage ? `$${usage.totals.today_usd.toFixed(4)}` : "$0.00"}
            rightSlot={
              <button
                type="button"
                onClick={() => onNavigate("usage")}
                className="aether-mono text-[10px] underline"
                style={{ color: "rgb(var(--os-accent-rgb))" }}
              >
                USAGE
              </button>
            }
          >
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-2xl font-bold">
                ${overview?.spend.today_usd.toFixed(3) ?? "0.000"}
              </span>
              <span
                className="aether-mono text-[10px]"
                style={{ color: "var(--os-text-muted)" }}
              >
                TOTAL ${overview?.spend.total_usd.toFixed(3) ?? "0.000"}
              </span>
            </div>
            <OsSparkline
              values={spendSpark}
              height={54}
              filled
              ariaLabel="14-day spend trend"
            />
            <div
              className="aether-mono mt-2 flex flex-wrap gap-3 text-[10px]"
              style={{ color: "var(--os-text-secondary)" }}
            >
              {Object.entries(overview?.spend.today_by_provider ?? {}).map(
                ([prov, usd]) => (
                  <span key={prov}>
                    {prov.toUpperCase()}: ${usd.toFixed(4)}
                  </span>
                ),
              )}
            </div>
          </OsPanel>

          <OsPanel
            title="SPECIALIST ROSTER"
            badge={`${specialists.length} CORE`}
            rightSlot={
              <button
                type="button"
                onClick={() => onNavigate("agents")}
                className="aether-mono text-[10px] underline"
                style={{ color: "rgb(var(--os-accent-rgb))" }}
              >
                FLEET
              </button>
            }
          >
            <ul className="space-y-2 text-xs">
              {(specialists.length > 0
                ? specialists
                : (agentsData?.agents.slice(0, 5) ?? [])
              ).map((ag) => (
                <li key={ag.slug}>
                  <button
                    type="button"
                    onClick={() => onNavigate("agents")}
                    className="aether-os-focus flex w-full items-center justify-between py-0.5 text-left"
                  >
                    <div>
                      <span
                        className="aether-mono text-[11px] font-semibold"
                        style={{ color: "var(--os-text-primary)" }}
                      >
                        {ag.specialist_role}
                      </span>
                      <span
                        className="aether-mono ml-2 text-[10px]"
                        style={{ color: "var(--os-text-muted)" }}
                      >
                        {ag.preferred_model ?? "auto"}
                      </span>
                    </div>
                    <StatusPill
                      label={ag.is_enabled ? ag.status.toUpperCase() : "PAUSED"}
                      tone={ag.is_enabled ? "accent" : "muted"}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </OsPanel>

          <OsPanel title="RECENT ACTIVITY" badge="AUDIT LOG" badgeTone="ok">
            {overview && overview.recent_activity.length > 0 ? (
              <ul className="space-y-1.5 text-[11px]">
                {overview.recent_activity.slice(0, 6).map((ev) => (
                  <li
                    key={ev.id}
                    className="flex items-start justify-between gap-2"
                  >
                    <span
                      className="truncate"
                      style={{ color: "var(--os-text-secondary)" }}
                    >
                      <strong
                        className="aether-mono"
                        style={{ color: "rgb(var(--os-accent-rgb))" }}
                      >
                        {ev.action}
                      </strong>{" "}
                      · {ev.resource}
                    </span>
                    <span
                      className="aether-mono shrink-0 text-[9.5px]"
                      style={{ color: "var(--os-text-muted)" }}
                    >
                      {new Date(ev.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p
                className="aether-mono text-[11px]"
                style={{ color: "var(--os-text-muted)" }}
              >
                No audit entries recorded in this session yet.
              </p>
            )}
          </OsPanel>
        </div>
      </div>
    </div>
  );
}
