import type React from "react";

export type OsBadgeTone = "accent" | "ok" | "warn" | "crit" | "muted";

export function StatusPill({
  label,
  tone = "accent",
}: {
  label: string;
  tone?: OsBadgeTone;
}) {
  const toneStyle: Record<OsBadgeTone, React.CSSProperties> = {
    accent: {
      color: "rgb(var(--os-accent-rgb))",
      borderColor: "rgb(var(--os-accent-rgb) / 0.4)",
      backgroundColor: "rgb(var(--os-accent-rgb) / 0.08)",
    },
    ok: {
      color: "rgb(var(--os-ok-rgb))",
      borderColor: "rgb(var(--os-ok-rgb) / 0.45)",
      backgroundColor: "rgb(var(--os-ok-rgb) / 0.1)",
    },
    warn: {
      color: "rgb(var(--os-warn-rgb))",
      borderColor: "rgb(var(--os-warn-rgb) / 0.45)",
      backgroundColor: "rgb(var(--os-warn-rgb) / 0.1)",
    },
    crit: {
      color: "rgb(var(--os-crit-rgb))",
      borderColor: "rgb(var(--os-crit-rgb) / 0.45)",
      backgroundColor: "rgb(var(--os-crit-rgb) / 0.1)",
    },
    muted: {
      color: "var(--os-text-secondary)",
      borderColor: "rgb(var(--os-border-rgb) / 0.25)",
      backgroundColor: "transparent",
    },
  };

  return (
    <span
      className="aether-mono inline-flex shrink-0 items-center border px-1.5 py-0.5 text-[10px] font-medium tracking-wider uppercase"
      style={toneStyle[tone]}
    >
      {label}
    </span>
  );
}

export function OsPanel({
  title,
  badge,
  badgeTone = "accent",
  rightSlot,
  children,
  className = "",
}: {
  title: string;
  badge?: string;
  badgeTone?: OsBadgeTone;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`aether-os-panel flex flex-col p-3.5 ${className}`}>
      <header
        className="mb-3 flex items-center justify-between gap-2 pb-2"
        style={{ borderBottom: "1px solid rgb(var(--os-border-rgb) / 0.16)" }}
      >
        <h2
          className="aether-mono text-[11px] font-semibold tracking-[0.16em] uppercase"
          style={{ color: "var(--os-text-secondary)" }}
        >
          {title}
        </h2>
        <div className="flex items-center gap-2">
          {rightSlot}
          {badge && <StatusPill label={badge} tone={badgeTone} />}
        </div>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

export function SegmentedMeter({
  value,
  max = 100,
  segments = 24,
  warnAt = 75,
  label,
}: {
  value: number | null;
  max?: number;
  segments?: number;
  warnAt?: number;
  label?: string;
}) {
  const pct = value === null || max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  const filled = Math.round((pct / 100) * segments);
  const thresholdIndex = Math.round((warnAt / 100) * segments);

  return (
    <div
      className="flex items-center gap-1"
      role="progressbar"
      aria-label={label || "Meter"}
      aria-valuenow={value ?? 0}
      aria-valuemin={0}
      aria-valuemax={max}
    >
      {Array.from({ length: segments }).map((_, i) => {
        const isFilled = i < filled;
        const isWarnZone = i === thresholdIndex;
        let bg = "rgb(var(--os-border-rgb) / 0.14)";
        if (isFilled) {
          bg = pct >= 90 ? "rgb(var(--os-crit-rgb))" : pct >= warnAt ? "rgb(var(--os-warn-rgb))" : "rgb(var(--os-accent-rgb))";
        } else if (isWarnZone) {
          bg = "rgb(var(--os-warn-rgb) / 0.45)";
        }
        return <span key={i} className="h-2.5 flex-1 rounded-[1px]" style={{ backgroundColor: bg }} />;
      })}
    </div>
  );
}

export function OsEmptyState({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex h-full min-h-[120px] flex-col items-center justify-center p-4 text-center">
      <div
        className="aether-mono text-xs font-semibold tracking-widest uppercase"
        style={{ color: "rgb(var(--os-accent-rgb))" }}
      >
        {title}
      </div>
      <p className="mt-1.5 max-w-md text-xs" style={{ color: "var(--os-text-secondary)" }}>
        {detail}
      </p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
