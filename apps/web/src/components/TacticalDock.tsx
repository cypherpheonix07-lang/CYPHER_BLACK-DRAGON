import {
  Activity,
  Bot,
  Brain,
  Calendar,
  Cpu,
  FlaskConical,
  FolderCode,
  FolderKanban,
  GitBranch,
  Globe,
  Hand,
  Home,
  LayoutGrid,
  Mail,
  Mic,
  Network,
  ScanFace,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
  Wifi,
  Workflow,
} from "lucide-react";
import type { ModuleId } from "../types/aether";

export interface ModuleNavItem {
  id: ModuleId;
  label: string;
  shortLabel: string;
  group: "Core" | "AI Systems" | "Engineering" | "Operations" | "Management";
  icon: typeof Home;
}

export const ALL_MODULES: ModuleNavItem[] = [
  { id: "command-centre", label: "Command Centre", shortLabel: "Home", group: "Core", icon: Home },
  { id: "files", label: "File Workspace", shortLabel: "Files", group: "Core", icon: FolderCode },
  { id: "memory", label: "Personal Memory", shortLabel: "Memory", group: "Core", icon: Brain },

  { id: "ai-models", label: "AI Providers", shortLabel: "Providers", group: "AI Systems", icon: Cpu },
  { id: "api-testing-lab", label: "API Testing Lab", shortLabel: "API Lab", group: "AI Systems", icon: FlaskConical },
  { id: "ai-assistant", label: "AI Assistant", shortLabel: "Assistant", group: "AI Systems", icon: Sparkles },
  { id: "agents", label: "Agent Command", shortLabel: "Agents", group: "AI Systems", icon: Bot },

  { id: "github-explorer", label: "GitHub Explorer", shortLabel: "GitHub", group: "Engineering", icon: GitBranch },
  { id: "repo-engineering-lab", label: "Repository Testing", shortLabel: "Repo Lab", group: "Engineering", icon: ShieldCheck },
  { id: "projects", label: "Project Workspace", shortLabel: "Projects", group: "Engineering", icon: FolderKanban },
  { id: "browser", label: "Browser Control", shortLabel: "Browser", group: "Engineering", icon: Globe },

  { id: "automation", label: "Automation", shortLabel: "Automate", group: "Operations", icon: Workflow },
  { id: "voice", label: "Voice Intelligence", shortLabel: "Voice", group: "Operations", icon: Mic },
  { id: "gestures", label: "Gesture Intelligence", shortLabel: "Gesture", group: "Operations", icon: Hand },
  { id: "devices", label: "Device Ecosystem", shortLabel: "Devices", group: "Operations", icon: Wifi },
  { id: "smart-home", label: "Smart Home", shortLabel: "Smart Home", group: "Operations", icon: Sliders },
  { id: "gmail", label: "Gmail Command", shortLabel: "Gmail", group: "Operations", icon: Mail },
  { id: "calendar", label: "Calendar Command", shortLabel: "Calendar", group: "Operations", icon: Calendar },
  { id: "integrations", label: "Digital Integrations", shortLabel: "Connect", group: "Operations", icon: Network },

  { id: "analytics", label: "System Monitor", shortLabel: "Monitor", group: "Management", icon: Activity },
  { id: "live-console", label: "Live Console", shortLabel: "Console", group: "Management", icon: Terminal },
  { id: "activity", label: "Activity & Audit Logs", shortLabel: "Logs", group: "Management", icon: Activity },
  { id: "security", label: "Security Sentinel", shortLabel: "Security", group: "Management", icon: Shield },
  { id: "face-recognition", label: "Face Recognition", shortLabel: "Face ID", group: "Management", icon: ScanFace },
  { id: "settings", label: "Settings", shortLabel: "Settings", group: "Management", icon: Settings },
];

const DOCK_IDS: ModuleId[] = [
  "command-centre",
  "ai-models",
  "api-testing-lab",
  "github-explorer",
  "projects",
  "voice",
  "security",
  "settings",
];

interface TacticalDockProps {
  activeModule: ModuleId;
  onSelect: (id: ModuleId) => void;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
}

export function TacticalDock({ activeModule, onSelect, drawerOpen, onToggleDrawer }: TacticalDockProps) {
  const dockItems = ALL_MODULES.filter((m) => DOCK_IDS.includes(m.id));

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-2 z-30 flex justify-center px-3 lg:hidden">
      <nav
        aria-label="Bottom Tactical Dock"
        className="hud-glass hud-chamfer pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto px-3 py-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.85)]"
      >
        {dockItems.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`group relative flex flex-col items-center gap-0.5 rounded-[2px] px-2.5 py-1.5 transition ${
                active ? "bg-[#168BFF]/25 text-[#EAF7FC]" : "text-[#8BA4B3] hover:bg-[#151F29] hover:text-white"
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? "text-[#00D9F5]" : ""}`} />
              <span className="font-mono-tech text-[9px] tracking-wider uppercase">{item.shortLabel}</span>
              {active && (
                <span className="absolute right-1.5 bottom-0 left-1.5 h-[2px] rounded-full bg-[#00D9F5]" />
              )}
            </button>
          );
        })}

        <div className="mx-1 h-7 w-px bg-[#263944]" />

        <button
          type="button"
          onClick={onToggleDrawer}
          className={`flex flex-col items-center gap-0.5 rounded-[2px] px-2.5 py-1.5 transition ${
            drawerOpen ? "bg-[#168BFF]/30 text-[#00D9F5]" : "text-[#8BA4B3] hover:text-[#00D9F5]"
          }`}
        >
          <LayoutGrid className="h-4 w-4" />
          <span className="font-mono-tech text-[9px] tracking-wider uppercase">All 25</span>
        </button>
      </nav>
    </div>
  );
}
