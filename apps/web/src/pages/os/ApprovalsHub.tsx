import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, XCircle } from "lucide-react";
import {
  ApprovalDecisionCard,
  CognitivePlanTraceCard,
} from "../../components/os/AffectAgentCards";
import { OsBarChart } from "../../components/os/OsCharts";
import {
  OsEmptyState,
  OsPanel,
  StatusPill,
} from "../../components/os/OsPrimitives";
import {
  cognitiveOsApi,
  type ApprovalRule,
  type ApprovalsSummaryResponse,
} from "../../services/cognitiveOsApi";

export function ApprovalsHub({
  onLockedError,
}: {
  onLockedError: (r: string) => void;
}) {
  const [data, setData] = useState<ApprovalsSummaryResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newRuleLabel, setNewRuleLabel] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await cognitiveOsApi.getApprovalsSummary(onLockedError);
    setData(res);
    setSelectedId((prev) => prev ?? res.pending[0]?.id ?? null);
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
  }, [load]);

  const handleDecide = async (taskId: string, approved: boolean) => {
    setBusy(true);
    try {
      await cognitiveOsApi.decideApproval(taskId, approved, onLockedError);
      setSelectedId(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const toggleRule = async (ruleId: string) => {
    if (!data) return;
    const next: ApprovalRule[] = data.rules.map((r) =>
      r.id === ruleId ? { ...r, enabled: !r.enabled } : r,
    );
    setData({ ...data, rules: next });
    await cognitiveOsApi.saveApprovalRules(next, onLockedError);
  };

  const addRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !newRuleLabel.trim()) return;
    const next: ApprovalRule[] = [
      ...data.rules,
      {
        id: `rule-${Date.now()}`,
        label: newRuleLabel.trim(),
        scope: "operator",
        enabled: true,
      },
    ];
    setNewRuleLabel("");
    setData({ ...data, rules: next });
    await cognitiveOsApi.saveApprovalRules(next, onLockedError);
  };

  const selectedRequest =
    data?.pending.find((p) => p.id === selectedId) ?? null;
  const barData = (data?.decisions_by_hour ?? []).map((h) => ({
    label: `${String(h.hour).padStart(2, "0")}:00`,
    segments: [{ key: "decisions", value: h.count }],
    highlight: h.count > 0 && h.hour === new Date().getHours(),
  }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Top-Left Approval Queue */}
        <div className="lg:col-span-7">
          <OsPanel
            title="APPROVAL QUEUE"
            badge={
              (data?.counts.pending ?? 0) === 0
                ? "CLEAR"
                : `${data?.counts.pending} PENDING`
            }
            badgeTone={(data?.counts.pending ?? 0) === 0 ? "ok" : "warn"}
            className="min-h-[280px]"
          >
            {data && data.pending.length > 0 ? (
              <div className="space-y-2">
                {data.pending.map((item) => (
                  <ApprovalDecisionCard
                    key={item.id}
                    id={item.id}
                    agentLabel={item.agent_slug
                      .replace("_agent", "")
                      .toUpperCase()}
                    title={item.title}
                    timestamp={item.created_at}
                    busy={busy}
                    onInspect={setSelectedId}
                    onApprove={(id) => handleDecide(id, true)}
                    onDeny={(id) => handleDecide(id, false)}
                  />
                ))}
              </div>
            ) : (
              <OsEmptyState
                title="QUEUE CLEAR"
                detail="Every request is handled. High-impact mutations will pause here for operator approval."
              />
            )}
          </OsPanel>
        </div>

        {/* Top-Right Request Inspector */}
        <div className="lg:col-span-5">
          <OsPanel
            title="REQUEST"
            badge={selectedRequest ? "INSPECTING" : "NONE SELECTED"}
            badgeTone={selectedRequest ? "warn" : "muted"}
            className="min-h-[280px]"
          >
            {selectedRequest ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{selectedRequest.title}</span>
                  <StatusPill label={selectedRequest.agent_slug} tone="warn" />
                </div>
                <div
                  className="border p-2.5"
                  style={{
                    borderColor: "rgb(var(--os-border-rgb) / 0.2)",
                    backgroundColor: "var(--os-bg-canvas)",
                  }}
                >
                  <div
                    className="aether-mono mb-1 text-[9.5px]"
                    style={{ color: "var(--os-text-muted)" }}
                  >
                    OPERATOR PROMPT
                  </div>
                  <p>{selectedRequest.input_prompt}</p>
                </div>
                <CognitivePlanTraceCard steps={selectedRequest.plan_steps} />
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDecide(selectedRequest.id, false)}
                    className="aether-mono inline-flex items-center gap-1 border px-3 py-1.5 text-xs"
                    style={{
                      borderColor: "rgb(var(--os-crit-rgb) / 0.5)",
                      color: "rgb(var(--os-crit-rgb))",
                    }}
                  >
                    <XCircle className="h-3.5 w-3.5" /> DENY
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDecide(selectedRequest.id, true)}
                    className="aether-mono inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold"
                    style={{
                      backgroundColor: "rgb(var(--os-accent-rgb))",
                      color: "var(--os-on-accent, #02060b)",
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> APPROVE & EXECUTE
                  </button>
                </div>
              </div>
            ) : (
              <OsEmptyState
                title="NO REQUEST SELECTED"
                detail="Pick a request from the queue to inspect proposed plan steps and required permissions."
              />
            )}
          </OsPanel>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Bottom-Left Decisions + 24h Histogram */}
        <div className="lg:col-span-6">
          <OsPanel title="DECISIONS" badge="TODAY">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="grid grid-cols-2 gap-3 sm:col-span-5">
                <div>
                  <div
                    className="aether-mono text-[9.5px]"
                    style={{ color: "var(--os-text-muted)" }}
                  >
                    APPROVED TODAY
                  </div>
                  <div
                    className="text-2xl font-bold"
                    style={{ color: "rgb(var(--os-accent-rgb))" }}
                  >
                    {data?.counts.approved_today ?? 0}
                  </div>
                </div>
                <div>
                  <div
                    className="aether-mono text-[9.5px]"
                    style={{ color: "var(--os-text-muted)" }}
                  >
                    DENIED
                  </div>
                  <div className="text-2xl font-bold">
                    {data?.counts.denied_today ?? 0}
                  </div>
                </div>
                <div>
                  <div
                    className="aether-mono text-[9.5px]"
                    style={{ color: "var(--os-text-muted)" }}
                  >
                    AVG WAIT
                  </div>
                  <div className="text-2xl font-bold">
                    {data?.counts.avg_wait_minutes !== null &&
                    data?.counts.avg_wait_minutes !== undefined
                      ? `${data.counts.avg_wait_minutes}m`
                      : "N/A"}
                  </div>
                </div>
                <div>
                  <div
                    className="aether-mono text-[9.5px]"
                    style={{ color: "var(--os-text-muted)" }}
                  >
                    AUTO-APPROVED
                  </div>
                  <div className="text-2xl font-bold">
                    {data?.counts.auto_approved ?? 0}
                  </div>
                </div>
              </div>
              <div className="sm:col-span-7">
                <div
                  className="aether-mono mb-2 text-[9.5px]"
                  style={{ color: "var(--os-text-muted)" }}
                >
                  DECISIONS BY HOUR
                </div>
                <OsBarChart
                  data={barData}
                  height={110}
                  xTickStep={6}
                  ariaLabel="Decisions by hour"
                />
              </div>
            </div>
          </OsPanel>
        </div>

        {/* Bottom-Right Auto-Approve Policy Rules */}
        <div className="lg:col-span-6">
          <OsPanel
            title="AUTO-APPROVE RULES"
            badge={`${(data?.rules ?? []).filter((r) => r.enabled).length} AUTO`}
          >
            <div className="space-y-2 text-xs">
              {(data?.rules ?? []).map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between gap-2 border-b pb-2"
                  style={{ borderColor: "rgb(var(--os-border-rgb) / 0.14)" }}
                >
                  <span style={{ color: "var(--os-text-primary)" }}>
                    {rule.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleRule(rule.id)}
                    aria-pressed={rule.enabled}
                    className="aether-mono aether-os-focus border px-2.5 py-0.5 text-[10px]"
                    style={{
                      borderColor: rule.enabled
                        ? "rgb(var(--os-accent-rgb))"
                        : "rgb(var(--os-border-rgb) / 0.25)",
                      color: rule.enabled
                        ? "rgb(var(--os-accent-rgb))"
                        : "var(--os-text-muted)",
                    }}
                  >
                    {rule.enabled ? "AUTO" : "ASK"}
                  </button>
                </div>
              ))}
              <form onSubmit={addRule} className="flex gap-2 pt-2">
                <input
                  value={newRuleLabel}
                  onChange={(e) => setNewRuleLabel(e.target.value)}
                  placeholder="Add low-risk policy rule..."
                  className="aether-mono min-w-0 flex-1 border bg-transparent px-2.5 py-1.5 text-xs outline-none"
                  style={{ borderColor: "rgb(var(--os-border-rgb) / 0.25)" }}
                />
                <button
                  type="submit"
                  className="aether-mono inline-flex items-center gap-1 border px-3 py-1.5 text-[10px]"
                  style={{
                    borderColor: "rgb(var(--os-accent-rgb) / 0.5)",
                    color: "rgb(var(--os-accent-rgb))",
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> ADD
                </button>
              </form>
            </div>
          </OsPanel>
        </div>
      </div>
    </div>
  );
}
