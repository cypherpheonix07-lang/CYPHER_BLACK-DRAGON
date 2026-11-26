import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, ChevronDown, Lock, LogOut, Menu, Shield, X } from "lucide-react";
import { parseModuleFromHash, syncHashToModule } from "./app/router";
import { AuthPortal } from "./components/AuthPortal";
import { ParticleBackground } from "./components/ParticleBackground";
import { SidebarNav } from "./components/SidebarNav";
import { DataFreshnessBadge } from "./components/status/DataFreshnessBadge";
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
import { realtimeManager } from "./services/realtime/connectionManager";
import { useHudStore } from "./stores/hudStore";
import { SceneTransition } from "./three";
import type {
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);
  const [perspective3D, setPerspective3D] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [performanceMode, setPerformanceMode] = useState(false);

  const {
    activeModule,
    coreState,
    telemetry,
    sentinel,
    qualityTierOverride,
    sidebarCollapsed,
    immersiveMode,
    wsStatus,
    wsLastUpdatedAt,
    wsError,
    notifications,
    realtimeEvents,
    setActiveModule,
    setCoreState,
    setTelemetry,
    setSentinel,
    setSidebarCollapsed,
    setImmersiveMode,
    setWsConnection,
    pushRealtimeEvent,
    pushNotification,
    markNotificationsRead,
    clearNotifications,
  } = useHudStore();

  const navigateTo = useCallback(
    (mod: ModuleId) => {
      setActiveModule(mod);
      syncHashToModule(mod);
      setDrawerOpen(false);
      setMobileMenuOpen(false);
    },
    [setActiveModule]
  );

  useEffect(() => {
    const initial = parseModuleFromHash();
    setActiveModule(initial);
    const onHashChange = () => setActiveModule(parseModuleFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [setActiveModule]);

  const handleLockedError = useCallback(
    (reason: string) => {
      setIsLocked(true);
      setLockReason(reason);
      setCoreState("LOCKED");
      pushNotification({
        title: "Session Locked",
        detail: reason,
        severity: "critical",
      });
    },
    [setCoreState, pushNotification]
  );

  const loadSession = useCallback(async () => {
    setAuthLoading(true);
    apiRequest<SystemCapabilities>("/api/v1/system/capabilities")
      .then((caps) => setCapabilities(caps))
      .catch(() => {
        // capabilities fetch failed or backend offline
      });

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
  }, [setCoreState, setSentinel]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Real-time managed WebSocket connection with backoff heartbeat, deduplication, and reconnect resync
  useEffect(() => {
    const token = getStoredToken();
    if (!user || !token) {
      realtimeManager.disconnect();
      return;
    }

    const offStatus = realtimeManager.onStatus((status, info) => {
      setWsConnection(status, info.lastUpdatedAt, info.error);
    });

    const offResync = realtimeManager.onResync(() => {
      loadSession();
      pushNotification({
        title: "Realtime Link Restored",
        detail: "Synchronized active session and Sentinel state.",
        severity: "info",
      });
    });

    const offEvents = realtimeManager.subscribe("*", (env) => {
      pushRealtimeEvent(env);

      if (env.event === "system.telemetry.updated") {
        const p = env.payload as { telemetry?: LiveTelemetry };
        if (p.telemetry) setTelemetry(p.telemetry);
      } else if (
        env.event === "security.presence.updated" ||
        env.event === "security.lock.grace_started"
      ) {
        const p = env.payload as { sentinel?: SentinelState; session_locked?: boolean };
        if (p.sentinel) setSentinel(p.sentinel);
        if (env.event === "security.lock.grace_started") {
          setCoreState("WARNING");
        }
        if (typeof p.session_locked === "boolean") {
          setIsLocked(p.session_locked);
          if (p.session_locked) setCoreState("LOCKED");
        }
      } else if (env.event === "security.lock.activated") {
        handleLockedError(String(env.payload.reason || "Sentinel auto-lock engaged"));
      } else if (env.event === "security.alert.created" || env.event === "notification.created") {
        pushNotification({
          title: String(env.payload.title || env.event),
          detail: String(env.payload.message || env.payload.summary || "Live security event"),
          severity: env.event === "security.alert.created" ? "critical" : "info",
          timestamp: env.timestamp,
        });
      }
    });

    realtimeManager.connect(token, "stream");

    return () => {
      offStatus();
      offResync();
      offEvents();
      realtimeManager.disconnect();
    };
  }, [
    user,
    loadSession,
    setWsConnection,
    pushRealtimeEvent,
    pushNotification,
    setTelemetry,
    setSentinel,
    setCoreState,
    handleLockedError,
  ]);

  const handleManualLock = async () => {
    try {
      await apiRequest("/api/v1/sentinel/lock", { method: "POST" });
      handleLockedError("Manual operator lock");
    } catch {
      handleLockedError("Manual operator lock");
    }
  };

  const handleLogout = async () => {
    realtimeManager.disconnect();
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
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="hud-micro-grid relative min-h-screen overflow-x-hidden text-[#E6F8FF]">
      <ParticleBackground enabled={immersiveMode} reducedMotion={reducedMotion} performanceMode={performanceMode} />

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
      <header className="relative z-30 border-b border-[#00E5FF]/20 bg-[#04070D]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open mobile navigation menu"
              className="rounded border border-[#00E5FF]/35 bg-[#08101C] p-1.5 text-[#00E5FF] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigateTo("command-centre")}
              className="font-hud flex items-center gap-2 text-sm font-bold tracking-[0.22em] text-[#00E5FF]"
            >
              <span className="h-2.5 w-2.5 rotate-45 border border-[#00E5FF] bg-[#00E5FF]/40" />
              AETHER
            </button>
            <span className="font-mono-tech hidden text-[11px] text-[#6E92A6] sm:inline">
              // {activeMeta.label.toUpperCase()}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={immersiveMode}
              onClick={() => setImmersiveMode(!immersiveMode)}
              className={`font-mono-tech rounded border px-2 py-1 text-[10px] uppercase transition ${
                immersiveMode
                  ? "border-[#00E5FF] bg-[#00E5FF]/20 text-[#00E5FF]"
                  : "border-[#00E5FF]/30 bg-[#08101C] text-[#9ED6EC] hover:border-[#00E5FF]"
              }`}
            >
              {immersiveMode ? "IMMERSIVE 3D" : "STANDARD MODE"}
            </button>

            <DataFreshnessBadge
              source="LIVE BUS"
              lastUpdatedAt={wsLastUpdatedAt}
              connectionStatus={wsStatus}
              error={wsError}
            />

            {sentinel?.remaining_grace_seconds ? (
              <span className="font-mono-tech animate-pulse rounded border border-[#FF2A2A] bg-[#FF2A2A]/20 px-2.5 py-1 text-[11px] text-[#FF8A8A]">
                AUTO-LOCK IN {sentinel.remaining_grace_seconds.toFixed(1)}s
              </span>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo("security")}
                className="font-mono-tech flex items-center gap-1 rounded border border-[#00E5FF]/35 bg-[#08101C] px-2.5 py-1 text-[11px] text-[#9ED6EC] hover:border-[#00E5FF]"
              >
                <Shield className="h-3.5 w-3.5 text-[#00FFA3]" />
                {sentinel?.state || "SECURE"}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                if (!notifOpen) markNotificationsRead();
              }}
              aria-label="Notifications and event feed"
              className="font-mono-tech relative flex items-center gap-1 rounded border border-[#00E5FF]/35 bg-[#08101C] px-2.5 py-1 text-[11px] text-[#00E5FF]"
            >
              <Bell className="h-3.5 w-3.5" />
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#FF5500] px-1.5 text-[9px] text-white">{unreadCount}</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="font-mono-tech hidden items-center gap-1 rounded border border-[#00E5FF]/35 bg-[#08101C] px-2.5 py-1 text-[11px] text-[#00E5FF] sm:flex"
            >
              MODULES (20) <ChevronDown className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={handleManualLock}
              title="Lock Session Immediately"
              aria-label="Lock session immediately"
              className="font-mono-tech flex items-center gap-1 rounded border border-[#FFB020]/50 bg-[#FF5500]/15 px-2.5 py-1 text-[11px] text-[#FFB020]"
            >
              <Lock className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Logout"
              aria-label="Logout"
              className="font-mono-tech flex items-center gap-1 rounded border border-[#FF2A2A]/40 bg-[#FF2A2A]/10 px-2.5 py-1 text-[11px] text-[#FF8A8A]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Stale-data / Reconnect Notice Bar */}
        {(wsStatus === "reconnecting" || wsStatus === "error") && (
          <div className="font-mono-tech border-t border-[#FFB020]/30 bg-[#FF5500]/15 px-4 py-1 text-center text-[11px] text-[#FFE0A3]">
            {wsError || "Realtime stream reconnecting — showing last verified state"}
          </div>
        )}

        {/* Notifications & Event Stream Drawer */}
        <AnimatePresence>
          {notifOpen && (
            <motion.div
              initial={reducedMotion ? undefined : { opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -10 }}
              className="border-t border-[#00E5FF]/25 bg-[#04070D]/95 p-4 backdrop-blur-xl"
            >
              <div className="mx-auto grid max-w-[1640px] grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-hud text-xs text-[#00E5FF]">OPERATOR NOTIFICATIONS ({notifications.length})</span>
                    <button
                      type="button"
                      onClick={clearNotifications}
                      className="font-mono-tech text-[10px] text-[#8DA6B8] hover:text-white"
                    >
                      CLEAR
                    </button>
                  </div>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="font-mono-tech text-[11px] text-[#6D93A8]">No live alerts or notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="rounded border border-[#00E5FF]/20 bg-[#08101C] p-2 text-xs">
                          <div className="font-semibold text-[#EAF7FF]">{n.title}</div>
                          <div className="font-mono-tech text-[10px] text-[#8DA6B8]">{n.detail}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-hud text-xs text-[#FFB020]">REALTIME EVENT STREAM ({realtimeEvents.length})</span>
                    <button type="button" onClick={() => setNotifOpen(false)} className="text-[#8DA6B8] hover:text-white">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="max-h-48 space-y-1 overflow-y-auto">
                    {realtimeEvents.slice(0, 12).map((ev) => (
                      <div key={ev.event_id} className="font-mono-tech flex justify-between rounded border border-[#00E5FF]/15 bg-[#08101C]/80 px-2 py-1 text-[10px]">
                        <span className="text-[#00E5FF]">{ev.event}</span>
                        <span className="text-[#6D93A8]">{new Date(ev.timestamp).toLocaleTimeString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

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
                        onClick={() => navigateTo(m.id)}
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

      {/* Main Responsive Shell: Collapsible Sidebar + Active Module Stage */}
      <div className="relative z-10 mx-auto flex max-w-[1680px] items-start gap-3 px-2 pt-2 sm:px-3">
        <SidebarNav
          activeModule={activeModule}
          collapsed={sidebarCollapsed}
          mobileOpen={mobileMenuOpen}
          onSelect={navigateTo}
          onToggleCollapsed={() => setSidebarCollapsed(!sidebarCollapsed)}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="min-w-0 flex-1">
          <SceneTransition transitionKey={activeModule} reducedMotion={reducedMotion}>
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
                performanceMode={performanceMode}
                qualityOverride={qualityTierOverride}
                onNavigate={navigateTo}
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
                onNavigate={navigateTo}
                onLockTriggered={handleLockedError}
              />
            )}
            {activeModule === "gestures" && <GestureIntelligenceView onLockedError={handleLockedError} onNavigate={navigateTo} />}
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
          </SceneTransition>
        </main>
      </div>

      <TacticalDock
        activeModule={activeModule}
        onSelect={navigateTo}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
      />
    </div>
  );
}

export default App;
