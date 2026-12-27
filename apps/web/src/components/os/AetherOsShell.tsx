import { useEffect, useState } from "react";
import {
  Activity,
  Bot,
  CalendarClock,
  Camera,
  CameraOff,
  CheckSquare,
  Command,
  Hand,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Maximize2,
  Menu,
  Mic,
  Minimize2,
  Moon,
  RotateCcw,
  Settings,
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
import { cameraManager } from "../../gesture/cameraManager";
import { useImmersiveMode } from "../../hooks/useImmersiveMode";
import { useGestureStore } from "../../stores/gestureStore";
import { useHudStore } from "../../stores/hudStore";
import type { ModuleId, ProviderHealthSnapshot, SentinelState, UserProfileInfo } from "../../types/aether";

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
  isAuthenticated = true,
  activeModule,
  wsStatus,
  pendingApprovalsCount,
  specialistsCount,
  activeSessionsCount,
  sentinel,
  providerHealth = [],
  onNavigate,
  onOpenPalette,
  onReplayWelcome,
  onRequestAuth,
  onLockNow,
  onLogout,
  children,
}: {
  user: UserProfileInfo;
  isAuthenticated?: boolean;
  activeModule: ModuleId | string;
  wsStatus: WsConnectionStatus;
  pendingApprovalsCount: number;
  specialistsCount: number;
  activeSessionsCount: number;
  sentinel: SentinelState | null;
  providerHealth?: ProviderHealthSnapshot[];
  onNavigate: (mod: ModuleId) => void;
  onOpenPalette: () => void;
  onReplayWelcome?: () => void;
  onRequestAuth?: () => void;
  onLockNow: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const { palette, setPalette, toggleLightMode } = useAetherThemeStore();
  const cameraLive = useGestureStore((s) => s.cameraLive);
  const cameraStatus = useGestureStore((s) => s.cameraStatus);
  const gestureModeEnabled = useGestureStore((s) => s.gestureModeEnabled);
  const coreState = useHudStore((s) => s.coreState);
  const { immersiveMode, toggleImmersive, exitImmersive } = useImmersiveMode();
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
  const darkPalettes: AetherPaletteId[] = ["holo", "cyan", "titanium", "obsidian", "ember"];
  const connectedProvider = providerHealth.find((p) => p.state === "connected");
  const voiceSupported =
    typeof window !== "undefined" &&
    ("speechSynthesis" in window || "SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  return (
    <div
      className={`aether-os-root aether-os-grid-bg relative flex min-h-screen w-full flex-col overflow-x-hidden ${immersiveMode ? "is-immersive" : ""}`}
      data-immersive={immersiveMode ? "1" : "0"}
    >
      {/* Screen Corner L-Brackets */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-2 z-30">
        <span
          className="absolute top-0 left-0 h-4 w-4 border-t border-l"
          style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.55)" }}
        />
        <span
          className="absolute top-0 right-0 h-4 w-4 border-t border-r"
          style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.55)" }}
        />
        <span
          className="absolute bottom-0 left-0 h-4 w-4 border-b border-l"
          style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.55)" }}
        />
        <span
          className="absolute right-0 bottom-0 h-4 w-4 border-r border-b"
          style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.55)" }}
        />
      </div>

      {/* Persistent Top System Bar (collapses to minimal floating strip in Immersive Mode) */}
      <header
        className={`sticky top-0 z-30 ${immersiveMode ? "aether-os-header-immersive" : "backdrop-blur-md"}`}
        style={{
          backgroundColor: immersiveMode
            ? "color-mix(in srgb, var(--os-bg-canvas) 82%, transparent)"
            : "color-mix(in srgb, var(--os-bg-canvas) 86%, transparent)",
          borderBottom: "1px solid rgb(var(--os-border-rgb) / 0.22)",
        }}
      >
        <div className="mx-auto flex max-w-[1860px] items-center justify-between gap-2.5 px-4 py-2">
          {/* Left Identity + Primary Nav */}
          <div className="flex min-w-0 items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate("command-centre")}
              className="aether-os-focus shrink-0 text-left"
            >
              <div className="aether-display flex items-center gap-2 text-xs font-bold tracking-[0.22em]" style={{ color: "var(--os-text-primary)" }}>
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: wsStatus === "connected" ? "rgb(var(--os-ok-rgb))" : "rgb(var(--os-accent-rgb))",
                    boxShadow: "0 0 8px rgb(var(--os-accent-rgb) / 0.6)",
                  }}
                />
                <span>AETHER OS</span>
              </div>
              <div className="aether-mono text-[9px] tracking-[0.12em]" style={{ color: "var(--os-text-muted)" }}>
                {immersiveMode ? `IMMERSIVE · ${coreState}` : `COGNITIVE OS · ${specialistsCount} specialists · ${wsStatus}`}
              </div>
            </button>

            {!immersiveMode && (
            <nav aria-label="Primary Cognitive OS Navigation" className="hidden items-center gap-0.5 lg:flex">
              {PRIMARY_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeModule === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onNavigate(tab.id as ModuleId)}
                    aria-current={active ? "page" : undefined}
                    className="aether-mono aether-os-focus relative inline-flex items-center gap-1.5 px-2.5 py-2 text-[10px] tracking-[0.14em] transition"
                    style={{
                      color: active ? "rgb(var(--os-accent-rgb))" : "var(--os-text-secondary)",
                      backgroundColor: active ? "rgb(var(--os-accent-rgb) / 0.1)" : "transparent",
                      borderBottom: active ? "2px solid rgb(var(--os-accent-rgb))" : "2px solid transparent",
                    }}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="whitespace-nowrap">{tab.label}</span>
                    {tab.id === "approvals" && pendingApprovalsCount > 0 && (
                      <span
                        className="ml-0.5 px-1 text-[9px] font-bold"
                        style={{ color: "rgb(var(--os-warn-rgb))" }}
                      >
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            )}
          </div>

          {/* Right System Instrumentation & Controls */}
          <div className="flex shrink-0 items-center gap-2">
            {!isPrimary && (
              <span
                className="aether-mono hidden border px-2 py-0.5 text-[9px] uppercase 2xl:inline-flex"
                style={{
                  borderColor: "rgb(var(--os-accent-rgb) / 0.35)",
                  color: "rgb(var(--os-accent-rgb))",
                }}
              >
                {activeModule}
              </span>
            )}

            {/* Execution Mode + Model + Voice micro-pills moved to Command Centre & footer so 6-hub nav always has breathing room */}
            <div className="aether-mono hidden">
              <span
                className="border px-1.5 py-1 text-[9px] tracking-[0.1em]"
                style={{
                  borderColor: "rgb(var(--os-border-rgb) / 0.22)",
                  color: connectedProvider ? "rgb(var(--os-ok-rgb))" : "var(--os-text-muted)",
                }}
              >
                {connectedProvider ? connectedProvider.slug.toUpperCase() : "LOCAL"}
              </span>
              <span
                className="inline-flex items-center gap-1 border px-1.5 py-1 text-[9px] tracking-[0.1em]"
                style={{
                  borderColor: "rgb(var(--os-border-rgb) / 0.22)",
                  color: voiceSupported ? "rgb(var(--os-accent-rgb))" : "var(--os-text-muted)",
                }}
              >
                <Mic className="h-2.5 w-2.5" />
                {voiceSupported ? "VOICE" : "NO MIC"}
              </span>
            </div>

            {/* Explicit Immersive Mode Toggle — never auto-enables camera or mic */}
            <button
              type="button"
              onClick={() => void (immersiveMode ? exitImmersive() : toggleImmersive())}
              aria-label={immersiveMode ? "Exit immersive mode" : "Enter immersive mode"}
              aria-pressed={immersiveMode}
              data-testid="immersive-toggle-btn"
              title={immersiveMode ? "Exit Immersive Mode (Esc)" : "Enter Immersive Full-Screen Mode"}
              className="aether-mono aether-os-focus inline-flex min-h-[34px] shrink-0 items-center gap-1.5 border px-2 py-1 text-[9px] tracking-[0.1em]"
              style={{
                borderColor: immersiveMode
                  ? "rgb(var(--os-ai-rgb) / 0.72)"
                  : "rgb(var(--os-border-rgb) / 0.28)",
                backgroundColor: immersiveMode
                  ? "rgb(var(--os-ai-rgb) / 0.14)"
                  : "var(--os-bg-surface)",
                color: immersiveMode ? "rgb(var(--os-ai-rgb))" : "var(--os-text-secondary)",
              }}
            >
              {immersiveMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span className="hidden whitespace-nowrap sm:inline">
                {immersiveMode ? "EXIT IMMERSIVE" : "IMMERSIVE"}
              </span>
            </button>

            {/* Persistent Camera Privacy Chip — NEVER collapses below 1440px (v2 §5.3) */}
            <button
              type="button"
              onClick={() => {
                if (cameraLive || gestureModeEnabled) {
                  cameraManager.forceShutdown("suspended");
                  window.dispatchEvent(new CustomEvent("aether:stop-gesture"));
                } else {
                  if (activeModule !== "command-centre") onNavigate("command-centre");
                  window.setTimeout(() => window.dispatchEvent(new CustomEvent("aether:toggle-gesture")), 60);
                }
              }}
              title={
                cameraLive
                  ? "CAMERA LIVE — Click to stop immediately (Ctrl+Shift+G)"
                  : `Gesture control: ${cameraStatus.replaceAll("_", " ")}`
              }
              aria-label={cameraLive ? "Stop live camera immediately" : "Toggle gesture mode"}
              aria-pressed={gestureModeEnabled || cameraLive}
              data-testid="camera-live-chip"
              data-camera-status={cameraStatus}
              data-camera-live={cameraLive ? "1" : "0"}
              className="aether-mono aether-os-focus inline-flex min-h-[34px] shrink-0 items-center gap-1.5 border px-2 py-1 text-[9px] tracking-[0.1em]"
              style={{
                borderColor: cameraLive
                  ? "rgb(var(--os-warn-rgb) / 0.72)"
                  : gestureModeEnabled
                    ? "rgb(var(--os-accent-rgb) / 0.6)"
                    : "rgb(var(--os-border-rgb) / 0.28)",
                backgroundColor: cameraLive
                  ? "rgb(var(--os-warn-rgb) / 0.14)"
                  : "var(--os-bg-surface)",
                color: cameraLive
                  ? "rgb(var(--os-warn-rgb))"
                  : gestureModeEnabled
                    ? "rgb(var(--os-accent-rgb))"
                    : "var(--os-text-secondary)",
              }}
            >
              {cameraLive ? (
                <Camera className="h-3.5 w-3.5" />
              ) : gestureModeEnabled ? (
                <Hand className="h-3.5 w-3.5" />
              ) : (
                <CameraOff className="h-3.5 w-3.5" />
              )}
              <span className="whitespace-nowrap">
                {cameraLive ? "CAMERA LIVE" : gestureModeEnabled ? "GESTURE ON" : "GESTURE"}
              </span>
            </button>

            {onReplayWelcome && (
              <button
                type="button"
                onClick={onReplayWelcome}
                title="Replay welcome sequence"
                aria-label="Replay welcome sequence"
                className="aether-os-focus hidden min-h-[34px] min-w-[34px] items-center justify-center border sm:flex"
                style={{
                  borderColor: "rgb(var(--os-border-rgb) / 0.28)",
                  color: "var(--os-text-secondary)",
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenPalette}
              aria-label="Open Command Palette (Ctrl+K)"
              className="aether-mono aether-os-focus inline-flex min-h-[34px] items-center gap-1.5 border px-2.5 py-1 text-[10px]"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.3)",
                backgroundColor: "var(--os-bg-surface)",
                color: "var(--os-text-primary)",
              }}
            >
              <Command className="h-3.5 w-3.5" style={{ color: "rgb(var(--os-accent-rgb))" }} />
              <span className="hidden sm:inline">WORKSPACES</span>
              <kbd className="hidden text-[9px] opacity-65 min-[1880px]:inline">Ctrl+K</kbd>
            </button>

            {/* Palette Switcher — shown at 2xl+ so 1280-1440px laptops never crowd primary nav */}
            <div
              className="hidden items-center gap-0.5 border px-1 py-1 2xl:flex"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.22)",
                backgroundColor: "var(--os-bg-surface)",
              }}
              role="group"
              aria-label="Palette selector"
            >
              {darkPalettes.map((pid) => {
                const spec = AETHER_PALETTES[pid];
                const selected = palette === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setPalette(pid)}
                    aria-pressed={selected}
                    className="aether-mono aether-os-focus inline-flex items-center gap-1 px-1 py-0.5 text-[8.5px]"
                    style={{
                      backgroundColor: selected ? "rgb(var(--os-accent-rgb) / 0.2)" : "transparent",
                      color: selected ? "var(--os-text-primary)" : "var(--os-text-muted)",
                      border: selected ? "1px solid rgb(var(--os-accent-rgb) / 0.52)" : "1px solid transparent",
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
                className="aether-mono aether-os-focus inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px]"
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
            <div className="aether-mono hidden text-right leading-tight min-[1720px]:block">
              <div className="text-xs font-semibold" style={{ color: "var(--os-text-primary)" }}>
                {timeStr}
              </div>
              <div className="text-[9px]" style={{ color: "var(--os-text-muted)" }}>
                {dateStr}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate("settings")}
              title="System settings"
              aria-label="System settings"
              className="aether-os-focus hidden min-h-[34px] min-w-[34px] items-center justify-center border sm:flex"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.28)",
                color: "var(--os-text-secondary)",
              }}
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    cameraManager.forceShutdown("suspended");
                    onLockNow();
                  }}
                  title={`Sentinel: ${sentinel?.state ?? "ACTIVE"} (Lock Session)`}
                  aria-label="Lock session"
                  className="aether-os-focus flex min-h-[34px] min-w-[34px] items-center justify-center border"
                  style={{
                    borderColor: "rgb(var(--os-border-rgb) / 0.28)",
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
                  className="aether-os-focus flex min-h-[34px] min-w-[34px] items-center justify-center border"
                  style={{
                    borderColor: "rgb(var(--os-border-rgb) / 0.28)",
                    color: "var(--os-text-secondary)",
                  }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              onRequestAuth && (
                <button
                  type="button"
                  onClick={onRequestAuth}
                  className="aether-mono aether-os-focus inline-flex min-h-[34px] items-center gap-1.5 border px-2.5 text-[10px] tracking-[0.1em]"
                  style={{
                    borderColor: "rgb(var(--os-accent-rgb) / 0.55)",
                    backgroundColor: "rgb(var(--os-accent-rgb) / 0.12)",
                    color: "rgb(var(--os-accent-rgb))",
                  }}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">CONNECT</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation drawer"
              className="aether-os-focus flex min-h-[38px] min-w-[38px] items-center justify-center border lg:hidden"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.3)",
                color: "var(--os-text-primary)",
              }}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Drawer */}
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
                  className="aether-mono flex min-h-[42px] items-center gap-2 border px-3 py-2 text-[10px]"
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
              className="aether-mono flex min-h-[42px] items-center gap-2 border px-3 py-2 text-[10px]"
              style={{ borderColor: "rgb(var(--os-border-rgb) / 0.22)" }}
            >
              {palette === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              {palette === "light" ? "DARK MODE" : "LIGHT MODE"}
            </button>
          </nav>
        )}
      </header>

      {/* Main Content Workspace */}
      <main className="mx-auto w-full max-w-[1860px] flex-1 px-3 pt-3 pb-20 lg:px-4 lg:pb-8">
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

      {/* Bottom Micro-Footer */}
      <footer
        className="aether-mono mx-auto hidden w-full max-w-[1860px] items-center justify-between px-6 py-1.5 text-[9px] uppercase lg:flex"
        style={{ color: "var(--os-text-muted)" }}
      >
        <span>
          {String(activeModule).toUpperCase()} · SENTINEL {isAuthenticated ? (sentinel?.state ?? "ACTIVE") : "LOCAL MODE"}
        </span>
        <span>
          {activeSessionsCount} SESSIONS · {user.callsign || "COMMANDER"} · {isAuthenticated ? "CONNECTED" : "STANDALONE"}
        </span>
      </footer>
    </div>
  );
}
