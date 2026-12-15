import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  XCircle,
} from "lucide-react";

const STATE_META: Record<
  string,
  { label: string; style: React.CSSProperties; Icon: typeof CheckCircle2 }
> = {
  connected: {
    label: "CONNECTED",
    style: {
      borderColor: "rgb(var(--os-ok-rgb) / 0.5)",
      backgroundColor: "rgb(var(--os-ok-rgb) / 0.12)",
      color: "rgb(var(--os-ok-rgb))",
    },
    Icon: CheckCircle2,
  },
  checking: {
    label: "CHECKING",
    style: {
      borderColor: "rgb(var(--os-accent-rgb) / 0.5)",
      backgroundColor: "rgb(var(--os-accent-rgb) / 0.12)",
      color: "rgb(var(--os-accent-rgb))",
    },
    Icon: Loader2,
  },
  disconnected: {
    label: "DISCONNECTED",
    style: {
      borderColor: "rgb(var(--os-crit-rgb) / 0.5)",
      backgroundColor: "rgb(var(--os-crit-rgb) / 0.12)",
      color: "rgb(var(--os-crit-rgb))",
    },
    Icon: WifiOff,
  },
  authentication_failed: {
    label: "AUTH FAILED",
    style: {
      borderColor: "rgb(var(--os-crit-rgb) / 0.55)",
      backgroundColor: "rgb(var(--os-crit-rgb) / 0.14)",
      color: "rgb(var(--os-crit-rgb))",
    },
    Icon: ShieldAlert,
  },
  rate_limited: {
    label: "RATE LIMITED",
    style: {
      borderColor: "rgb(var(--os-warn-rgb) / 0.55)",
      backgroundColor: "rgb(var(--os-warn-rgb) / 0.14)",
      color: "rgb(var(--os-warn-rgb))",
    },
    Icon: Clock,
  },
  quota_exhausted: {
    label: "QUOTA EXHAUSTED",
    style: {
      borderColor: "rgb(var(--os-crit-rgb) / 0.55)",
      backgroundColor: "rgb(var(--os-crit-rgb) / 0.14)",
      color: "rgb(var(--os-crit-rgb))",
    },
    Icon: AlertTriangle,
  },
  not_configured: {
    label: "NOT CONFIGURED",
    style: {
      borderColor: "rgb(var(--os-border-rgb) / 0.28)",
      backgroundColor: "var(--os-bg-canvas)",
      color: "var(--os-text-secondary)",
    },
    Icon: XCircle,
  },
  unknown: {
    label: "UNVERIFIED",
    style: {
      borderColor: "rgb(var(--os-warn-rgb) / 0.45)",
      backgroundColor: "var(--os-bg-canvas)",
      color: "rgb(var(--os-warn-rgb))",
    },
    Icon: HelpCircle,
  },
  simulated: {
    label: "SIMULATED",
    style: {
      borderColor: "rgb(var(--os-warn-rgb) / 0.5)",
      backgroundColor: "rgb(var(--os-warn-rgb) / 0.12)",
      color: "rgb(var(--os-warn-rgb))",
    },
    Icon: AlertTriangle,
  },
  unavailable: {
    label: "UNAVAILABLE",
    style: {
      borderColor: "rgb(var(--os-border-rgb) / 0.25)",
      backgroundColor: "var(--os-bg-canvas)",
      color: "var(--os-text-muted)",
    },
    Icon: WifiOff,
  },
};

export function StatusIndicator({
  state,
  labelOverride,
}: {
  state: string;
  labelOverride?: string;
}) {
  const key = state.toLowerCase();
  const meta = STATE_META[key] ?? STATE_META.unknown;
  const Icon = meta.Icon;
  return (
    <span
      className="aether-mono inline-flex items-center gap-1 border px-1.5 py-0.5 text-[10px] font-medium uppercase"
      style={meta.style}
    >
      <Icon className={`h-3 w-3 shrink-0 ${key === "checking" ? "animate-spin" : ""}`} />
      <span>{labelOverride || meta.label}</span>
    </span>
  );
}

export function MetricWidget({
  label,
  value,
  sublabel,
  accent = "cyan",
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: "cyan" | "blue" | "success" | "warning" | "critical";
}) {
  const colorVar =
    accent === "success"
      ? "var(--os-ok-rgb)"
      : accent === "warning"
        ? "var(--os-warn-rgb)"
        : accent === "critical"
          ? "var(--os-crit-rgb)"
          : accent === "blue"
            ? "var(--os-accent-sec-rgb)"
            : "var(--os-accent-rgb)";
  return (
    <div className="aether-os-inset px-3 py-2">
      <div className="aether-mono text-[9.5px] tracking-wider uppercase" style={{ color: "var(--os-text-secondary)" }}>
        {label}
      </div>
      <div className="aether-mono mt-0.5 text-lg font-bold" style={{ color: `rgb(${colorVar})` }}>
        {value}
      </div>
      {sublabel && (
        <div className="aether-mono text-[9.5px]" style={{ color: "var(--os-text-muted)" }}>
          {sublabel}
        </div>
      )}
    </div>
  );
}

export function LoadingState({ message = "Loading telemetry stream..." }: { message?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="aether-mono aether-os-inset flex items-center justify-center gap-2 p-6 text-xs"
      style={{ color: "rgb(var(--os-accent-rgb))" }}
    >
      <Loader2 className="h-4 w-4 animate-spin" />
      <span>{message}</span>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="aether-os-alert-crit flex flex-wrap items-center justify-between gap-2 p-3 text-xs"
    >
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="aether-mono">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="aether-mono aether-os-btn-crit inline-flex items-center gap-1 px-2 py-1 text-[10px]"
        >
          <RefreshCw className="h-3 w-3" /> RETRY
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      className="aether-os-inset flex flex-col items-center justify-center border-dashed p-6 text-center"
    >
      <div className="aether-mono text-xs font-semibold tracking-wider uppercase" style={{ color: "var(--os-text-primary)" }}>
        {title}
      </div>
      <p className="aether-mono mt-1 max-w-md text-[11px]" style={{ color: "var(--os-text-secondary)" }}>
        {description}
      </p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ModuleContainer({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`mx-auto w-full max-w-[1640px] space-y-4 px-3 pt-2 pb-24 sm:px-4 ${className}`}>{children}</div>;
}

export function FloatingControl({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`aether-os-panel aether-os-panel-elevated pointer-events-auto px-3 py-2 ${className}`}>
      {children}
    </div>
  );
}
