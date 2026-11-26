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
    <div className="rounded border border-[#00E5FF]/25 bg-[#04070D]/90 p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {STEPS.map((step, idx) => {
          const reached = !isError && activeIdx >= idx;
          return (
            <div key={step} className="flex items-center gap-1.5">
              <span
                className={`font-mono-tech rounded px-1.5 py-0.5 text-[9px] uppercase ${
                  reached
                    ? "bg-[#00E5FF]/20 text-[#00E5FF] border border-[#00E5FF]/50"
                    : "bg-[#080F18] text-[#647D90] border border-[#00E5FF]/10"
                }`}
              >
                {step}
              </span>
              {idx < STEPS.length - 1 && <span className="text-[10px] text-[#4C687B]">→</span>}
            </div>
          );
        })}
        {isError && (
          <span className="font-mono-tech rounded border border-[#FF2A2A]/60 bg-[#FF2A2A]/15 px-2 py-0.5 text-[9px] text-[#FF8A8A]">
            {phase}
          </span>
        )}
      </div>
      {detail && <p className="font-mono-tech mt-1.5 text-[10px] text-[#8DA6B8]">{detail}</p>}
    </div>
  );
}
