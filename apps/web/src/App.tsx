import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { parseModuleFromHash, syncHashToModule } from "./app/router";
import { AuthPortal } from "./components/auth/AuthPortal";
import { WelcomeSequence } from "./components/welcome/WelcomeSequence";
import { useAgentStore } from "./stores/cognitiveAgentStore";
import { apiRequest, getStoredToken, setStoredToken } from "./services/api";
import { cognitiveOsApi } from "./services/cognitiveOsApi";
import { realtimeManager } from "./services/realtime/connectionManager";
import { applyPaletteToDocument, useAetherThemeStore } from "./stores/aetherThemeStore";
import { useHudStore } from "./stores/hudStore";
import type {
  LiveTelemetry,
  ModuleId,
  ProviderHealthSnapshot,
  SentinelState,
  SystemCapabilities,
  UserProfileInfo,
} from "./types/aether";

const LazyCognitiveOsWorkspace = lazy(() => import("./app/CognitiveOsWorkspace"));

const WELCOME_SEEN_KEY = "aether_welcome_seen_v1";

const LOCAL_DISPLAY_OPERATOR: UserProfileInfo = {
  id: "local-operator",
  email: "",
  username: "commander",
  role: "operator",
  display_name: "Commander",
  callsign: "COMMANDER",
  perspective_3d: true,
  reduced_motion: false,
  performance_mode: false,
};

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
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.sessionStorage.getItem(WELCOME_SEEN_KEY) !== "1";
    } catch {
      return true;
    }
  });
  const [isLocked, setIsLocked] = useState(false);
  const [lockReason, setLockReason] = useState<string | undefined>(undefined);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);
  const [perspective3D, setPerspective3D] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
  const [performanceMode, setPerformanceMode] = useState(false);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [specialistsCount, setSpecialistsCount] = useState(5);
  const [activeSessionsCount, setActiveSessionsCount] = useState(0);
  const [voiceReady, setVoiceReady] = useState(false);
  const sessionSeqRef = useRef(0);

  const palette = useAetherThemeStore((s) => s.palette);

  const {
    activeModule,
    coreState,
    telemetry,
    sentinel,
    providerHealth,
    commandPaletteOpen,
    wsStatus,
    setActiveModule,
    setCoreState,
    setTelemetry,
    setSentinel,
    setProviderHealth,
    setCommandPaletteOpen,
    setWsConnection,
    pushRealtimeEvent,
    pushNotification,
  } = useHudStore();

  useEffect(() => {
    applyPaletteToDocument(palette);
  }, [palette]);

  const navigateTo = useCallback(
    (mod: ModuleId) => {
      const target = mod === "hud" ? "command-centre" : mod;
      setActiveModule(target);
      syncHashToModule(target);
    },
    [setActiveModule]
  );

  const handleCompleteWelcome = useCallback(() => {
    setShowWelcome(false);
    try {
      window.sessionStorage.setItem(WELCOME_SEEN_KEY, "1");
    } catch {
      // sessionStorage may be blocked
    }
  }, []);

  const handleReplayWelcome = useCallback(() => {
    setShowWelcome(true);
  }, []);

  useEffect(() => {
    const initial = parseModuleFromHash();
    setActiveModule(initial === "hud" ? "command-centre" : initial);
    const onHashChange = () => {
      const next = parseModuleFromHash();
      setActiveModule(next === "hud" ? "command-centre" : next);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [setActiveModule]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen(true);
      }
      if (e.key === "Escape" && authModalOpen) {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [setCommandPaletteOpen, authModalOpen]);

  // Probe unauthenticated voice capability once for honest welcome readiness
  useEffect(() => {
    const hasBrowserSpeech =
      typeof window !== "undefined" &&
      ("speechSynthesis" in window || "SpeechRecognition" in window || "webkitSpeechRecognition" in window);
    apiRequest<{ python_mic_available?: boolean; local_tts_available?: boolean }>("/api/v1/voice/capabilities")
      .then((c) => setVoiceReady(Boolean(c.python_mic_available || c.local_tts_available || hasBrowserSpeech)))
      .catch(() => setVoiceReady(hasBrowserSpeech));
  }, []);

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

  const refreshOverviewCounts = useCallback(() => {
    cognitiveOsApi
      .getOverview(handleLockedError)
      .then((ov) => {
        setPendingApprovalsCount(ov.fleet.pending_approvals);
        setSpecialistsCount(ov.fleet.specialists_count || 5);
        setActiveSessionsCount(ov.active_sessions || 1);
      })
      .catch(() => {});
  }, [handleLockedError]);

  const loadSession = useCallback(async () => {
    const seq = ++sessionSeqRef.current;
    if (!getStoredToken()) {
      setUser(null);
      setActiveSessionsCount(0);
      return;
    }

    try {
      const me = await apiRequest<MeResponse>("/api/v1/auth/me");
      if (sessionSeqRef.current !== seq) return;
      setUser(me.user);
      setAuthModalOpen(false);
      setIsLocked(me.session.is_locked);
      setLockReason(me.session.lock_reason || undefined);
      setSentinel(me.session.sentinel);
      setPerspective3D(me.user.perspective_3d ?? true);
      setReducedMotion(
        me.user.reduced_motion ?? window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
      );
      setPerformanceMode(me.user.performance_mode ?? false);
      setCoreState(me.session.is_locked ? "LOCKED" : "IDLE");

      apiRequest<SystemCapabilities>("/api/v1/system/capabilities")
        .then((caps) => {
          if (sessionSeqRef.current === seq) setCapabilities(caps);
        })
        .catch(() => {});
      apiRequest<{ providers: ProviderHealthSnapshot[] }>("/api/v1/providers/health")
        .then((h) => {
          if (sessionSeqRef.current === seq) setProviderHealth(h.providers);
        })
        .catch(() => {});
      refreshOverviewCounts();
    } catch {
      if (sessionSeqRef.current !== seq) return;
      setStoredToken(null);
      setUser(null);
      setCapabilities(null);
      setProviderHealth([]);
      setTelemetry(null);
      setSentinel(null);
      setActiveSessionsCount(0);
    }
  }, [setCoreState, setSentinel, setTelemetry, setProviderHealth, refreshOverviewCounts]);

  useEffect(() => {
    if (!getStoredToken()) return;
    queueMicrotask(() => {
      void loadSession();
    });
  }, [loadSession]);

  useEffect(() => {
    if (!user) return;
    refreshOverviewCounts();
  }, [user, activeModule, refreshOverviewCounts]);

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
      } else if (
        env.event === "user_message_received" ||
        env.event === "intent_classified" ||
        env.event === "task_created" ||
        env.event === "agent_selected" ||
        env.event === "agent_started" ||
        env.event === "agent_progress" ||
        env.event === "approval_required" ||
        env.event === "tool_completed" ||
        env.event === "agent_completed" ||
        env.event === "response_generated" ||
        env.event === "task_cancelled"
      ) {
        const store = useAgentStore.getState();
        const agentId = String(env.payload.agent_id || "personal_assistant");
        if (env.event === "approval_required") {
          store.setState("alert");
          store.setStatusBanner(`Approval required (${agentId}): ${String(env.payload.action || "pending")}`);
          refreshOverviewCounts();
        } else if (env.event === "task_cancelled") {
          store.setState("idle");
          store.setStatusBanner(`Task cancelled by operator (${agentId}).`);
          refreshOverviewCounts();
        } else if (env.event === "agent_completed" || env.event === "response_generated") {
          store.setState("idle");
          store.setStatusBanner(`Agent ${agentId} completed via ${String(env.payload.provider || "gateway")}.`);
          refreshOverviewCounts();
        } else {
          store.setState("thinking");
          store.triggerModuleEvent(0, agentId, `${env.event} (${String(env.payload.status || "running")})`);
          if (env.event === "task_created") {
            refreshOverviewCounts();
          }
        }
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
    refreshOverviewCounts,
  ]);

  const handleManualLock = async () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    try {
      await apiRequest("/api/v1/sentinel/lock", { method: "POST" });
      handleLockedError("Manual operator lock");
    } catch {
      handleLockedError("Manual operator lock");
    }
  };

  const handleLogout = async () => {
    sessionSeqRef.current += 1;
    realtimeManager.disconnect();
    try {
      await apiRequest("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setIsLocked(false);
    setLockReason(undefined);
    setCapabilities(null);
    setProviderHealth([]);
    setTelemetry(null);
    setSentinel(null);
    setPendingApprovalsCount(0);
    setActiveSessionsCount(0);
    setCoreState("OFFLINE");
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
    if (!user) return;
    await apiRequest("/api/v1/settings/hud", { method: "PUT", body: JSON.stringify(patch) }, handleLockedError);
    setUser({
      ...user,
      display_name: patch.display_name ?? user.display_name,
      callsign: patch.callsign ?? user.callsign,
    });
  };

  const isAuthenticated = Boolean(user);
  const displayUser = user ?? LOCAL_DISPLAY_OPERATOR;
  const gatewayAvailable = providerHealth.some((p) => p.state === "connected");

  return (
    <>
      {showWelcome && (
        <WelcomeSequence
          onComplete={handleCompleteWelcome}
          operatorCallsign={user?.callsign}
          reducedMotion={reducedMotion}
          performanceMode={performanceMode}
          readiness={{
            backendConnected: isAuthenticated,
            voiceAvailable: voiceReady,
            gatewayAvailable,
            wsStatus,
          }}
        />
      )}

      {/* On-demand operator session modal — preserves real backend auth without gating the welcome experience */}
      {authModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Connect AETHER backend session"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAuthModalOpen(false);
          }}
        >
          <div className="relative w-full max-w-4xl">
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              aria-label="Close session dialog"
              className="aether-os-focus absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center border transition hover:opacity-100"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.4)",
                backgroundColor: "var(--os-bg-surface)",
                color: "var(--os-text-primary)",
              }}
            >
              <X className="h-4 w-4" />
            </button>
            <AuthPortal mode="login" onAuthenticated={loadSession} />
          </div>
        </div>
      )}

      <Suspense
        fallback={
          <div
            className="aether-mono flex min-h-screen items-center justify-center text-xs tracking-[0.26em]"
            style={{ backgroundColor: "var(--os-bg-canvas)", color: "rgb(var(--os-accent-rgb))" }}
          >
            LOADING COGNITIVE WORKSPACE...
          </div>
        }
      >
        <LazyCognitiveOsWorkspace
          user={displayUser}
          isAuthenticated={isAuthenticated}
          activeModule={activeModule}
          telemetry={telemetry}
          sentinel={sentinel}
          capabilities={capabilities}
          providerHealth={providerHealth}
          coreState={coreState}
          wsStatus={wsStatus}
          commandPaletteOpen={commandPaletteOpen}
          isLocked={isLocked}
          lockReason={lockReason}
          perspective3D={perspective3D}
          reducedMotion={reducedMotion}
          performanceMode={performanceMode}
          pendingApprovalsCount={pendingApprovalsCount}
          specialistsCount={specialistsCount}
          activeSessionsCount={activeSessionsCount}
          navigateTo={navigateTo}
          setCommandPaletteOpen={setCommandPaletteOpen}
          setCoreState={setCoreState}
          handleManualLock={handleManualLock}
          handleLogout={handleLogout}
          handleLockedError={handleLockedError}
          handleUpdateUiSettings={handleUpdateUiSettings}
          onReplayWelcome={handleReplayWelcome}
          onRequestAuth={() => setAuthModalOpen(true)}
          onUnlocked={() => {
            setIsLocked(false);
            setLockReason(undefined);
            setCoreState("IDLE");
            loadSession();
          }}
        />
      </Suspense>
    </>
  );
}

export default App;
