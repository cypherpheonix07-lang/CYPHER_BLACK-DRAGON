import type { ActionLifecyclePhase } from "../../types/events";

const STEPS: ActionLifecyclePhase[] = [
  "REQUESTED",
  "AUTHORIZED",
  "EXECUTING",
  "ACKNOWLEDGED",
  "VERIFIED",
];

interface ActionLifecycleBarProps {
  phase: ActionLifecyclePhase;
  detail?: string;
}

export function ActionLifecycleBar({ phase, detail }: ActionLifecycleBarProps) {
  if (phase === "IDLE") return null;

  const isError =
    phase === "REJECTED" ||
    phase === "FAILED" ||
    phase === "TIMED_OUT" ||
    phase === "CANCELLED" ||
    phase === "PERMISSION_REQUIRED";

  const activeIdx = STEPS.indexOf(phase);

  return (
    <div className="aether-os-inset p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {STEPS.map((step, idx) => {
          const reached = !isError && activeIdx >= idx;
          return (
            <div key={step} className="flex items-center gap-1.5">
              <span
                className="aether-mono border px-1.5 py-0.5 text-[9px] uppercase"
                style={
                  reached
                    ? {
                        backgroundColor: "rgb(var(--os-accent-rgb) / 0.16)",
                        color: "rgb(var(--os-accent-rgb))",
                        borderColor: "rgb(var(--os-accent-rgb) / 0.5)",
                      }
                    : {
                        backgroundColor: "var(--os-bg-surface)",
                        color: "var(--os-text-muted)",
                        borderColor: "rgb(var(--os-border-rgb) / 0.18)",
                      }
                }
              >
                {step}
              </span>
              {idx < STEPS.length - 1 && (
                <span className="text-[10px]" style={{ color: "var(--os-text-muted)" }}>
                  →
                </span>
              )}
            </div>
          );
        })}
        {isError && (
          <span className="aether-mono aether-os-alert-crit px-2 py-0.5 text-[9px]">
            {phase}
          </span>
        )}
      </div>
      {detail && (
        <p className="aether-mono mt-1.5 text-[10px]" style={{ color: "var(--os-text-secondary)" }}>
          {detail}
        </p>
      )}
    </div>
  );
}
