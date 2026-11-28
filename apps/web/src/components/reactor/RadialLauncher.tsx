import {
  Activity,
  Bot,
  FolderKanban,
  GitBranch,
  KeyRound,
  Settings,
  Terminal,
  Wrench,
} from "lucide-react";
import type { ModuleId } from "../../types/aether";

const LAUNCHER_NODES: Array<{
  id: ModuleId;
  label: string;
  short: string;
  angleDeg: number;
  Icon: typeof Bot;
}> = [
  { id: "ai-assistant", label: "AI Assistant", short: "ASSISTANT", angleDeg: -90, Icon: Bot },
  { id: "ai-models", label: "AI Providers", short: "PROVIDERS", angleDeg: -45, Icon: KeyRound },
  { id: "api-testing-lab", label: "API Testing Lab", short: "API LAB", angleDeg: 0, Icon: Wrench },
  { id: "github-explorer", label: "GitHub Explorer", short: "GITHUB", angleDeg: 45, Icon: GitBranch },
  { id: "projects", label: "Project Workspace", short: "PROJECTS", angleDeg: 90, Icon: FolderKanban },
  { id: "automation", label: "Automation", short: "AUTOMATE", angleDeg: 135, Icon: Terminal },
  { id: "analytics", label: "System Monitor", short: "MONITOR", angleDeg: 180, Icon: Activity },
  { id: "settings", label: "Settings", short: "SETTINGS", angleDeg: 225, Icon: Settings },
];

export function RadialLauncher({
  open,
  activeModule,
  onSelect,
  onClose,
}: {
  open: boolean;
  activeModule: ModuleId;
  onSelect: (id: ModuleId) => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      role="menu"
      aria-label="Radial Application Launcher"
      className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
    >
      <div className="relative h-full w-full">
        {LAUNCHER_NODES.map(({ id, label, short, angleDeg, Icon }) => {
          const rad = (angleDeg * Math.PI) / 180;
          const xPct = 50 + Math.cos(rad) * 45;
          const yPct = 50 + Math.sin(rad) * 45;
          const isCurrent = activeModule === id;
          return (
            <button
              key={id}
              type="button"
              role="menuitem"
              title={label}
              aria-label={`Launch ${label}`}
              onClick={() => {
                onSelect(id);
                onClose();
              }}
              style={{ left: `${xPct}%`, top: `${yPct}%` }}
              className={`pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border px-2.5 py-2 shadow-[0_0_20px_rgba(0,217,245,0.28)] transition hover:scale-110 focus:ring-2 focus:ring-[#00D9F5] focus:outline-none ${
                isCurrent
                  ? "border-[#00D9F5] bg-[#168BFF]/35 text-white"
                  : "border-[#00D9F5]/60 bg-[#101820]/95 text-[#EAF7FC] hover:border-[#00D9F5] hover:bg-[#151F29]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 text-[#00D9F5]" />
              <span className="font-mono-tech mt-0.5 text-[8px] font-semibold tracking-wider">
                {short}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
