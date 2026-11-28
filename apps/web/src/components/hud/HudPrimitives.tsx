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
  { label: string; badgeClass: string; Icon: typeof CheckCircle2 }
> = {
  connected: {
    label: "CONNECTED",
    badgeClass: "border-[#23D99A]/50 bg-[#23D99A]/15 text-[#23D99A]",
    Icon: CheckCircle2,
  },
  checking: {
    label: "CHECKING",
    badgeClass: "border-[#00D9F5]/50 bg-[#168BFF]/20 text-[#00D9F5]",
    Icon: Loader2,
  },
  disconnected: {
    label: "DISCONNECTED",
    badgeClass: "border-[#FF515B]/50 bg-[#FF515B]/15 text-[#FF515B]",
    Icon: WifiOff,
  },
  authentication_failed: {
    label: "AUTH FAILED",
    badgeClass: "border-[#FF515B]/55 bg-[#FF515B]/15 text-[#FF515B]",
    Icon: ShieldAlert,
  },
  rate_limited: {
    label: "RATE LIMITED",
    badgeClass: "border-[#F3B34C]/55 bg-[#F3B34C]/15 text-[#F3B34C]",
    Icon: Clock,
  },
  quota_exhausted: {
    label: "QUOTA EXHAUSTED",
    badgeClass: "border-[#FF515B]/55 bg-[#FF515B]/15 text-[#FF515B]",
    Icon: AlertTriangle,
  },
  not_configured: {
    label: "NOT CONFIGURED",
    badgeClass: "border-[#263944] bg-[#090F16] text-[#8BA4B3]",
    Icon: XCircle,
  },
  unknown: {
    label: "UNVERIFIED",
    badgeClass: "border-[#F3B34C]/40 bg-[#101820] text-[#F3B34C]",
    Icon: HelpCircle,
  },
  simulated: {
    label: "SIMULATED",
    badgeClass: "border-[#F3B34C]/50 bg-[#F3B34C]/15 text-[#F3B34C]",
    Icon: AlertTriangle,
  },
  unavailable: {
    label: "UNAVAILABLE",
    badgeClass: "border-[#263944] bg-[#090F16] text-[#506471]",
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
      className={`font-mono-tech inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-medium uppercase ${meta.badgeClass}`}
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
  const textColor =
    accent === "success"
      ? "text-[#23D99A]"
      : accent === "warning"
        ? "text-[#F3B34C]"
        : accent === "critical"
          ? "text-[#FF515B]"
          : accent === "blue"
            ? "text-[#168BFF]"
            : "text-[#00D9F5]";
  return (
    <div className="rounded-[2px] border border-[#263944] bg-[#101820]/90 px-3 py-2">
      <div className="font-mono-tech text-[9.5px] tracking-wider text-[#8BA4B3] uppercase">{label}</div>
      <div className={`font-hud mt-0.5 text-lg font-bold ${textColor}`}>{value}</div>
      {sublabel && <div className="font-mono-tech text-[9.5px] text-[#506471]">{sublabel}</div>}
    </div>
  );
}

export function LoadingState({ message = "Loading telemetry stream..." }: { message?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="font-mono-tech flex items-center justify-center gap-2 rounded-[2px] border border-[#263944] bg-[#090F16]/80 p-6 text-xs text-[#00D9F5]"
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
      className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#FF515B]/50 bg-[#FF515B]/10 p-3 text-xs text-[#FF8A91]"
    >
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="font-mono-tech">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="font-mono-tech inline-flex items-center gap-1 rounded-[2px] border border-[#FF515B]/60 px-2 py-1 text-[10px] text-white hover:bg-[#FF515B]/20"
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
    <div className="flex flex-col items-center justify-center rounded-[2px] border border-dashed border-[#263944] bg-[#090F16]/60 p-6 text-center">
      <div className="font-hud text-xs font-semibold tracking-wider text-[#EAF7FC] uppercase">{title}</div>
      <p className="font-mono-tech mt-1 max-w-md text-[11px] text-[#8BA4B3]">{description}</p>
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
    <div className={`hud-elevated hud-chamfer pointer-events-auto px-3 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.8)] ${className}`}>
      {children}
    </div>
  );
}
