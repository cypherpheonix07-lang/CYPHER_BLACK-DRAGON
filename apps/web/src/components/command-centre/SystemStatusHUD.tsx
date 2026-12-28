import { Activity, Bot, Cpu, Mic, Radio, RotateCcw, ShieldCheck, Workflow, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { CORE_STATE_PROFILES, type AetherCoreState } from "../../three/core/coreStates";
import type { WsConnectionStatus } from "../../services/realtime/connectionManager";
import type { ModuleId } from "../../types/aether";

interface SystemStatusHUDProps {
  coreState: AetherCoreState;
  audioLevel: number;
  activeModel: string;
  voiceStatus: string;
  voiceActive: boolean;
  wsStatus: WsConnectionStatus;
  runningTasks: number;
  pendingApprovals: number;
  activeAgents: number;
  totalAgents: number;
  onNavigate: (mod: ModuleId) => void;
  onReplayWelcome: () => void;
}

const SHORTCUTS: Array<{ id: ModuleId; label: string; icon: LucideIcon }> = [
  { id: "ai-assistant", label: "CHAT", icon: Zap },
  { id: "agents", label: "AGENTS", icon: Bot },
  { id: "memory", label: "MEMORY", icon: Cpu },
  { id: "schedules", label: "WORKFLOWS", icon: Workflow },
  { id: "security", label: "SECURITY", icon: ShieldCheck },
];

export function SystemStatusHUD({
  coreState,
  audioLevel,
  activeModel,
  voiceStatus,
  voiceActive,
  wsStatus,
  runningTasks,
  pendingApprovals,
  activeAgents,
  totalAgents,
  onNavigate,
  onReplayWelcome,
}: SystemStatusHUDProps) {
  const profile = CORE_STATE_PROFILES[coreState] ?? CORE_STATE_PROFILES.IDLE;
  const barCount = 24;

  const toneColor =
    profile.tone === "ok"
      ? "rgb(var(--os-ok-rgb))"
      : profile.tone === "warn"
        ? "rgb(var(--os-warn-rgb))"
        : profile.tone === "crit"
          ? "rgb(var(--os-crit-rgb))"
          : profile.tone === "muted"
            ? "var(--os-text-muted)"
            : "rgb(var(--os-accent-rgb))";

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
      {/* Top instrumentation strip inside core viewport */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <div className="aether-mono flex items-center gap-2 text-[9px] tracking-[0.2em]" style={{ color: "var(--os-text-muted)" }}>
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: toneColor,
                boxShadow: profile.state === "OFFLINE" ? "none" : `0 0 8px ${toneColor}`,
              }}
            />
            <span>CORE // {profile.label}</span>
          </div>
          <div className="aether-mono text-[10px] tracking-[0.08em]" style={{ color: "var(--os-text-secondary)" }}>
            {profile.sublabel}
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <div
            className="aether-mono hidden items-center gap-1.5 border px-2 py-1 text-[9px] tracking-[0.14em] sm:inline-flex"
            style={{
              borderColor: "rgb(var(--os-border-rgb) / 0.25)",
              backgroundColor: "rgb(3 6 10 / 0.75)",
              color: wsStatus === "connected" ? "rgb(var(--os-ok-rgb))" : "var(--os-text-secondary)",
            }}
          >
            <Radio className="h-3 w-3" />
            <span>{wsStatus.toUpperCase()}</span>
          </div>
          <button
            type="button"
            onClick={onReplayWelcome}
            title="Replay welcome sequence"
            aria-label="Replay welcome sequence"
            className="aether-mono aether-os-focus inline-flex items-center gap-1 border px-2 py-1 text-[9px] tracking-[0.14em] transition hover:opacity-100"
            style={{
              borderColor: "rgb(var(--os-border-rgb) / 0.28)",
              backgroundColor: "color-mix(in srgb, var(--os-bg-surface) 82%, transparent)",
              color: "var(--os-text-secondary)",
            }}
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">REPLAY INTRO</span>
          </button>
        </div>
      </div>

      {/* Middle left/right restrained radial readouts (desktop) */}
      <div className="hidden items-center justify-between px-1 xl:flex">
        <div className="aether-mono flex flex-col gap-2 text-[9px] tracking-[0.14em]" style={{ color: "var(--os-text-muted)" }}>
          <div>
            <div>MODEL</div>
            <div className="mt-0.5 max-w-[140px] truncate text-[10px]" style={{ color: "var(--os-text-primary)" }}>
              {activeModel}
            </div>
          </div>
          <div>
            <div>VOICE</div>
            <div className="mt-0.5 flex items-center gap-1 text-[10px]" style={{ color: voiceActive ? "rgb(var(--os-ok-rgb))" : "var(--os-text-secondary)" }}>
              <Mic className="h-3 w-3" />
              <span>{voiceStatus}</span>
            </div>
          </div>
        </div>

        <div className="aether-mono flex flex-col items-end gap-2 text-right text-[9px] tracking-[0.14em]" style={{ color: "var(--os-text-muted)" }}>
          <div>
            <div>SPECIALISTS</div>
            <div className="mt-0.5 text-[10px]" style={{ color: "var(--os-text-primary)" }}>
              {activeAgents} / {totalAgents} ACTIVE
            </div>
          </div>
          <div>
            <div>ACTIVITY</div>
            <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px]" style={{ color: pendingApprovals > 0 ? "rgb(var(--os-warn-rgb))" : "var(--os-text-secondary)" }}>
              <Activity className="h-3 w-3" />
              <span>{runningTasks} RUN · {pendingApprovals} WAIT</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom audio-reactive bar + contextual command shortcuts */}
      <div className="flex flex-col items-center gap-2.5">
        {(voiceActive || coreState === "LISTENING" || coreState === "SPEAKING") && (
          <div
            aria-label="Live audio waveform"
            className="flex h-6 items-end justify-center gap-[3px]"
          >
            {Array.from({ length: barCount }, (_, i) => {
              const centerDist = Math.abs(i - (barCount - 1) / 2) / (barCount / 2);
              const env = 1 - centerDist * 0.65;
              const h = Math.max(18, Math.min(100, Math.round((0.18 + audioLevel * 1.15 * env + Math.sin(i * 0.9) * 0.08) * 100)));
              return (
                <span
                  key={i}
                  className="w-[2px] transition-all duration-75"
                  style={{
                    height: `${h}%`,
                    backgroundColor: toneColor,
                    opacity: 0.45 + env * 0.55,
                  }}
                />
              );
            })}
          </div>
        )}

        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
          {SHORTCUTS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="aether-mono aether-os-focus inline-flex items-center gap-1.5 border px-2.5 py-1 text-[9px] tracking-[0.14em] transition hover:opacity-100"
                style={{
                  borderColor: "rgb(var(--os-border-rgb) / 0.28)",
                  backgroundColor: "color-mix(in srgb, var(--os-bg-surface) 84%, transparent)",
                  color: "var(--os-text-secondary)",
                }}
              >
                <Icon className="h-3 w-3" style={{ color: "rgb(var(--os-accent-rgb))" }} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
