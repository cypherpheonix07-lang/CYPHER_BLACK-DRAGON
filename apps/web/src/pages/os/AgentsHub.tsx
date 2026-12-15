import { useCallback, useEffect, useState } from "react";
import { MessageSquare, RefreshCw } from "lucide-react";
import { AgentOrgTree } from "../../components/os/AgentOrgTree";
import { ToolCallCard } from "../../components/os/AffectAgentCards";
import { OsEmptyState, OsPanel, SegmentedMeter, StatusPill } from "../../components/os/OsPrimitives";
import {
  cognitiveOsApi,
  type AgentListResponse,
  type ExecutionsResponse,
  type UsageSummaryResponse,
} from "../../services/cognitiveOsApi";
import type { ModuleId } from "../../types/aether";
import { useHudStore } from "../../stores/hudStore";

export function AgentsHub({
  onNavigate,
  onLockedError,
}: {
  onNavigate: (mod: ModuleId) => void;
  onLockedError: (r: string) => void;
}) {
  const [agentsData, setAgentsData] = useState<AgentListResponse | null>(null);
  const [execs, setExecs] = useState<ExecutionsResponse | null>(null);
  const [usage, setUsage] = useState<UsageSummaryResponse | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string>("personal_assistant");
  const [showExtended, setShowExtended] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [ag, ex, us] = await Promise.all([
        cognitiveOsApi.getAgentsAndTasks(onLockedError),
        cognitiveOsApi.getExecutions(undefined, onLockedError),
        cognitiveOsApi.getUsageSummary(onLockedError),
      ]);
      setAgentsData(ag);
      setExecs(ex);
      setUsage(us);
    } finally {
      setLoading(false);
    }
  }, [onLockedError]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const allAgents = agentsData?.agents ?? [];
  const coreAgents = allAgents.filter((a) => a.specialist_role !== "SPECIALIST");
  const visibleRoster = showExtended ? allAgents : coreAgents.length > 0 ? coreAgents : allAgents;
  const activeAgent = allAgents.find((a) => a.slug === selectedSlug) ?? visibleRoster[0];

  const agentUsage = (usage?.by_agent ?? []).find((u) => u.agent_slug === activeAgent?.slug);
  const agentExecs = (execs?.executions ?? []).filter((e) => !activeAgent || e.agent_slug === activeAgent.slug);
  const agentTasks = (agentsData?.tasks ?? []).filter((t) => !activeAgent || t.agent_slug === activeAgent.slug);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left Roster Column (Screenshot 02 Left) */}
      <div className="lg:col-span-3">
        <OsPanel
          title="AGENT ROSTER"
          badge={`${visibleRoster.length} AGENTS`}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowExtended((v) => !v)}
              className="aether-mono text-[10px] underline"
              style={{ color: "rgb(var(--os-accent-rgb))" }}
            >
              {showExtended ? "CORE 5" : `ALL (${allAgents.length})`}
            </button>
          }
        >
          {loading ? (
            <div className="aether-mono py-8 text-center text-xs" style={{ color: "var(--os-text-muted)" }}>
              Loading registered agents...
            </div>
          ) : (
            <ul className="space-y-2">
              {visibleRoster.map((a) => {
                const selected = a.slug === activeAgent?.slug;
                return (
                  <li key={a.slug}>
                    <button
                      type="button"
                      onClick={() => setSelectedSlug(a.slug)}
                      className="aether-os-focus w-full border p-3 text-left transition"
                      style={{
                        borderColor: selected ? "rgb(var(--os-accent-rgb))" : "rgb(var(--os-border-rgb) / 0.2)",
                        backgroundColor: selected ? "rgb(var(--os-accent-rgb) / 0.1)" : "var(--os-bg-canvas)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="aether-mono text-xs font-bold" style={{ color: "var(--os-text-primary)" }}>
                          {a.specialist_role !== "SPECIALIST" ? a.specialist_role : a.name}
                        </span>
                        <StatusPill
                          label={a.is_enabled ? a.status : "PAUSED"}
                          tone={a.requires_approval_for_mutations ? "accent" : "ok"}
                        />
                      </div>
                      <div className="aether-mono mt-1 text-[10px]" style={{ color: "var(--os-text-muted)" }}>
                        {a.name} · {a.preferred_model ?? "auto"}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px]" style={{ color: "var(--os-text-secondary)" }}>
                        {a.description}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </OsPanel>
      </div>

      {/* Center Detail & Live Transcript (Screenshot 02 Center) */}
      <div className="space-y-4 lg:col-span-5">
        <OsPanel
          title="AGENT DETAIL"
          badge={activeAgent?.specialist_role ?? "SPECIALIST"}
          rightSlot={
            <button
              type="button"
              onClick={() => {
                if (activeAgent?.slug) {
                  useHudStore.getState().setPreferredChatAgent(activeAgent.slug);
                }
                onNavigate("ai-assistant");
              }}
              className="aether-mono inline-flex items-center gap-1 border px-2 py-0.5 text-[10px]"
              style={{
                borderColor: "rgb(var(--os-accent-rgb) / 0.45)",
                color: "rgb(var(--os-accent-rgb))",
              }}
            >
              <MessageSquare className="h-3 w-3" /> OPEN CHAT
            </button>
          }
        >
          {activeAgent ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xl font-bold">{activeAgent.name}</h3>
                  <StatusPill label={activeAgent.status} />
                </div>
                <p className="mt-1 text-xs" style={{ color: "var(--os-text-secondary)" }}>
                  {activeAgent.description}
                </p>
              </div>

              <div
                className="grid grid-cols-2 gap-3 border-y py-3 sm:grid-cols-4"
                style={{ borderColor: "rgb(var(--os-border-rgb) / 0.16)" }}
              >
                <div>
                  <div className="aether-mono text-[9.5px]" style={{ color: "var(--os-text-muted)" }}>
                    TOKENS IN
                  </div>
                  <div className="aether-mono text-base font-bold">{agentUsage?.tokens_in ?? 0}</div>
                </div>
                <div>
                  <div className="aether-mono text-[9.5px]" style={{ color: "var(--os-text-muted)" }}>
                    TOKENS OUT
                  </div>
                  <div className="aether-mono text-base font-bold">{agentUsage?.tokens_out ?? 0}</div>
                </div>
                <div>
                  <div className="aether-mono text-[9.5px]" style={{ color: "var(--os-text-muted)" }}>
                    COST TOTAL
                  </div>
                  <div className="aether-mono text-base font-bold">
                    ${(agentUsage?.cost_usd ?? 0).toFixed(4)}
                  </div>
                </div>
                <div>
                  <div className="aether-mono text-[9.5px]" style={{ color: "var(--os-text-muted)" }}>
                    TASKS LOGGED
                  </div>
                  <div className="aether-mono text-base font-bold">{agentTasks.length}</div>
                </div>
              </div>

              <div>
                <div className="aether-mono mb-1 flex justify-between text-[10px]" style={{ color: "var(--os-text-muted)" }}>
                  <span>CONTEXT UTILIZATION ESTIMATE</span>
                  <span>
                    {Math.min(100, Math.round((((agentUsage?.tokens_in ?? 0) + (agentUsage?.tokens_out ?? 0)) / 128000) * 100))}%
                  </span>
                </div>
                <SegmentedMeter
                  value={(agentUsage?.tokens_in ?? 0) + (agentUsage?.tokens_out ?? 0)}
                  max={128000}
                  segments={28}
                  label="Agent token window"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="aether-mono mr-1 text-[10px]" style={{ color: "var(--os-text-muted)" }}>
                  TOOLS
                </span>
                {activeAgent.allowed_tools.map((t) => (
                  <span
                    key={t}
                    className="aether-mono border px-2 py-0.5 text-[10px]"
                    style={{
                      borderColor: "rgb(var(--os-border-rgb) / 0.25)",
                      color: "var(--os-text-primary)",
                    }}
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <OsEmptyState title="NO AGENT SELECTED" detail="Select a specialist from the roster." />
          )}
        </OsPanel>

        <OsPanel
          title="EXECUTION & TOOL TRACE"
          badge={`${agentExecs.length} EVENTS`}
          rightSlot={
            <button type="button" onClick={() => loadData()} aria-label="Refresh executions">
              <RefreshCw className="h-3.5 w-3.5" style={{ color: "rgb(var(--os-accent-rgb))" }} />
            </button>
          }
        >
          {agentExecs.length > 0 ? (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {agentExecs.slice(0, 15).map((ex) => (
                <ToolCallCard
                  key={ex.id}
                  toolName={ex.tool_name || "orchestrator_step"}
                  agentSlug={ex.agent_slug}
                  status={ex.status}
                  latencyMs={ex.latency_ms}
                  summary={JSON.stringify(ex.output_payload).slice(0, 140)}
                />
              ))}
            </div>
          ) : (
            <OsEmptyState
              title="NO EXECUTIONS RECORDED"
              detail="Dispatch a task or chat directive to inspect real execution timing and tool calls."
            />
          )}
        </OsPanel>
      </div>

      {/* Right Org Chart & Handoffs (Screenshot 02 Right) */}
      <div className="space-y-4 lg:col-span-4">
        <OsPanel title="ORG CHART" badge={`${coreAgents.length || 5} CORE ROLES`}>
          <AgentOrgTree agents={coreAgents.length > 0 ? coreAgents : visibleRoster} selectedSlug={activeAgent?.slug ?? ""} onSelect={setSelectedSlug} />
        </OsPanel>

        <OsPanel title="RECENT AGENT TASKS" badge={`${agentTasks.length}`}>
          {agentTasks.length > 0 ? (
            <ul className="max-h-64 space-y-2 overflow-y-auto text-xs">
              {agentTasks.slice(0, 8).map((t) => (
                <li
                  key={t.id}
                  className="border p-2.5"
                  style={{ borderColor: "rgb(var(--os-border-rgb) / 0.18)", backgroundColor: "var(--os-bg-canvas)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{t.title}</span>
                    <StatusPill
                      label={t.status}
                      tone={t.status === "completed" ? "ok" : t.status === "awaiting_approval" ? "warn" : "accent"}
                    />
                  </div>
                  {t.result_summary && (
                    <p className="mt-1 truncate text-[11px]" style={{ color: "var(--os-text-muted)" }}>
                      {t.result_summary}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <OsEmptyState title="NO HANDOFFS YET" detail="No tasks dispatched to this specialist yet." />
          )}
        </OsPanel>
      </div>
    </div>
  );
}
