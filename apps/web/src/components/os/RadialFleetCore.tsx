import type { CoreVisualState } from "../../types/aether";

export function RadialFleetCore({
  activeAgents,
  totalAgents,
  pendingApprovals,
  runningTasks,
  coreState,
  onClick,
}: {
  activeAgents: number;
  totalAgents: number;
  pendingApprovals: number;
  runningTasks: number;
  coreState: CoreVisualState;
  onClick?: () => void;
}) {
  const ticks = 36;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Cognitive fleet dial: ${activeAgents} of ${totalAgents} specialists ready, ${pendingApprovals} pending approvals`}
      className="aether-os-focus group relative flex h-60 w-60 items-center justify-center rounded-full select-none sm:h-64 sm:w-64"
    >
      <svg viewBox="0 0 260 260" className="h-full w-full overflow-visible">
        {/* Outer rotating segmented ring */}
        <g className="aether-spin-slow" style={{ transformOrigin: "130px 130px" }}>
          <circle
            cx="130"
            cy="130"
            r="122"
            fill="none"
            stroke="rgb(var(--os-accent-rgb) / 0.24)"
            strokeWidth="1"
            strokeDasharray="6 6"
          />
          {Array.from({ length: 6 }).map((_, idx) => {
            const start = idx * 60 + 8;
            const end = idx * 60 + 42;
            const a1 = (start * Math.PI) / 180;
            const a2 = (end * Math.PI) / 180;
            const r = 104;
            const x1 = 130 + r * Math.cos(a1);
            const y1 = 130 + r * Math.sin(a1);
            const x2 = 130 + r * Math.cos(a2);
            const y2 = 130 + r * Math.sin(a2);
            return (
              <path
                key={idx}
                d={`M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`}
                fill="none"
                stroke={idx === 4 && pendingApprovals > 0 ? "rgb(var(--os-warn-rgb))" : "rgb(var(--os-accent-rgb) / 0.8)"}
                strokeWidth="7"
              />
            );
          })}
        </g>

        {/* Inner counter-rotating tick ring */}
        <g className="aether-spin-rev" style={{ transformOrigin: "130px 130px" }}>
          {Array.from({ length: ticks }).map((_, i) => {
            const angle = (i / ticks) * Math.PI * 2;
            const inner = i % 3 === 0 ? 74 : 79;
            const outer = 86;
            const x1 = 130 + inner * Math.cos(angle);
            const y1 = 130 + inner * Math.sin(angle);
            const x2 = 130 + outer * Math.cos(angle);
            const y2 = 130 + outer * Math.sin(angle);
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={i < Math.max(4, runningTasks * 4) ? "rgb(var(--os-accent-rgb) / 0.9)" : "rgb(var(--os-border-rgb) / 0.22)"}
                strokeWidth={i % 3 === 0 ? 1.8 : 1}
              />
            );
          })}
        </g>

        <circle
          cx="130"
          cy="130"
          r="66"
          fill="var(--os-bg-surface)"
          stroke="rgb(var(--os-accent-rgb) / 0.55)"
          strokeWidth="1.5"
        />
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="aether-mono text-[9.5px] tracking-[0.22em]" style={{ color: "var(--os-text-muted)" }}>
          FLEET LOAD · {coreState}
        </span>
        <span className="text-3xl font-bold tracking-tight" style={{ color: "var(--os-text-primary)" }}>
          {activeAgents}/{totalAgents || 5}
        </span>
        <span
          className="aether-mono mt-1 text-[9.5px] tracking-wider"
          style={{
            color: pendingApprovals > 0 ? "rgb(var(--os-warn-rgb))" : "rgb(var(--os-accent-rgb))",
          }}
        >
          {pendingApprovals > 0 ? `${pendingApprovals} NEED YOU` : `${runningTasks} RUNNING`}
        </span>
      </div>
    </button>
  );
}
