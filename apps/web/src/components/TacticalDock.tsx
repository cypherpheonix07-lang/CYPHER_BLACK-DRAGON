import {
  Activity,
  Bot,
  Calendar,
  Cpu,
  FolderCode,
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
  Sliders,
  Sparkles,
  Wifi,
  Workflow,
  Brain,
} from "lucide-react";
import type { ModuleId } from "../types/aether";

export interface ModuleNavItem {
  id: ModuleId;
  label: string;
  shortLabel: string;
  group: string;
  icon: typeof Home;
}

export const ALL_MODULES: ModuleNavItem[] = [
  { id: "command-centre", label: "Command Centre", shortLabel: "Home", group: "Core", icon: Home },
  { id: "ai-assistant", label: "AI Assistant", shortLabel: "Assistant", group: "Intelligence", icon: Sparkles },
  { id: "ai-models", label: "AI Model Control", shortLabel: "Models", group: "Intelligence", icon: Cpu },
  { id: "agents", label: "Agent Command", shortLabel: "Agents", group: "Intelligence", icon: Bot },
  { id: "voice", label: "Voice Intelligence", shortLabel: "Voice", group: "Multimodal", icon: Mic },
  { id: "gestures", label: "Gesture Intelligence", shortLabel: "Gesture", group: "Multimodal", icon: Hand },
  { id: "face-recognition", label: "Face Recognition", shortLabel: "Face ID", group: "Sentinel", icon: ScanFace },
  { id: "security", label: "Security Sentinel", shortLabel: "Security", group: "Sentinel", icon: Shield },
  { id: "devices", label: "Device Ecosystem", shortLabel: "Devices", group: "Ecosystem", icon: Wifi },
  { id: "smart-home", label: "Smart Home", shortLabel: "Smart Home", group: "Ecosystem", icon: Sliders },
  { id: "gmail", label: "Gmail Command", shortLabel: "Gmail", group: "Connect", icon: Mail },
  { id: "calendar", label: "Calendar Command", shortLabel: "Calendar", group: "Connect", icon: Calendar },
  { id: "integrations", label: "Digital Integrations", shortLabel: "Connect", group: "Connect", icon: Network },
  { id: "automation", label: "Automation Studio", shortLabel: "Automate", group: "Operations", icon: Workflow },
  { id: "memory", label: "Personal Memory", shortLabel: "Memory", group: "Intelligence", icon: Brain },
  { id: "files", label: "File Intelligence", shortLabel: "Files", group: "Operations", icon: FolderCode },
  { id: "browser", label: "Browser Control", shortLabel: "Browser", group: "Operations", icon: Globe },
  { id: "activity", label: "Activity Timeline", shortLabel: "Timeline", group: "Diagnostics", icon: Activity },
  { id: "analytics", label: "Analytics & Diagnostics", shortLabel: "Analytics", group: "Diagnostics", icon: Cpu },
  { id: "settings", label: "Settings & Admin", shortLabel: "Settings", group: "System", icon: Settings },
];

const DOCK_IDS: ModuleId[] = [
  "command-centre",
  "voice",
  "gestures",
  "devices",
  "agents",
  "automation",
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
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-3">
      <nav
        aria-label="Bottom Tactical Dock"
        className="hud-glass hud-chamfer pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto px-3 py-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.92)]"
      >
        {dockItems.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`group relative flex flex-col items-center gap-0.5 rounded px-2.5 py-1.5 transition ${
                active
                  ? "bg-[#2563EB]/25 text-white"
                  : "text-[#94B8D4] hover:bg-[#CBE0F4]/10 hover:text-white"
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? "text-[#00E5FF]" : ""}`} />
              <span className="font-mono-tech text-[9px] tracking-wider uppercase">{item.shortLabel}</span>
              {active && (
                <span className="absolute right-1.5 bottom-0 left-1.5 h-[2px] rounded-full bg-[#00E5FF] shadow-[0_0_10px_#00E5FF]" />
              )}
            </button>
          );
        })}

        <div className="mx-1 h-7 w-px bg-[#CBE0F4]/20" />

        <button
          type="button"
          onClick={onToggleDrawer}
          className={`flex flex-col items-center gap-0.5 rounded px-2.5 py-1.5 transition ${
            drawerOpen ? "bg-[#2563EB]/30 text-[#00E5FF]" : "text-[#94B8D4] hover:text-[#00E5FF]"
          }`}
        >
          <LayoutGrid className="h-4 w-4" />
          <span className="font-mono-tech text-[9px] tracking-wider uppercase">All 20</span>
        </button>
      </nav>
    </div>
  );
}
