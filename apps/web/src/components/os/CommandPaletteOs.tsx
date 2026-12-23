import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { useAetherThemeStore } from "../../stores/aetherThemeStore";
import type { ModuleId } from "../../types/aether";

export interface CommandEntry {
  id: string;
  label: string;
  group: string;
  hint?: string;
  moduleId?: ModuleId;
  action?: () => void;
}

const WORKSPACE_ENTRIES: CommandEntry[] = [
  { id: "command-centre", label: "Overview — Executive Cockpit", group: "Core Hubs", moduleId: "command-centre", hint: "Hub" },
  { id: "agents", label: "Agents — 5-Agent Fleet & Org Chart", group: "Core Hubs", moduleId: "agents", hint: "Hub" },
  { id: "approvals", label: "Approvals — Action Gate & Rules", group: "Core Hubs", moduleId: "approvals", hint: "Hub" },
  { id: "tasks", label: "Tasks — Command Bar & Kanban", group: "Core Hubs", moduleId: "tasks", hint: "Hub" },
  { id: "schedules", label: "Schedules — Automations & Swimlanes", group: "Core Hubs", moduleId: "schedules", hint: "Hub" },
  { id: "usage", label: "Usage — Cost Ledger, Budget & Arbitration", group: "Core Hubs", moduleId: "usage", hint: "Hub" },
  { id: "ai-assistant", label: "Intelligence Workspace — Streaming Conversation", group: "Cognitive Workspaces", moduleId: "ai-assistant" },
  { id: "memory", label: "Memory & Context Centre — Vector RAG Vault", group: "Cognitive Workspaces", moduleId: "memory" },
  { id: "knowledge", label: "Knowledge Library — Document & Code Index", group: "Cognitive Workspaces", moduleId: "knowledge" },
  { id: "research", label: "Research Workspace — Deep Analysis", group: "Cognitive Workspaces", moduleId: "research" },
  { id: "ai-models", label: "Model Arbitration — Providers & Routing", group: "Models & Engineering", moduleId: "ai-models" },
  { id: "api-testing-lab", label: "Simulation & Verification — API Testing Lab", group: "Models & Engineering", moduleId: "api-testing-lab" },
  { id: "github-explorer", label: "GitHub Explorer — Repo Intelligence", group: "Models & Engineering", moduleId: "github-explorer" },
  { id: "repo-engineering-lab", label: "Repository Engineering Lab", group: "Models & Engineering", moduleId: "repo-engineering-lab" },
  { id: "projects", label: "Project Workspace", group: "Models & Engineering", moduleId: "projects" },
  { id: "integrations", label: "Tool Mesh — Gmail, Calendar, GitHub, Companion", group: "Operations & Tools", moduleId: "integrations" },
  { id: "gmail", label: "Gmail Command", group: "Operations & Tools", moduleId: "gmail" },
  { id: "calendar", label: "Calendar Command", group: "Operations & Tools", moduleId: "calendar" },
  { id: "devices", label: "Device Ecosystem & Smart Home", group: "Operations & Tools", moduleId: "devices" },
  { id: "files", label: "Local File Workspace", group: "Operations & Tools", moduleId: "files" },
  { id: "browser", label: "Browser Automation Guard", group: "Operations & Tools", moduleId: "browser" },
  { id: "voice", label: "Voice Intelligence (Push-to-Talk)", group: "Operations & Tools", moduleId: "voice" },
  { id: "gestures", label: "Gesture Studio (Camera Off by Default)", group: "Operations & Tools", moduleId: "gestures" },
  { id: "analytics", label: "System Intelligence — Live Telemetry & Monitor", group: "System & Security", moduleId: "analytics" },
  { id: "live-console", label: "Live Telemetry Console & Audit Stream", group: "System & Security", moduleId: "live-console" },
  { id: "activity", label: "Activity & Audit Ledger", group: "System & Security", moduleId: "activity" },
  { id: "security", label: "Security Sentinel & Session Control", group: "System & Security", moduleId: "security" },
  { id: "face-recognition", label: "Face Verification & Passkey Enrollment", group: "System & Security", moduleId: "face-recognition" },
  { id: "settings", label: "Settings & Personalization", group: "System & Security", moduleId: "settings" },
];

export function CommandPaletteOs({
  open,
  onClose,
  onNavigate,
  onLockNow,
  onReplayWelcome,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (mod: ModuleId) => void;
  onLockNow: () => void;
  onReplayWelcome?: () => void;
}) {
  const [query, setQuery] = useState("");
  const { setPalette, toggleLightMode } = useAetherThemeStore();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const items = useMemo<CommandEntry[]>(() => {
    const actions: CommandEntry[] = [
      ...(onReplayWelcome
        ? [{ id: "act-replay", label: "System: Replay Welcome-Home Sequence", group: "Quick Actions", action: onReplayWelcome }]
        : []),
      { id: "act-light", label: "Theme: Toggle Light / Dark Mode", group: "Quick Actions", action: toggleLightMode },
      { id: "act-cyan", label: "Theme: Switch Palette to CYAN OPS", group: "Quick Actions", action: () => setPalette("cyan") },
      { id: "act-ember", label: "Theme: Switch Palette to EMBER", group: "Quick Actions", action: () => setPalette("ember") },
      { id: "act-titanium", label: "Theme: Switch Palette to TITANIUM", group: "Quick Actions", action: () => setPalette("titanium") },
      { id: "act-obsidian", label: "Theme: Switch Palette to OBSIDIAN", group: "Quick Actions", action: () => setPalette("obsidian") },
      { id: "act-lock", label: "Security: Lock Sentinel Session Now", group: "Quick Actions", action: onLockNow },
    ];
    const all = [...WORKSPACE_ENTRIES, ...actions];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q));
  }, [query, setPalette, toggleLightMode, onLockNow, onReplayWelcome]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AETHER Global Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-16 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="aether-os-panel w-full max-w-2xl overflow-hidden">
        <div
          className="flex items-center gap-2 border-b px-3.5 py-2.5"
          style={{ borderColor: "rgb(var(--os-border-rgb) / 0.22)" }}
        >
          <Search className="h-4 w-4" style={{ color: "rgb(var(--os-accent-rgb))" }} />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search hubs, workspaces, memory, models, or security actions..."
            aria-label="Filter command palette"
            className="aether-mono flex-1 bg-transparent text-xs outline-none"
            style={{ color: "var(--os-text-primary)" }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="aether-os-focus flex h-8 w-8 items-center justify-center"
            style={{ color: "var(--os-text-secondary)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="aether-mono py-8 text-center text-xs" style={{ color: "var(--os-text-muted)" }}>
              No matching Cognitive OS routes or actions.
            </div>
          ) : (
            <ul className="space-y-1">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (item.moduleId) onNavigate(item.moduleId);
                      if (item.action) item.action();
                      onClose();
                    }}
                    className="aether-os-focus flex w-full items-center justify-between px-3 py-2 text-left text-xs transition hover:bg-cyan-500/10"
                  >
                    <div>
                      <div className="font-medium" style={{ color: "var(--os-text-primary)" }}>
                        {item.label}
                      </div>
                      <div className="aether-mono text-[10px]" style={{ color: "var(--os-text-muted)" }}>
                        {item.group}
                      </div>
                    </div>
                    {item.hint && (
                      <span
                        className="aether-mono border px-1.5 py-0.5 text-[9.5px]"
                        style={{
                          borderColor: "rgb(var(--os-border-rgb) / 0.3)",
                          color: "var(--os-text-secondary)",
                        }}
                      >
                        {item.hint}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
