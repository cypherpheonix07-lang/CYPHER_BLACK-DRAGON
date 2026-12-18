import { useEffect, useState } from "react";
import {
  Activity,
  Bot,
  CalendarClock,
  CheckSquare,
  Command,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import {
  AETHER_PALETTES,
  applyPaletteToDocument,
  useAetherThemeStore,
  type AetherPaletteId,
} from "../../stores/aetherThemeStore";
import type { WsConnectionStatus } from "../../services/realtime/connectionManager";
import type { ModuleId, SentinelState, UserProfileInfo } from "../../types/aether";

export type OsPrimaryTab =
  | "command-centre"
  | "agents"
  | "approvals"
  | "tasks"
  | "schedules"
  | "usage";

const PRIMARY_TABS: Array<{ id: OsPrimaryTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: "command-centre", label: "OVERVIEW", icon: LayoutDashboard },
  { id: "agents", label: "AGENTS", icon: Bot },
  { id: "approvals", label: "APPROVALS", icon: ShieldCheck },
  { id: "tasks", label: "TASKS", icon: CheckSquare },
  { id: "schedules", label: "SCHEDULES", icon: CalendarClock },
  { id: "usage", label: "USAGE", icon: Activity },
];

export function AetherOsShell({
  user,
  activeModule,
  wsStatus,
  pendingApprovalsCount,
  specialistsCount,
  activeSessionsCount,
  sentinel,
  onNavigate,
  onOpenPalette,
  onLockNow,
  onLogout,
  children,
}: {
  user: UserProfileInfo;
  activeModule: ModuleId | string;
  wsStatus: WsConnectionStatus;
  pendingApprovalsCount: number;
  specialistsCount: number;
  activeSessionsCount: number;
  sentinel: SentinelState | null;
  onNavigate: (mod: ModuleId) => void;
  onOpenPalette: () => void;
  onLockNow: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const { palette, setPalette, toggleLightMode } = useAetherThemeStore();
  const [now, setNow] = useState(() => new Date());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    applyPaletteToDocument(palette);
  }, [palette]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const timeStr = now.toLocaleTimeString("en-GB", { hour12: false });
  const dateStr = now
    .toLocaleDateString("en-US", { weekday: "short", day: "2-digit", month: "short", year: "numeric" })
    .toUpperCase();

  const isPrimary = PRIMARY_TABS.some((t) => t.id === activeModule);
  const darkPalettes: AetherPaletteId[] = ["ember", "titanium", "obsidian"];

  return (
    <div className="aether-os-root aether-os-grid-bg relative flex min-h-screen w-full flex-col overflow-x-hidden">
      {/* Screen Corner L-Brackets */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-2 z-30">
        <span
          className="absolute top-0 left-0 h-4 w-4 border-t-2 border-l-2"
          style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.55)" }}
        />
        <span
          className="absolute top-0 right-0 h-4 w-4 border-t-2 border-r-2"
          style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.55)" }}
        />
        <span
          className="absolute bottom-0 left-0 h-4 w-4 border-b-2 border-l-2"
          style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.55)" }}
        />
        <span
          className="absolute right-0 bottom-0 h-4 w-4 border-r-2 border-b-2"
          style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.55)" }}
        />
      </div>

      {/* Persistent Executive Top Header (Screenshots 01-06) */}
      <header
        className="sticky top-0 z-30 backdrop-blur-md"
        style={{
          backgroundColor: "rgb(var(--os-accent-rgb) / 0.02)",
          borderBottom: "1px solid rgb(var(--os-border-rgb) / 0.2)",
        }}
      >
        <div className="mx-auto flex max-w-[1640px] items-center justify-between gap-3 px-4 py-2">
          {/* Left Identity */}
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate("command-centre")}
              className="aether-os-focus text-left"
            >
              <div className="aether-mono text-xs font-bold tracking-[0.22em]" style={{ color: "var(--os-text-primary)" }}>
                AETHER OS
              </div>
              <div className="aether-mono text-[10px]" style={{ color: "var(--os-text-muted)" }}>
                {specialistsCount} specialists · {wsStatus}
              </div>
            </button>

            {/* Primary 6 Screenshot Tabs */}
            <nav aria-label="Primary Cognitive OS Navigation" className="hidden items-center gap-1 lg:flex">
              {PRIMARY_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeModule === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onNavigate(tab.id as ModuleId)}
                    aria-current={active ? "page" : undefined}
                    className="aether-mono aether-os-focus relative inline-flex items-center gap-1.5 px-3 py-2 text-[11px] tracking-[0.14em] transition"
                    style={{
                      color: active ? "rgb(var(--os-accent-rgb))" : "var(--os-text-secondary)",
                      backgroundColor: active ? "rgb(var(--os-accent-rgb) / 0.09)" : "transparent",
                      borderBottom: active ? "2px solid rgb(var(--os-accent-rgb))" : "2px solid transparent",
                    }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                    {tab.id === "approvals" && pendingApprovalsCount > 0 && (
                      <span
                        className="ml-0.5 px-1 text-[9.5px] font-bold"
                        style={{ color: "rgb(var(--os-warn-rgb))" }}
                      >
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right Controls: Palette + Clock + Command Palette + Security */}
          <div className="flex items-center gap-2.5">
            {!isPrimary && (
              <span
                className="aether-mono hidden border px-2 py-0.5 text-[10px] uppercase sm:inline-flex"
                style={{
                  borderColor: "rgb(var(--os-accent-rgb) / 0.35)",
                  color: "rgb(var(--os-accent-rgb))",
                }}
              >
                WORKSPACE: {activeModule}
              </span>
            )}

            <button
              type="button"
              onClick={onOpenPalette}
              aria-label="Open Command Palette (Ctrl+K)"
              className="aether-mono aether-os-focus inline-flex min-h-[36px] items-center gap-1.5 border px-2.5 py-1 text-[10.5px]"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.3)",
                backgroundColor: "var(--os-bg-surface)",
                color: "var(--os-text-primary)",
              }}
            >
              <Command className="h-3.5 w-3.5" style={{ color: "rgb(var(--os-accent-rgb))" }} />
              <span className="hidden sm:inline">WORKSPACES</span>
              <kbd className="hidden text-[9.5px] opacity-65 xl:inline">Ctrl+K</kbd>
            </button>

            {/* PALETTE Switcher matching Screenshots 01-06 */}
            <div
              className="hidden items-center gap-1 border px-1.5 py-1 md:flex"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.22)",
                backgroundColor: "var(--os-bg-surface)",
              }}
              role="group"
              aria-label="Palette selector"
            >
              <span className="aether-mono mr-1 text-[9.5px]" style={{ color: "var(--os-text-muted)" }}>
                PALETTE
              </span>
              {darkPalettes.map((pid) => {
                const spec = AETHER_PALETTES[pid];
                const selected = palette === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setPalette(pid)}
                    aria-pressed={selected}
                    className="aether-mono aether-os-focus inline-flex items-center gap-1 px-1.5 py-0.5 text-[9.5px]"
                    style={{
                      backgroundColor: selected ? "rgb(var(--os-accent-rgb) / 0.22)" : "transparent",
                      color: selected ? "var(--os-text-primary)" : "var(--os-text-muted)",
                      border: selected ? "1px solid rgb(var(--os-accent-rgb) / 0.55)" : "1px solid transparent",
                    }}
                  >
                    <span className="h-2 w-2" style={{ backgroundColor: spec.swatchHex }} />
                    {spec.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={toggleLightMode}
                aria-label="Toggle Light surface theme"
                aria-pressed={palette === "light"}
                className="aether-mono aether-os-focus inline-flex items-center gap-1 px-1.5 py-0.5 text-[9.5px]"
                style={{
                  backgroundColor: palette === "light" ? "rgb(var(--os-accent-rgb) / 0.2)" : "transparent",
                  color: palette === "light" ? "rgb(var(--os-accent-rgb))" : "var(--os-text-secondary)",
                }}
              >
                {palette === "light" ? <Moon className="h-3 w-3" /> : <Sun className="h-3 w-3" />}
                LIGHT
              </button>
            </div>

            {/* Live Clock */}
            <div className="aether-mono hidden text-right leading-tight xl:block">
              <div className="text-xs font-semibold" style={{ color: "var(--os-text-primary)" }}>
                {timeStr}
              </div>
              <div className="text-[9px]" style={{ color: "var(--os-text-muted)" }}>
                {dateStr}
              </div>
            </div>

            <button
              type="button"
              onClick={onLockNow}
              title={`Sentinel: ${sentinel?.state ?? "ACTIVE"} (Lock Session)`}
              aria-label="Lock session"
              className="aether-os-focus flex min-h-[36px] min-w-[36px] items-center justify-center border"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.3)",
                color: "var(--os-text-secondary)",
              }}
            >
              <Lock className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onLogout}
              title={`Sign out (${user.callsign || user.display_name})`}
              aria-label="Sign out"
              className="aether-os-focus flex min-h-[36px] min-w-[36px] items-center justify-center border"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.3)",
                color: "var(--os-text-secondary)",
              }}
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation drawer"
              className="aether-os-focus flex min-h-[40px] min-w-[40px] items-center justify-center border lg:hidden"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.3)",
                color: "var(--os-text-primary)",
              }}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Tablet/Mobile Slide-down Menu */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile Navigation Menu"
            className="grid grid-cols-2 gap-1.5 border-t px-4 py-3 sm:grid-cols-3 lg:hidden"
            style={{
              backgroundColor: "var(--os-bg-surface)",
              borderColor: "rgb(var(--os-border-rgb) / 0.25)",
            }}
          >
            {PRIMARY_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeModule === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    onNavigate(tab.id as ModuleId);
                    setMobileMenuOpen(false);
                  }}
                  className="aether-mono flex min-h-[44px] items-center gap-2 border px-3 py-2 text-[11px]"
                  style={{
                    borderColor: active ? "rgb(var(--os-accent-rgb))" : "rgb(var(--os-border-rgb) / 0.22)",
                    color: active ? "rgb(var(--os-accent-rgb))" : "var(--os-text-primary)",
                  }}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                toggleLightMode();
                setMobileMenuOpen(false);
              }}
              className="aether-mono flex min-h-[44px] items-center gap-2 border px-3 py-2 text-[11px]"
              style={{ borderColor: "rgb(var(--os-border-rgb) / 0.22)" }}
            >
              {palette === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              {palette === "light" ? "DARK MODE" : "LIGHT MODE"}
            </button>
          </nav>
        )}
      </header>

      {/* Main Content Workspace */}
      <main className="mx-auto w-full max-w-[1640px] flex-1 px-4 pt-4 pb-20 lg:pb-10">
        {children}
      </main>

      {/* Mobile Sticky Bottom Quick Bar */}
      <nav
        aria-label="Mobile quick tabs"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t py-1 backdrop-blur-md lg:hidden"
        style={{
          backgroundColor: "var(--os-bg-surface)",
          borderColor: "rgb(var(--os-border-rgb) / 0.25)",
        }}
      >
        {PRIMARY_TABS.slice(0, 4).map((tab) => {
          const Icon = tab.icon;
          const active = activeModule === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id as ModuleId)}
              className="aether-mono flex min-h-[44px] min-w-[44px] flex-col items-center justify-center px-2 text-[9px]"
              style={{ color: active ? "rgb(var(--os-accent-rgb))" : "var(--os-text-secondary)" }}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenPalette}
          className="aether-mono flex min-h-[44px] min-w-[44px] flex-col items-center justify-center px-2 text-[9px]"
          style={{ color: "var(--os-text-secondary)" }}
        >
          <Command className="h-4 w-4" />
          <span>MORE</span>
        </button>
      </nav>

      {/* Bottom Executive Micro-Footer matching Screenshots 01-06 */}
      <footer
        className="aether-mono mx-auto hidden w-full max-w-[1640px] items-center justify-between px-6 py-1.5 text-[9.5px] uppercase lg:flex"
        style={{ color: "var(--os-text-muted)" }}
      >
        <span>
          {String(activeModule).toUpperCase()} · SENTINEL {sentinel?.state ?? "ACTIVE"}
        </span>
        <span>
          {activeSessionsCount} SESSIONS · {user.callsign || "OPERATOR"} · LOCAL MODE
        </span>
      </footer>
    </div>
  );
}
