/* Adapted MIT-licensed patterns from flohoeller/affectui into AETHER OS token primitives */
import { CheckCircle2, Cpu, ShieldAlert, Wrench, XCircle } from "lucide-react";
import { StatusPill } from "./OsPrimitives";

export function ToolCallCard({
  toolName,
  agentSlug,
  status,
  latencyMs,
  summary,
}: {
  toolName: string;
  agentSlug: string;
  status: string;
  latencyMs?: number;
  summary?: string;
}) {
  const tone =
    status === "completed" || status === "succeeded"
      ? "ok"
      : status === "failed" || status === "rejected"
        ? "crit"
        : "warn";

  return (
    <div
      className="border p-2.5 text-xs"
      style={{
        borderColor: "rgb(var(--os-border-rgb) / 0.22)",
        backgroundColor: "var(--os-bg-canvas)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="aether-mono inline-flex items-center gap-1.5 text-[11px] font-semibold">
          <Wrench className="h-3.5 w-3.5" style={{ color: "rgb(var(--os-accent-rgb))" }} />
          {toolName}
        </span>
        <StatusPill label={status} tone={tone} />
      </div>
      <div className="aether-mono mt-1 flex items-center justify-between text-[10px]" style={{ color: "var(--os-text-muted)" }}>
        <span>AGENT: {agentSlug}</span>
        {typeof latencyMs === "number" && <span>{Math.round(latencyMs)}ms</span>}
      </div>
      {summary && (
        <p className="mt-1.5 text-[11.5px] leading-snug" style={{ color: "var(--os-text-secondary)" }}>
          {summary}
        </p>
      )}
    </div>
  );
}

export function ApprovalDecisionCard({
  id,
  agentLabel,
  title,
  timestamp,
  busy = false,
  onApprove,
  onDeny,
  onInspect,
}: {
  id: string;
  agentLabel: string;
  title: string;
  timestamp: string;
  busy?: boolean;
  onApprove: (id: string) => void;
  onDeny: (id: string) => void;
  onInspect?: (id: string) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border px-3 py-2 text-xs"
      style={{
        borderColor: "rgb(var(--os-border-rgb) / 0.2)",
        backgroundColor: "var(--os-bg-canvas)",
      }}
    >
      <button
        type="button"
        onClick={() => onInspect?.(id)}
        className="aether-os-focus flex min-w-0 flex-1 items-center gap-2.5 text-left"
      >
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" style={{ color: "rgb(var(--os-warn-rgb))" }} />
        <span
          className="aether-mono shrink-0 border px-1.5 py-0.5 text-[9.5px] uppercase"
          style={{
            borderColor: "rgb(var(--os-warn-rgb) / 0.45)",
            color: "rgb(var(--os-warn-rgb))",
          }}
        >
          {agentLabel}
        </span>
        <span className="truncate font-medium" style={{ color: "var(--os-text-primary)" }}>
          {title}
        </span>
        <span className="aether-mono hidden shrink-0 text-[10px] sm:inline" style={{ color: "var(--os-text-muted)" }}>
          {new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </span>
      </button>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => onDeny(id)}
          className="aether-mono aether-os-focus inline-flex min-h-[32px] items-center gap-1 border px-2.5 py-1 text-[10px] uppercase disabled:opacity-50"
          style={{
            borderColor: "rgb(var(--os-border-rgb) / 0.32)",
            color: "var(--os-text-secondary)",
          }}
        >
          <XCircle className="h-3 w-3" /> DENY
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onApprove(id)}
          className="aether-mono aether-os-focus inline-flex min-h-[32px] items-center gap-1 px-2.5 py-1 text-[10px] font-bold uppercase disabled:opacity-50"
          style={{
            backgroundColor: "rgb(var(--os-accent-rgb))",
            color: "var(--os-on-accent, #02060b)",
          }}
        >
          <CheckCircle2 className="h-3 w-3" /> APPROVE
        </button>
      </div>
    </div>
  );
}

export function CognitivePlanTraceCard({
  steps,
  provider,
  model,
}: {
  steps: Array<{ step?: string; summary?: string; status?: string }>;
  provider?: string;
  model?: string;
}) {
  if (!steps || steps.length === 0) return null;
  return (
    <div
      className="mt-2 border p-2.5 text-[11px]"
      style={{
        borderColor: "rgb(var(--os-accent-rgb) / 0.22)",
        backgroundColor: "rgb(var(--os-accent-rgb) / 0.04)",
      }}
    >
      <div className="aether-mono mb-1.5 flex items-center justify-between text-[10px]" style={{ color: "rgb(var(--os-accent-rgb))" }}>
        <span className="inline-flex items-center gap-1">
          <Cpu className="h-3 w-3" /> COGNITIVE EXECUTION PLAN
        </span>
        {(provider || model) && <span>{provider}/{model}</span>}
      </div>
      <ol className="space-y-1">
        {steps.map((s, idx) => (
          <li key={idx} className="flex items-start gap-2">
            <span className="aether-mono text-[10px]" style={{ color: "var(--os-text-muted)" }}>
              0{idx + 1}
            </span>
            <span style={{ color: "var(--os-text-secondary)" }}>
              {s.step || s.summary || "Execution step"}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
