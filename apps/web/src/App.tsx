import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { parseModuleFromHash, syncHashToModule } from "./app/router";
import { AuthPortal } from "./components/AuthPortal";
import { CommandPalette, NotificationCenter } from "./components/console/SystemConsolePrimitives";
import { TopNavigation } from "./components/navigation/TopNavigation";
import { ParticleBackground } from "./components/ParticleBackground";
import { SidebarNav } from "./components/SidebarNav";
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
  PersonalMemoryView,
} from "./modules/IntelligenceModules";
import { GestureIntelligenceView, VoiceIntelligenceView } from "./modules/MultimodalModules";
import {
  ActivityTimelineView,
  AutomationStudioView,
  BrowserControlView,
  FileIntelligenceView,
  SettingsAdminView,
} from "./modules/OperationsModules";
import { FaceRecognitionView, SecuritySentinelView } from "./modules/SentinelModules";
import { AiProvidersPage } from "./pages/AiProvidersPage";
import { ApiTestingLabPage } from "./pages/ApiTestingLabPage";
import { GitHubExplorerPage } from "./pages/GitHubExplorerPage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { RepositoryEngineeringLabPage } from "./pages/RepositoryEngineeringLabPage";
import { LiveConsolePage, SystemMonitorPage } from "./pages/SystemAndConsolePages";
import { apiRequest, getStoredToken, setStoredToken } from "./services/api";
import { realtimeManager } from "./services/realtime/connectionManager";
import { useHudStore } from "./stores/hudStore";
import { SceneTransition } from "./three";
import type {
  LiveTelemetry,
  ModuleId,
  ProviderHealthSnapshot,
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
    commandPaletteOpen,
    accentColor,
    wsStatus,
    wsLastUpdatedAt,
    wsError,
    notifications,
    setActiveModule,
    setCoreState,
    setTelemetry,
    setSentinel,
    setProviderHealth,
    setSidebarCollapsed,
    setImmersiveMode,
    setCommandPaletteOpen,
    setWsConnection,
    pushRealtimeEvent,
    pushNotification,
    markNotificationsRead,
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
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen(true);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [setActiveModule, setCommandPaletteOpen]);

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
      .catch(() => {});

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

      apiRequest<{ providers: ProviderHealthSnapshot[] }>("/api/v1/providers/health")
        .then((h) => setProviderHealth(h.providers))
        .catch(() => {});
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, [setCoreState, setSentinel, setProviderHealth]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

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
        if (env.event === "security.lock.grace_started") setCoreState("WARNING");
        if (typeof p.session_locked === "boolean") {
          setIsLocked(p.session_locked);
          if (p.session_locked) setCoreState("LOCKED");
        }
      } else if (env.event === "provider.health.updated") {
        apiRequest<{ providers: ProviderHealthSnapshot[] }>("/api/v1/providers/health")
          .then((h) => setProviderHealth(h.providers))
          .catch(() => {});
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
    setProviderHealth,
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
        <div className="font-hud animate-pulse text-sm tracking-[0.28em] text-[#00D9F5]">
          INITIALIZING AETHER COMMAND CORE...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPortal mode="login" onAuthenticated={loadSession} />;
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="hud-micro-grid relative min-h-screen overflow-x-hidden text-[#EAF7FC]">
      <ParticleBackground
        enabled={immersiveMode}
        reducedMotion={reducedMotion}
        performanceMode={performanceMode}
        accentHex={accentColor}
      />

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

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={navigateTo}
      />

      <TopNavigation
        activeModule={activeModule}
        onNavigate={navigateTo}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        immersiveMode={immersiveMode}
        onToggleImmersive={() => setImmersiveMode(!immersiveMode)}
        wsStatus={wsStatus}
        wsLastUpdatedAt={wsLastUpdatedAt}
        wsError={wsError}
        sentinel={sentinel}
        unreadCount={unreadCount}
        onToggleNotifications={() => {
          setNotifOpen((v) => !v);
          if (!notifOpen) markNotificationsRead();
        }}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onLockNow={handleManualLock}
        onLogout={handleLogout}
      />

      <NotificationCenter open={notifOpen} onClose={() => setNotifOpen(false)} />

      {/* All 25 Modules Matrix Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={reducedMotion ? undefined : { opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -12 }}
            className="relative z-30 border-b border-[#263944] bg-[#090F16]/95 p-4 backdrop-blur-xl"
          >
            <div className="mx-auto max-w-[1640px]">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-hud text-xs tracking-widest text-[#EAF7FC]">
                  ALL SYSTEM MODULES ({ALL_MODULES.length})
                </span>
                <button type="button" onClick={() => setDrawerOpen(false)} className="text-[#8BA4B3] hover:text-white">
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
                      className={`flex items-center gap-2 rounded-[2px] border px-3 py-2 text-left text-xs transition ${
                        active
                          ? "border-[#00D9F5] bg-[#168BFF]/25 text-white"
                          : "border-[#263944] bg-[#101820] text-[#8BA4B3] hover:border-[#00D9F5]/60 hover:text-white"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-[#00D9F5]" />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{m.label}</div>
                        <div className="font-mono-tech text-[9px] text-[#506471]">{m.group}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Responsive Shell: Left Vertical Sidebar + Active Module Stage */}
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
            {activeModule === "ai-models" && <AiProvidersPage onLockedError={handleLockedError} onNavigate={navigateTo} />}
            {activeModule === "api-testing-lab" && <ApiTestingLabPage onLockedError={handleLockedError} />}
            {activeModule === "agents" && <AgentCommandView onLockedError={handleLockedError} />}
            {activeModule === "github-explorer" && <GitHubExplorerPage onLockedError={handleLockedError} />}
            {activeModule === "repo-engineering-lab" && <RepositoryEngineeringLabPage onLockedError={handleLockedError} />}
            {activeModule === "projects" && <ProjectsPage onLockedError={handleLockedError} />}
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
            {activeModule === "live-console" && <LiveConsolePage />}
            {activeModule === "analytics" && (
              <SystemMonitorPage onLockedError={handleLockedError} telemetry={telemetry} capabilities={capabilities} />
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
