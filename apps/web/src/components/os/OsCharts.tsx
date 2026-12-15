import { useMemo } from "react";

export function OsSparkline({
  values,
  height = 56,
  filled = false,
  ariaLabel = "Trend sparkline",
}: {
  values: number[];
  height?: number;
  filled?: boolean;
  ariaLabel?: string;
}) {
  const safeVals = values.length > 1 ? values : [0, values[0] ?? 0];
  const min = Math.min(...safeVals);
  const max = Math.max(...safeVals);
  const span = max - min || 1;
  const w = 240;
  const pad = 4;

  const points = safeVals.map((v, i) => {
    const x = (i / Math.max(1, safeVals.length - 1)) * w;
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const polyline = points.join(" ");
  const area = `0,${height} ${polyline} ${w},${height}`;

  return (
    <svg
      viewBox={`0 0 ${w} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      role="img"
      aria-label={ariaLabel}
    >
      {filled && (
        <polygon points={area} fill="rgb(var(--os-accent-rgb) / 0.14)" stroke="none" />
      )}
      <polyline
        fill="none"
        stroke="rgb(var(--os-accent-rgb))"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={polyline}
      />
    </svg>
  );
}

export interface BarDatum {
  label: string;
  segments: Array<{ key: string; value: number; opacity?: number }>;
  highlight?: boolean;
}

export function OsBarChart({
  data,
  height = 140,
  ariaLabel = "Bar chart",
  valuePrefix = "",
  xTickStep = 1,
}: {
  data: BarDatum[];
  height?: number;
  ariaLabel?: string;
  valuePrefix?: string;
  xTickStep?: number;
}) {
  const maxVal = useMemo(() => {
    const peak = Math.max(
      0,
      ...data.map((d) => d.segments.reduce((acc, s) => acc + Math.max(0, s.value), 0))
    );
    return peak > 0 ? peak : 1;
  }, [data]);

  return (
    <div className="space-y-2" role="region" aria-label={ariaLabel}>
      <div className="flex items-end gap-1" style={{ height }}>
        {data.map((bar, idx) => {
          const total = bar.segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
          return (
            <div
              key={`${bar.label}-${idx}`}
              className="group relative flex h-full min-w-0 flex-1 flex-col justify-end"
              title={`${bar.label}: ${valuePrefix}${total}`}
            >
              <div className="flex w-full flex-col-reverse gap-[1px]">
                {bar.segments.map((seg, sIdx) => {
                  const pct = Math.max(0, Math.min(100, (seg.value / maxVal) * 100));
                  const op = seg.opacity ?? Math.max(0.32, 1 - sIdx * 0.28);
                  return (
                    <div
                      key={seg.key}
                      style={{
                        height: `${Math.max(seg.value > 0 ? 3 : 2, Math.round((pct / 100) * (height - 16)))}px`,
                        backgroundColor:
                          seg.value === 0
                            ? "rgb(var(--os-border-rgb) / 0.12)"
                            : bar.highlight
                              ? "rgb(var(--os-accent-rgb))"
                              : `rgb(var(--os-accent-rgb) / ${op})`,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="aether-mono flex justify-between text-[9.5px]" style={{ color: "var(--os-text-muted)" }}>
        {data.map((bar, idx) =>
          idx % xTickStep === 0 || idx === data.length - 1 ? (
            <span key={idx} className="truncate">
              {bar.label}
            </span>
          ) : (
            <span key={idx} />
          )
        )}
      </div>
    </div>
  );
}

export interface SwimlaneRun {
  id: string;
  agentSlug: string;
  label: string;
  startHour: number;
  durationHours: number;
  status: string;
}

export function AgentSwimlaneChart({
  lanes,
  runs,
  selectedAgent,
  nowHour,
}: {
  lanes: Array<{ slug: string; label: string }>;
  runs: SwimlaneRun[];
  selectedAgent?: string | null;
  nowHour: number;
}) {
  const hours = [0, 3, 6, 9, 12, 15, 18, 21];
  const nowPct = Math.max(0, Math.min(100, (nowHour / 24) * 100));

  return (
    <div className="space-y-2">
      <div className="aether-mono ml-24 grid grid-cols-8 text-[10px]" style={{ color: "var(--os-text-muted)" }}>
        {hours.map((h) => (
          <span key={h}>{String(h).padStart(2, "0")}:00</span>
        ))}
      </div>
      <div className="relative space-y-2.5 pt-1">
        {/* NOW vertical line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 z-10 ml-24 w-[1.5px]"
          style={{
            left: `calc(${nowPct}% * 0.78)`,
            backgroundColor: "rgb(var(--os-accent-rgb))",
            boxShadow: "0 0 8px rgb(var(--os-accent-rgb) / 0.55)",
          }}
        />
        {lanes.map((lane) => {
          const laneRuns = runs.filter((r) => r.agentSlug === lane.slug);
          const isHighlighted = selectedAgent && selectedAgent === lane.slug;
          return (
            <div key={lane.slug} className="flex items-center gap-3">
              <span
                className="aether-mono w-21 shrink-0 truncate text-[10.5px] font-medium uppercase"
                style={{
                  color: isHighlighted ? "rgb(var(--os-accent-rgb))" : "var(--os-text-secondary)",
                }}
              >
                {lane.label}
              </span>
              <div
                className="relative h-6 flex-1"
                style={{
                  borderBottom: "1px solid rgb(var(--os-border-rgb) / 0.18)",
                  backgroundColor: isHighlighted ? "rgb(var(--os-accent-rgb) / 0.05)" : "transparent",
                }}
              >
                {laneRuns.map((run) => {
                  const leftPct = Math.max(0, Math.min(96, (run.startHour / 24) * 100));
                  const widthPct = Math.max(1.8, Math.min(100 - leftPct, (run.durationHours / 24) * 100));
                  const failed = run.status === "failed";
                  const wait = run.status === "awaiting_approval";
                  const colorVar = failed
                    ? "var(--os-crit-rgb)"
                    : wait
                      ? "var(--os-warn-rgb)"
                      : "var(--os-accent-rgb)";
                  return (
                    <div
                      key={run.id}
                      title={`${run.label} (${run.status})`}
                      className="absolute top-1 h-4 border"
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        backgroundColor: `rgb(${colorVar} / 0.35)`,
                        borderColor: `rgb(${colorVar})`,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
