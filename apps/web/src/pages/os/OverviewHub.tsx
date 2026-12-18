import { useCallback, useEffect, useState } from "react";
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bot, BrainCircuit, CalendarDays, CheckCircle2, CircleDot, Cpu, Database, Network, RefreshCw, Send, ShieldCheck, Workflow, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { ApprovalDecisionCard } from "../../components/os/AffectAgentCards";
import { OsSparkline } from "../../components/os/OsCharts";
import { StatusPill } from "../../components/os/OsPrimitives";
import { cognitiveOsApi, type AgentListResponse, type OverviewResponse, type UsageSummaryResponse } from "../../services/cognitiveOsApi";
import type { CoreVisualState, LiveTelemetry, ModuleId, UserProfileInfo } from "../../types/aether";
import { AetherCoreReactor } from "../../three/components/AetherCoreReactor";
import "../../styles/aether-command-centre.css";

function CommandPanel({ title, index, badge, action, children, className = "" }: {
  title: string; index: string; badge?: string; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={"aether-command-panel " + className}>
      <header className="aether-command-panel-head">
        <div className="flex min-w-0 items-center gap-2"><span className="aether-command-index">{index}</span><h2>{title}</h2></div>
        <div className="flex shrink-0 items-center gap-2">{action}{badge && <span className="aether-command-badge">{badge}</span>}</div>
      </header>
      <div className="aether-command-panel-body">{children}</div>
    </section>
  );
}

function MetricBar({ label, percent, value, detail }: { label: string; percent: number | null; value: string; detail?: string }) {
  const safePercent = percent === null ? 0 : Math.min(100, Math.max(0, percent));
  const tone = safePercent >= 90 ? "critical" : safePercent >= 72 ? "warning" : "normal";
  return (
    <div className="aether-metric-row">
      <div className="flex items-end justify-between gap-2"><span className="aether-metric-label">{label}</span><span className="aether-metric-value">{value}</span></div>
      <div className="aether-metric-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? 0}>
        <span className={"aether-metric-fill " + tone} style={{ width: safePercent + "%" }} />
      </div>
      {detail && <div className="aether-metric-detail">{detail}</div>}
    </div>
  );
}

function OrbitAction({ icon: Icon, label, slot, onClick }: { icon: LucideIcon; label: string; slot: string; onClick: () => void }) {
  return <button type="button" className={"aether-orbit-action " + slot} onClick={onClick}><span className="aether-orbit-icon"><Icon className="h-4 w-4" /></span><span className="aether-orbit-label">{label}</span></button>;
}

function formatRate(value: number | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "N/A";
  return value >= 1024 ? (value / 1024).toFixed(2) + " MB/s" : value.toFixed(0) + " KB/s";
}

function formatUptime(seconds: number | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return "N/A";
  const hours = Math.floor(seconds / 3600);
  const days = Math.floor(hours / 24);
  const minutes = Math.floor((seconds % 3600) / 60);
  return days > 0 ? days + "d " + (hours % 24) + "h" : hours > 0 ? hours + "h " + minutes + "m" : minutes + "m";
}

export function OverviewHub({
  user, telemetry, coreState, onNavigate, onLockedError, reducedMotion = false, performanceMode = false,
}: {
  user: UserProfileInfo; telemetry: LiveTelemetry | null; coreState: CoreVisualState;
  onNavigate: (mod: ModuleId) => void; onLockedError: (reason: string) => void;
  reducedMotion?: boolean; performanceMode?: boolean;
}) {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [agentsData, setAgentsData] = useState<AgentListResponse | null>(null);
  const [usage, setUsage] = useState<UsageSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [quickPrompt, setQuickPrompt] = useState("");
  const [dispatching, setDispatching] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [ov, ag, us] = await Promise.all([
        cognitiveOsApi.getOverview(onLockedError),
        cognitiveOsApi.getAgentsAndTasks(onLockedError),
        cognitiveOsApi.getUsageSummary(onLockedError),
      ]);
      setOverview(ov); setAgentsData(ag); setUsage(us);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to synchronize the command centre.");
    } finally { setLoading(false); }
  }, [onLockedError]);

  useEffect(() => { queueMicrotask(() => { void loadAll(); }); }, [loadAll]);
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const handleDecision = async (taskId: string, approved: boolean) => {
    setBusyId(taskId);
    try { await cognitiveOsApi.decideApproval(taskId, approved, onLockedError); await loadAll(); }
    catch (err) { setError(err instanceof Error ? err.message : "Approval decision could not be completed."); }
    finally { setBusyId(null); }
  };

  const handleQuickCommand = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const prompt = quickPrompt.trim();
    if (!prompt || dispatching) return;
    setDispatching(true); setError(null);
    try {
      await cognitiveOsApi.dispatchTask({ prompt, model_identifier: "auto" }, onLockedError);
      setQuickPrompt(""); await loadAll();
    } catch (err) { setError(err instanceof Error ? err.message : "Command dispatch failed."); }
    finally { setDispatching(false); }
  };

  const hour = now.getHours();
  const greeting = hour < 12 ? "GOOD MORNING" : hour < 18 ? "GOOD AFTERNOON" : "GOOD EVENING";
  const timeText = now.toLocaleTimeString("en-GB", { hour12: false });
  const dateText = now.toLocaleDateString("en-IN", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }).toUpperCase();
  const specialists = (agentsData?.agents ?? []).filter((agent) => agent.specialist_role !== "SPECIALIST");
  const activeAgents = specialists.filter((agent) => agent.is_enabled);
  const pendingCount = overview?.fleet.pending_approvals ?? 0;
  const runningCount = overview?.fleet.running_tasks ?? 0;
  const spendSpark = (usage?.daily_14d ?? []).map((day) => day.total_usd);
  const cpu = telemetry?.cpu.percent ?? null;
  const memory = telemetry?.memory.percent ?? null;
  const disk = telemetry?.disks?.[0] ?? null;
  const budgetUsedPct = usage && usage.budget.monthly_limit_usd > 0 ? (usage.budget.spent_month_usd / usage.budget.monthly_limit_usd) * 100 : 0;
  const orbitalLinks: Array<{ id: ModuleId; label: string; icon: LucideIcon; slot: string }> = [
    { id: "ai-assistant", label: "INTELLIGENCE", icon: BrainCircuit, slot: "top" },
    { id: "agents", label: "AGENT FLEET", icon: Bot, slot: "upper-right" },
    { id: "research", label: "RESEARCH", icon: Database, slot: "lower-right" },
    { id: "automation", label: "AUTOMATION", icon: Workflow, slot: "bottom" },
    { id: "security", label: "SECURITY", icon: ShieldCheck, slot: "lower-left" },
    { id: "memory", label: "MEMORY", icon: Zap, slot: "upper-left" },
  ];

  return (
    <div className="aether-command-centre">
      <div className="aether-command-heading">
        <div><div className="aether-command-kicker">AETHER / LOCAL COGNITIVE ENVIRONMENT</div><h1>{greeting}, <span>{user.callsign || user.display_name}</span></h1>
          <p>{loading ? "Synchronizing cognitive state and local telemetry..." : (overview?.fleet.closed_24h ?? 0) + " tasks completed in 24 hours · " + pendingCount + " awaiting operator approval."}</p>
        </div>
        <div className="aether-command-heading-meta">
          <div className="aether-command-live-state"><span className={"aether-state-indicator " + (telemetry ? "is-live" : "is-idle")} /><span>{telemetry ? "LOCAL TELEMETRY LIVE" : "TELEMETRY UNAVAILABLE"}</span></div>
          <div className="aether-command-time">{timeText}</div><div className="aether-command-date">{dateText}</div>
        </div>
      </div>

      {error && <div className="aether-command-error" role="alert"><span>{error}</span><button type="button" onClick={() => void loadAll()}><RefreshCw className="h-3.5 w-3.5" /> RETRY SYNC</button></div>}

      <div className="aether-command-grid">
        <aside className="aether-command-side aether-command-side-left">
          <CommandPanel title="HOST TELEMETRY" index="01" badge={telemetry ? "LIVE" : "NO FEED"}>
            <div className="space-y-4">
              <MetricBar label="PROCESSOR" percent={cpu} value={cpu === null ? "N/A" : Math.round(cpu) + "%"} detail={telemetry ? telemetry.cpu.core_count + " logical cores" : "Waiting for local companion"} />
              <MetricBar label="MEMORY MATRIX" percent={memory} value={memory === null ? "N/A" : Math.round(memory) + "%"} detail={telemetry ? telemetry.memory.used_gb.toFixed(1) + " / " + telemetry.memory.total_gb.toFixed(1) + " GB" : "No hardware sample"} />
              <MetricBar label="PRIMARY STORAGE" percent={disk?.percent ?? null} value={disk ? Math.round(disk.percent) + "%" : "N/A"} detail={disk ? disk.mountpoint + " · " + disk.free_gb.toFixed(1) + " GB free" : "Drive telemetry unavailable"} />
            </div>
          </CommandPanel>
          <CommandPanel title="NETWORK MATRIX" index="02" badge={telemetry ? "PSUTIL" : "OFFLINE"}>
            <div className="aether-network-pair">
              <div><ArrowDownRight className="h-4 w-4" /><span>INBOUND</span><strong>{formatRate(telemetry?.network.download_kbps)}</strong></div>
              <div><ArrowUpRight className="h-4 w-4" /><span>OUTBOUND</span><strong>{formatRate(telemetry?.network.upload_kbps)}</strong></div>
            </div>
            <div className="aether-network-note">Interface throughput from the local Windows companion.</div>
          </CommandPanel>
          <CommandPanel title="HOST IDENTITY" index="03">
            <div className="aether-host-data">
              <div><span>HOST</span><strong>{telemetry?.hostname ?? "NOT CONNECTED"}</strong></div>
              <div><span>PLATFORM</span><strong>{telemetry?.os ?? "UNKNOWN"}</strong></div>
              <div><span>UPTIME</span><strong>{formatUptime(telemetry?.uptime_seconds)}</strong></div>
              <div><span>FLEET TASKS</span><strong>{overview?.fleet.total_tasks ?? "—"}</strong></div>
            </div>
          </CommandPanel>
        </aside>

        <main className="aether-command-main">
          <div className="aether-reactor-shell">
            <div className="aether-reactor-topline">
              <div><span className="aether-reactor-eyebrow">CENTRAL INTELLIGENCE</span><strong>CORE / 01</strong></div>
              <StatusPill label={coreState} tone={coreState === "WARNING" || coreState === "LOCKED" ? "warn" : "accent"} />
            </div>
            <div className="aether-reactor-stage" aria-label="AETHER central cognitive reactor and radial workspaces">
              <div className="aether-reactor-orbit orbit-outer" /><div className="aether-reactor-orbit orbit-middle" /><div className="aether-reactor-orbit orbit-inner" /><div className="aether-reactor-crosshair" />
              <div className="aether-reactor-visual"><AetherCoreReactor coreState={coreState} reducedMotion={reducedMotion} performanceMode={performanceMode} /></div>
              <div className="aether-reactor-core-readout"><span>AE</span><strong>AETHER</strong><small>COGNITIVE CORE</small></div>
              {orbitalLinks.map((item) => <OrbitAction key={item.id} icon={item.icon} label={item.label} slot={item.slot} onClick={() => onNavigate(item.id)} />)}
              <div className="aether-reactor-coordinate coordinate-top">N 00° / CORE VECTOR</div><div className="aether-reactor-coordinate coordinate-bottom">LOCAL / ENCRYPTED / OPERATOR CONTROLLED</div>
            </div>
            <div className="aether-reactor-stats">
              <div><span>ACTIVE SPECIALISTS</span><strong>{activeAgents.length || overview?.fleet.specialists_count || 0}<small> / {overview?.fleet.total_agents ?? specialists.length}</small></strong></div>
              <div><span>RUNNING TASKS</span><strong>{runningCount}</strong></div>
              <div><span>AWAITING APPROVAL</span><strong className={pendingCount > 0 ? "is-warning" : ""}>{pendingCount}</strong></div>
            </div>
          </div>

          <form className="aether-directive-bar" onSubmit={handleQuickCommand}>
            <div className="aether-directive-symbol"><CircleDot className="h-4 w-4" /></div><label htmlFor="aether-directive-input">DIRECTIVE</label>
            <input id="aether-directive-input" value={quickPrompt} onChange={(event) => setQuickPrompt(event.target.value)} placeholder="Ask CORE to inspect, research, verify, build, or schedule..." />
            <button type="submit" disabled={dispatching || !quickPrompt.trim()}><Send className="h-3.5 w-3.5" />{dispatching ? "ROUTING" : "EXECUTE"}</button>
          </form>

          <CommandPanel title="OPERATOR APPROVAL QUEUE" index="04" badge={pendingCount + " PENDING"} action={<button type="button" className="aether-command-text-action" onClick={() => onNavigate("approvals")}>OPEN QUEUE <ArrowRight className="h-3 w-3" /></button>}>
            {overview && overview.waiting_on_you.length > 0 ? <div className="space-y-2">{overview.waiting_on_you.slice(0, 3).map((item) => (
              <ApprovalDecisionCard key={item.id} id={item.id} agentLabel={item.agent_slug.replace("_agent", "").toUpperCase()} title={item.title} timestamp={item.created_at} busy={busyId === item.id}
                onApprove={(id) => void handleDecision(id, true)} onDeny={(id) => void handleDecision(id, false)} onInspect={() => onNavigate("approvals")} />
            ))}</div> : <div className="aether-command-clear-state"><CheckCircle2 className="h-4 w-4" /><span>{loading ? "Checking approval queue..." : "Queue clear — no pending mutations require sign-off."}</span></div>}
          </CommandPanel>
        </main>

        <aside className="aether-command-side aether-command-side-right">
          <CommandPanel title="SPECIALIST FLEET" index="05" badge={specialists.length + " NODES"} action={<button type="button" className="aether-command-text-action" onClick={() => onNavigate("agents")}>FLEET <ArrowRight className="h-3 w-3" /></button>}>
            <div className="aether-fleet-summary"><div><strong>{activeAgents.length}</strong><span>ENABLED</span></div><div><strong>{specialists.length}</strong><span>REGISTERED</span></div></div>
            <div className="aether-fleet-list">
              {specialists.slice(0, 5).map((agent) => <div className="aether-fleet-row" key={agent.id}><span className={"aether-fleet-dot " + (agent.is_enabled ? "is-ready" : "is-paused")} /><span>{agent.name.replace(" Agent", "")}</span><small>{agent.is_enabled ? agent.status.toUpperCase() : "DISABLED"}</small></div>)}
              {specialists.length === 0 && <div className="aether-command-muted">{loading ? "Discovering registered agents..." : "No agent inventory available."}</div>}
            </div>
          </CommandPanel>

          <CommandPanel title="MODEL ECONOMICS" index="06" badge={usage ? "MEASURED" : "SYNCING"}>
            <div className="aether-spend-total"><strong>{"$" + (overview?.spend.today_usd.toFixed(3) ?? "0.000")}</strong><span>SPEND / TODAY</span></div>
            <OsSparkline values={spendSpark} height={46} filled ariaLabel="Fourteen day AI spend trend" />
            <div className="aether-spend-foot"><span>MONTH TO DATE</span><strong>{"$" + (usage?.budget.spent_month_usd.toFixed(2) ?? "0.00")}</strong></div>
            <MetricBar label="BUDGET UTILIZATION" percent={budgetUsedPct} value={usage ? Math.round(budgetUsedPct) + "%" : "N/A"} detail={usage ? "$" + usage.budget.monthly_limit_usd.toFixed(0) + " monthly limit" : "Budget telemetry unavailable"} />
          </CommandPanel>

          <CommandPanel title="SCHEDULED OPERATIONS" index="07" badge={(overview?.schedule_preview.filter((item) => item.is_enabled).length ?? 0) + " ACTIVE"} action={<button type="button" className="aether-command-text-action" onClick={() => onNavigate("schedules")}>VIEW <ArrowRight className="h-3 w-3" /></button>}>
            <div className="aether-schedule-list">
              {(overview?.schedule_preview ?? []).slice(0, 4).map((item) => <div className="aether-schedule-row" key={item.id}><CalendarDays className="h-3.5 w-3.5" /><div><strong>{item.name}</strong><small>{item.trigger_type.replaceAll("_", " ").toUpperCase()}</small></div><span className={item.is_enabled ? "is-enabled" : "is-paused"}>{item.is_enabled ? "ON" : "OFF"}</span></div>)}
              {(overview?.schedule_preview.length ?? 0) === 0 && <div className="aether-command-muted">{loading ? "Synchronizing schedule..." : "No scheduled automations configured."}</div>}
            </div>
          </CommandPanel>

          <CommandPanel title="RECENT ACTIVITY" index="08">
            <div className="aether-activity-list">
              {(overview?.recent_activity ?? []).slice(0, 3).map((item) => <div className="aether-activity-row" key={item.id}><span className="aether-activity-mark" /><div><strong>{item.action.replaceAll("_", " ").toUpperCase()}</strong><small>{item.resource} · {item.outcome.toUpperCase()}</small></div></div>)}
              {(overview?.recent_activity.length ?? 0) === 0 && <div className="aether-command-muted">{loading ? "Loading activity stream..." : "No recent activity recorded."}</div>}
            </div>
          </CommandPanel>
        </aside>
      </div>

      <footer className="aether-command-footer">
        <span><Cpu className="h-3 w-3" /> LOCAL-FIRST RUNTIME</span><span><Database className="h-3 w-3" /> ENCRYPTED LOCAL DATA</span>
        <span><Network className="h-3 w-3" /> {telemetry ? "COMPANION LINK PRESENT" : "COMPANION LINK UNAVAILABLE"}</span><span><ShieldCheck className="h-3 w-3" /> PERMISSION-GATED EXECUTION</span>
        <button type="button" onClick={() => void loadAll()} disabled={loading}><RefreshCw className={"h-3 w-3 " + (loading ? "animate-spin" : "")} /> SYNC</button>
      </footer>
    </div>
  );
}
