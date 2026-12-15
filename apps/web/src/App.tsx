import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { parseModuleFromHash, syncHashToModule } from "./app/router";
import { OsAuthScreen } from "./app/OsAuthScreen";
import { useAgentStore } from "./stores/cognitiveAgentStore";
import { apiRequest, getStoredToken, setStoredToken } from "./services/api";
import { cognitiveOsApi } from "./services/cognitiveOsApi";
import { realtimeManager } from "./services/realtime/connectionManager";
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
  const [authLoading, setAuthLoading] = useState(() => Boolean(getStoredToken()));
  const [isLocked, setIsLocked] = useState(false);
  const [lockReason, setLockReason] = useState<string | undefined>(undefined);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);
  const [perspective3D, setPerspective3D] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [performanceMode, setPerformanceMode] = useState(false);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [specialistsCount, setSpecialistsCount] = useState(5);
  const [activeSessionsCount, setActiveSessionsCount] = useState(1);

  const {
    activeModule,
    coreState,
    telemetry,
    sentinel,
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

  const navigateTo = useCallback(
    (mod: ModuleId) => {
      const target = mod === "hud" ? "command-centre" : mod;
      setActiveModule(target);
      syncHashToModule(target);
    },
    [setActiveModule]
  );

  useEffect(() => {
    const initial = parseModuleFromHash();
    setActiveModule(initial === "hud" ? "command-centre" : initial);
    const onHashChange = () => {
      const next = parseModuleFromHash();
      setActiveModule(next === "hud" ? "command-centre" : next);
    };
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
    if (!getStoredToken()) {
      setUser(null);
      setAuthLoading(false);
      return;
    }

    setAuthLoading(true);
    apiRequest<SystemCapabilities>("/api/v1/system/capabilities")
      .then((caps) => setCapabilities(caps))
      .catch(() => {});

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
      refreshOverviewCounts();
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, [setCoreState, setSentinel, setProviderHealth, refreshOverviewCounts]);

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
      <div
        className="aether-mono flex min-h-screen items-center justify-center text-xs tracking-[0.26em]"
        style={{ backgroundColor: "var(--os-bg-canvas)", color: "rgb(var(--os-accent-rgb))" }}
      >
        INITIALIZING AETHER COGNITIVE OS...
      </div>
    );
  }

  if (!user) {
    return <OsAuthScreen onAuthenticated={loadSession} />;
  }

  return (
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
        user={user}
        activeModule={activeModule}
        telemetry={telemetry}
        sentinel={sentinel}
        capabilities={capabilities}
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
        onUnlocked={() => {
          setIsLocked(false);
          setLockReason(undefined);
          setCoreState("IDLE");
          loadSession();
        }}
      />
    </Suspense>
  );
}

export default App;
