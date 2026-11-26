import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Lock, LogOut, Shield, X } from "lucide-react";
import { AuthPortal } from "./components/AuthPortal";
import { ParticleBackground } from "./components/ParticleBackground";
import { ALL_MODULES, TacticalDock } from "./components/TacticalDock";
import { CommandCentreView } from "./modules/CommandCentreView";
import {
  CalendarCommandView,
  DeviceEcosystemView,
  DigitalIntegrationsView,
  GmailCommandView,
  SmartHomeView,
} from "./modules/EcosystemModules";
import {
  AgentCommandView,
  AiAssistantView,
  AiModelControlView,
  PersonalMemoryView,
} from "./modules/IntelligenceModules";
import { GestureIntelligenceView, VoiceIntelligenceView } from "./modules/MultimodalModules";
import {
  ActivityTimelineView,
  AnalyticsDiagnosticsView,
  AutomationStudioView,
  BrowserControlView,
  FileIntelligenceView,
  SettingsAdminView,
} from "./modules/OperationsModules";
import { FaceRecognitionView, SecuritySentinelView } from "./modules/SentinelModules";
import { apiRequest, getStoredToken, setStoredToken } from "./services/api";
import type {
  CoreVisualState,
  LiveTelemetry,
  ModuleId,
  SentinelState,
  SystemCapabilities,
  UserProfileInfo,
} from "./types/aether";

interface MeResponse {
  user: UserProfileInfo;
  session: {
    id: string;
    is_locked: boolean;
    lock_reason: string | null;
    sentinel: SentinelState;
  };
}

export function App() {
  const [user, setUser] = useState<UserProfileInfo | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const [lockReason, setLockReason] = useState<string | undefined>(undefined);
  const [activeModule, setActiveModule] = useState<ModuleId>("command-centre");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [telemetry, setTelemetry] = useState<LiveTelemetry | null>(null);
  const [sentinel, setSentinel] = useState<SentinelState | null>(null);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);
  const [coreState, setCoreState] = useState<CoreVisualState>("IDLE");
  const [perspective3D, setPerspective3D] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [performanceMode, setPerformanceMode] = useState(false);

  const handleLockedError = useCallback((reason: string) => {
    setIsLocked(true);
    setLockReason(reason);
    setCoreState("LOCKED");
  }, []);

  const loadSession = useCallback(async () => {
    setAuthLoading(true);
    try {
      const caps = await apiRequest<SystemCapabilities>("/api/v1/system/capabilities");
      setCapabilities(caps);
    } catch {
      // backend offline
    }

    if (!getStoredToken()) {
      setUser(null);
      setAuthLoading(false);
      return;
    }

    try {
      const me = await apiRequest<MeResponse>("/api/v1/auth/me");
      setUser(me.user);
      setIsLocked(me.session.is_locked);
      setLockReason(me.session.lock_reason || undefined);
      setSentinel(me.session.sentinel);
      setPerspective3D(me.user.perspective_3d ?? true);
      setReducedMotion(
        me.user.reduced_motion ?? window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
      );
      setPerformanceMode(me.user.performance_mode ?? false);
      setCoreState(me.session.is_locked ? "LOCKED" : "IDLE");
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Authenticated WebSocket telemetry & Sentinel stream
  useEffect(() => {
    const token = getStoredToken();
    if (!user || !token) return;
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${window.location.host}/ws/stream?token=${encodeURIComponent(token)}`);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          type: string;
          payload?: { telemetry?: LiveTelemetry; sentinel?: SentinelState; session_locked?: boolean };
        };
        if (msg.type === "telemetry_tick" && msg.payload) {
          if (msg.payload.telemetry) setTelemetry(msg.payload.telemetry);
          if (msg.payload.sentinel) setSentinel(msg.payload.sentinel);
          if (typeof msg.payload.session_locked === "boolean") {
            setIsLocked(msg.payload.session_locked);
            if (msg.payload.session_locked) setCoreState("LOCKED");
          }
        }
      } catch {
        // ignore parse glitch
      }
    };
    return () => ws.close();
  }, [user]);

  const handleManualLock = async () => {
    try {
      await apiRequest("/api/v1/sentinel/lock", { method: "POST" });
      handleLockedError("Manual operator lock");
    } catch {
      handleLockedError("Manual operator lock");
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setIsLocked(false);
  };

  const handleUpdateUiSettings = async (patch: {
    perspective_3d?: boolean;
    reduced_motion?: boolean;
    performance_mode?: boolean;
    display_name?: string;
    callsign?: string;
  }) => {
    if (typeof patch.perspective_3d === "boolean") setPerspective3D(patch.perspective_3d);
    if (typeof patch.reduced_motion === "boolean") setReducedMotion(patch.reduced_motion);
    if (typeof patch.performance_mode === "boolean") setPerformanceMode(patch.performance_mode);
    await apiRequest("/api/v1/settings/hud", { method: "PUT", body: JSON.stringify(patch) }, handleLockedError);
    if (user) {
      setUser({
        ...user,
        display_name: patch.display_name ?? user.display_name,
        callsign: patch.callsign ?? user.callsign,
      });
    }
  };

  if (authLoading) {
    return (
      <div className="hud-micro-grid flex min-h-screen items-center justify-center">
        <div className="font-hud animate-pulse text-sm tracking-[0.28em] text-[#00E5FF]">
          INITIALIZING AETHER COMMAND CORE...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPortal mode="login" onAuthenticated={loadSession} />;
  }

  const activeMeta = ALL_MODULES.find((m) => m.id === activeModule) || ALL_MODULES[0];

  return (
    <div className="hud-micro-grid relative min-h-screen overflow-x-hidden text-[#E6F8FF]">
      <ParticleBackground reducedMotion={reducedMotion} performanceMode={performanceMode} />

      {isLocked && (
        <AuthPortal
          mode="locked"
          lockReason={lockReason}
          graceCountdown={sentinel?.remaining_grace_seconds}
          userEmail={user.email}
          onAuthenticated={() => {
            setIsLocked(false);
            setLockReason(undefined);
            setCoreState("IDLE");
            loadSession();
          }}
        />
      )}

      {/* Top Tactical Header */}
      <header className="relative z-30 border-b border-[#00E5FF]/20 bg-[#04070D]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2 px-4 py-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveModule("command-centre")}
              className="font-hud flex items-center gap-2 text-sm font-bold tracking-[0.22em] text-[#00E5FF]"
            >
              <span className="h-2.5 w-2.5 rotate-45 border border-[#00E5FF] bg-[#00E5FF]/40" />
              AETHER
            </button>
            <span className="font-mono-tech hidden text-[11px] text-[#6E92A6] sm:inline">
              // {activeMeta.label.toUpperCase()}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {sentinel?.remaining_grace_seconds ? (
              <span className="font-mono-tech animate-pulse rounded border border-[#FF2A2A] bg-[#FF2A2A]/20 px-2.5 py-1 text-[11px] text-[#FF8A8A]">
                AUTO-LOCK IN {sentinel.remaining_grace_seconds.toFixed(1)}s
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setActiveModule("security")}
                className="font-mono-tech flex items-center gap-1 rounded border border-[#00E5FF]/35 bg-[#08101C] px-2.5 py-1 text-[11px] text-[#9ED6EC] hover:border-[#00E5FF]"
              >
                <Shield className="h-3.5 w-3.5 text-[#00FFA3]" />
                {sentinel?.state || "SECURE"}
              </button>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="font-mono-tech flex items-center gap-1 rounded border border-[#00E5FF]/35 bg-[#08101C] px-2.5 py-1 text-[11px] text-[#00E5FF]"
            >
              MODULES (20) <ChevronDown className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={handleManualLock}
              title="Lock Session Immediately"
              className="font-mono-tech flex items-center gap-1 rounded border border-[#FFB020]/50 bg-[#FF5500]/15 px-2.5 py-1 text-[11px] text-[#FFB020]"
            >
              <Lock className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Logout"
              className="font-mono-tech flex items-center gap-1 rounded border border-[#FF2A2A]/40 bg-[#FF2A2A]/10 px-2.5 py-1 text-[11px] text-[#FF8A8A]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* All 20 Modules Matrix Drawer */}
        <AnimatePresence>
          {drawerOpen && (
            <motion.div
              initial={reducedMotion ? undefined : { opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -12 }}
              className="border-t border-[#00E5FF]/25 bg-[#04070D]/95 p-4 backdrop-blur-xl"
            >
              <div className="mx-auto max-w-[1640px]">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-hud text-xs tracking-widest text-[#00E5FF]">20 COMMAND MODULES</span>
                  <button type="button" onClick={() => setDrawerOpen(false)} className="text-[#7DA7BE] hover:text-white">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-5">
                  {ALL_MODULES.map((m) => {
                    const Icon = m.icon;
                    const active = m.id === activeModule;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setActiveModule(m.id);
                          setDrawerOpen(false);
                        }}
                        className={`flex items-center gap-2 rounded border px-3 py-2 text-left text-xs transition ${
                          active
                            ? "border-[#00E5FF] bg-[#00E5FF]/20 text-white"
                            : "border-[#00E5FF]/20 bg-[#08101C]/85 text-[#9CC7DB] hover:border-[#00E5FF]/60 hover:text-white"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                        <div className="min-w-0">
                          <div className="truncate font-medium">{m.label}</div>
                          <div className="font-mono-tech text-[9px] text-[#6E92A6]">{m.group}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Active Module Stage */}
      <main className="relative z-10">
        {activeModule === "command-centre" && (
          <CommandCentreView
            user={user}
            telemetry={telemetry}
            sentinel={sentinel}
            capabilities={capabilities}
            coreState={coreState}
            setCoreState={setCoreState}
            perspective3D={perspective3D}
            reducedMotion={reducedMotion}
            onNavigate={setActiveModule}
            onLockNow={handleManualLock}
            onLockedError={handleLockedError}
          />
        )}
        {activeModule === "ai-assistant" && <AiAssistantView onLockedError={handleLockedError} setCoreState={setCoreState} />}
        {activeModule === "ai-models" && <AiModelControlView onLockedError={handleLockedError} />}
        {activeModule === "agents" && <AgentCommandView onLockedError={handleLockedError} />}
        {activeModule === "voice" && (
          <VoiceIntelligenceView
            onLockedError={handleLockedError}
            setCoreState={setCoreState}
            onNavigate={setActiveModule}
            onLockTriggered={handleLockedError}
          />
        )}
        {activeModule === "gestures" && <GestureIntelligenceView onLockedError={handleLockedError} onNavigate={setActiveModule} />}
        {activeModule === "face-recognition" && <FaceRecognitionView onLockedError={handleLockedError} />}
        {activeModule === "security" && (
          <SecuritySentinelView onLockedError={handleLockedError} onLockTriggered={handleLockedError} sentinel={sentinel} />
        )}
        {activeModule === "devices" && <DeviceEcosystemView onLockedError={handleLockedError} />}
        {activeModule === "smart-home" && <SmartHomeView onLockedError={handleLockedError} />}
        {activeModule === "gmail" && <GmailCommandView onLockedError={handleLockedError} />}
        {activeModule === "calendar" && <CalendarCommandView onLockedError={handleLockedError} />}
        {activeModule === "integrations" && <DigitalIntegrationsView onLockedError={handleLockedError} />}
        {activeModule === "automation" && <AutomationStudioView onLockedError={handleLockedError} />}
        {activeModule === "memory" && <PersonalMemoryView onLockedError={handleLockedError} />}
        {activeModule === "files" && <FileIntelligenceView onLockedError={handleLockedError} />}
        {activeModule === "browser" && <BrowserControlView onLockedError={handleLockedError} />}
        {activeModule === "activity" && <ActivityTimelineView onLockedError={handleLockedError} />}
        {activeModule === "analytics" && (
          <AnalyticsDiagnosticsView onLockedError={handleLockedError} telemetry={telemetry} capabilities={capabilities} />
        )}
        {activeModule === "settings" && (
          <SettingsAdminView
            user={user}
            perspective3D={perspective3D}
            reducedMotion={reducedMotion}
            performanceMode={performanceMode}
            onUpdateUiSettings={handleUpdateUiSettings}
            onLockedError={handleLockedError}
          />
        )}
      </main>

      <TacticalDock
        activeModule={activeModule}
        onSelect={(id) => {
          setActiveModule(id);
          setDrawerOpen(false);
        }}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
      />
    </div>
  );
}

export default App;
