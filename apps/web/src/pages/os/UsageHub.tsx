import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { RefreshCw, Sliders } from "lucide-react";
import { OsBarChart } from "../../components/os/OsCharts";
import { OsDataTable } from "../../components/os/OsDataTable";
import type { OsTableFeatures } from "../../components/os/osTableFeatures";
import {
  OsPanel,
  SegmentedMeter,
  StatusPill,
} from "../../components/os/OsPrimitives";
import {
  cognitiveOsApi,
  type UsageSummaryResponse,
} from "../../services/cognitiveOsApi";
import type { ModuleId } from "../../types/aether";

type AgentCostRow = UsageSummaryResponse["by_agent"][number];

export function UsageHub({
  onNavigate,
  onLockedError,
}: {
  onNavigate: (mod: ModuleId) => void;
  onLockedError: (r: string) => void;
}) {
  const [usage, setUsage] = useState<UsageSummaryResponse | null>(null);
  const [budgetLimit, setBudgetLimit] = useState("120");
  const [alertPct, setAlertPct] = useState("80");
  const [savingBudget, setSavingBudget] = useState(false);

  const load = useCallback(async () => {
    const res = await cognitiveOsApi.getUsageSummary(onLockedError);
    setUsage(res);
    setBudgetLimit(String(res.budget.monthly_limit_usd));
    setAlertPct(String(res.budget.alert_threshold_pct));
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
  }, [load]);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Number(budgetLimit);
    const alert = Number(alertPct);
    if (!Number.isFinite(limit) || limit < 1) return;
    setSavingBudget(true);
    try {
      await cognitiveOsApi.updateBudget(
        limit,
        Number.isFinite(alert) ? alert : 80,
        onLockedError,
      );
      await load();
    } finally {
      setSavingBudget(false);
    }
  };

  const dailyBars = useMemo(() => {
    return (usage?.daily_14d ?? []).map((d, idx, arr) => {
      const entries = Object.entries(d.by_provider);
      return {
        label: idx === arr.length - 1 ? "TODAY" : d.date.slice(8),
        segments:
          entries.length > 0
            ? entries.map(([prov, val], i) => ({
                key: prov,
                value: val,
                opacity: Math.max(0.35, 1 - i * 0.25),
              }))
            : [{ key: "none", value: 0 }],
        highlight: idx === arr.length - 1 && d.total_usd > 0,
      };
    });
  }, [usage]);

  const columns: ColumnDef<OsTableFeatures, AgentCostRow, unknown>[] = useMemo(
    () => [
      {
        accessorKey: "agent_slug",
        header: "AGENT",
        cell: (info) => (
          <span style={{ color: "rgb(var(--os-accent-rgb))" }}>
            {String(info.getValue()).replace("_agent", "").toUpperCase()}
          </span>
        ),
      },
      { accessorKey: "tokens_in", header: "TOKENS IN" },
      { accessorKey: "tokens_out", header: "TOKENS OUT" },
      {
        accessorKey: "cost_usd",
        header: "COST",
        cell: (info) => `$${Number(info.getValue()).toFixed(4)}`,
      },
      { accessorKey: "responses", header: "CALLS" },
      {
        accessorKey: "per_response_usd",
        header: "PER CALL",
        cell: (info) => `$${Number(info.getValue()).toFixed(4)}`,
      },
    ],
    [],
  );

  const spent = usage?.budget.spent_month_usd ?? 0;
  const limit = usage?.budget.monthly_limit_usd ?? 120;
  const spentPct = limit > 0 ? Math.round((spent / limit) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Top SPEND KPI Strip (Screenshot 05) */}
      <OsPanel
        title="SPEND & ARBITRATION"
        badge="USD"
        rightSlot={
          <button
            type="button"
            onClick={() => onNavigate("ai-models")}
            className="aether-mono inline-flex items-center gap-1 border px-2 py-0.5 text-[10px]"
            style={{
              borderColor: "rgb(var(--os-accent-rgb) / 0.45)",
              color: "rgb(var(--os-accent-rgb))",
            }}
          >
            <Sliders className="h-3 w-3" /> MODEL ARBITRATION
          </button>
        }
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <div
              className="aether-mono text-[10px]"
              style={{ color: "var(--os-text-muted)" }}
            >
              TODAY
            </div>
            <div className="text-3xl font-bold">
              ${usage?.totals.today_usd.toFixed(4) ?? "0.0000"}
            </div>
          </div>
          <div>
            <div
              className="aether-mono text-[10px]"
              style={{ color: "var(--os-text-muted)" }}
            >
              LAST 7 DAYS
            </div>
            <div className="text-3xl font-bold">
              ${usage?.totals.last_7_days_usd.toFixed(4) ?? "0.0000"}
            </div>
          </div>
          <div>
            <div
              className="aether-mono text-[10px]"
              style={{ color: "var(--os-text-muted)" }}
            >
              THIS MONTH
            </div>
            <div className="text-3xl font-bold">
              ${usage?.totals.this_month_usd.toFixed(4) ?? "0.0000"}
            </div>
          </div>
          <div>
            <div
              className="aether-mono text-[10px]"
              style={{ color: "var(--os-text-muted)" }}
            >
              ON PACE FOR
            </div>
            <div className="text-3xl font-bold">
              ${usage?.totals.projected_month_usd.toFixed(2) ?? "0.00"}
            </div>
          </div>
        </div>
      </OsPanel>

      {/* Mid 2-Column Charts + Quota Gate */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <OsPanel
            title="DAILY COST BY MODEL"
            badge="LAST 14 DAYS"
            rightSlot={
              <button
                type="button"
                onClick={() => load()}
                aria-label="Refresh usage analytics"
              >
                <RefreshCw
                  className="h-3.5 w-3.5"
                  style={{ color: "rgb(var(--os-accent-rgb))" }}
                />
              </button>
            }
          >
            <OsBarChart
              data={dailyBars}
              height={165}
              valuePrefix="$"
              xTickStep={1}
              ariaLabel="14 day cost breakdown"
            />
          </OsPanel>
        </div>

        <div className="lg:col-span-5">
          <OsPanel
            title="GATEWAY & QUOTA WINDOWS"
            badge={
              usage?.external_quota_limits.status.toUpperCase() ?? "UNAVAILABLE"
            }
            badgeTone="warn"
          >
            <div className="space-y-3 text-xs">
              <div
                className="border p-2.5"
                style={{
                  borderColor: "rgb(var(--os-warn-rgb) / 0.35)",
                  backgroundColor: "rgb(var(--os-warn-rgb) / 0.08)",
                }}
              >
                <div
                  className="aether-mono text-[10px] font-bold"
                  style={{ color: "rgb(var(--os-warn-rgb))" }}
                >
                  EXTERNAL QUOTA WINDOWS UNAVAILABLE
                </div>
                <p
                  className="mt-1 text-[11px]"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  {usage?.external_quota_limits.reason ??
                    "External provider 5h/weekly quota windows are not exposed."}
                </p>
              </div>

              <div className="space-y-2">
                <div className="aether-mono flex justify-between text-[10.5px]">
                  <span>GATEWAY REQUESTS LOGGED</span>
                  <span>{usage?.gateway.totals.requests ?? 0}</span>
                </div>
                <div className="aether-mono flex justify-between text-[10.5px]">
                  <span>GATEWAY ERRORS / FALLBACKS</span>
                  <span>
                    {usage?.gateway.totals.errors ?? 0} ERR ·{" "}
                    {usage?.gateway.totals.fallbacks ?? 0} FBK
                  </span>
                </div>
              </div>
            </div>
          </OsPanel>
        </div>
      </div>

      {/* Bottom 2-Column Sortable Table + Editable Monthly Budget */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <OsPanel
            title="COST BY AGENT"
            badge={`${usage?.by_agent.length ?? 0} ACTIVE`}
          >
            <OsDataTable
              data={usage?.by_agent ?? []}
              columns={columns}
              emptyLabel="No assistant model responses billed yet."
            />
          </OsPanel>
        </div>

        <div className="lg:col-span-5">
          <OsPanel
            title="MONTHLY BUDGET"
            badge={
              spentPct >= (usage?.budget.alert_threshold_pct ?? 80)
                ? "THRESHOLD ALERT"
                : "ON PACE"
            }
            badgeTone={
              spentPct >= (usage?.budget.alert_threshold_pct ?? 80)
                ? "warn"
                : "ok"
            }
          >
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-3xl font-bold">
                    ${spent.toFixed(2)}
                  </span>
                  <span
                    className="aether-mono ml-2 text-xs"
                    style={{ color: "var(--os-text-muted)" }}
                  >
                    of ${limit.toFixed(0)} ({spentPct}%)
                  </span>
                </div>
                <StatusPill label={`ALERT AT ${alertPct}%`} tone="warn" />
              </div>

              <SegmentedMeter
                value={spent}
                max={limit}
                warnAt={Number(alertPct) || 80}
                segments={26}
                label="Monthly budget progress"
              />

              <form
                onSubmit={handleSaveBudget}
                className="grid grid-cols-3 gap-2 pt-2 text-xs"
              >
                <label className="aether-mono text-[10px]">
                  LIMIT (USD)
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={budgetLimit}
                    onChange={(e) => setBudgetLimit(e.target.value)}
                    className="mt-1 w-full border bg-transparent px-2 py-1 text-xs outline-none"
                    style={{ borderColor: "rgb(var(--os-border-rgb) / 0.3)" }}
                  />
                </label>
                <label className="aether-mono text-[10px]">
                  ALERT (%)
                  <input
                    type="number"
                    min="10"
                    max="100"
                    value={alertPct}
                    onChange={(e) => setAlertPct(e.target.value)}
                    className="mt-1 w-full border bg-transparent px-2 py-1 text-xs outline-none"
                    style={{ borderColor: "rgb(var(--os-border-rgb) / 0.3)" }}
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={savingBudget}
                    className="aether-mono w-full py-1.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: "rgb(var(--os-accent-rgb))",
                      color: "var(--os-on-accent, #02060b)",
                    }}
                  >
                    {savingBudget ? "SAVING..." : "SAVE"}
                  </button>
                </div>
              </form>
            </div>
          </OsPanel>
        </div>
      </div>
    </div>
  );
}
