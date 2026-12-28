import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bot,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Database,
  Hand,
  History,
  Lock,
  MessageSquare,
  Mic,
  Network,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { ReactNode } from "react";
import { ApprovalDecisionCard } from "../os/AffectAgentCards";
import { OsSparkline } from "../os/OsCharts";
import { CameraConsentModal } from "../gesture/CameraConsentModal";
import { CameraPreviewPip } from "../gesture/CameraPreviewPip";
import { GestureReticle } from "../gesture/GestureReticle";
import { useGesture } from "../../gesture/useGesture";
import { CAPTURE_PRESETS, type GestureEvent } from "../../gesture/protocol";
import { useGestureStore } from "../../stores/gestureStore";
import { cognitiveOsApi, type AgentListResponse, type OverviewResponse, type UsageSummaryResponse } from "../../services/cognitiveOsApi";
import { apiRequest, getStoredToken } from "../../services/api";
import type { WsConnectionStatus } from "../../services/realtime/connectionManager";
import { useAgentStore } from "../../stores/cognitiveAgentStore";
import { useHudStore } from "../../stores/hudStore";
import { AetherScene } from "../../three/core/AetherScene";
import { resolveAetherCoreState } from "../../three/core/CoreStateController";
import type { CoreVisualState, LiveTelemetry, ModuleId, ProviderHealthSnapshot, UserProfileInfo } from "../../types/aether";
import { SystemStatusHUD } from "./SystemStatusHUD";
import { VoiceCommandBar } from "./VoiceCommandBar";
import "../../styles/aether-command-centre.css";

interface VoiceCaps {
  python_mic_available: boolean;
  local_tts_available: boolean;
  offline_stt_note: string;
  elevenlabs?: {
    configured: boolean;
    has_default_voice_id: boolean;
    default_voice_id: string | null;
    model_id: string;
    voice_clone_supported: boolean;
  };
}

interface ConversationSummary {
  id: string;
  title: string;
  updated_at?: string;
}

const PRIMARY_HUB_ORDER: ModuleId[] = [
  "command-centre",
  "agents",
  "approvals",
  "tasks",
  "schedules",
  "usage",
];

function CollapsiblePanel({
  title,
  index,
  badge,
  badgeTone = "neutral",
  action,
  defaultOpen = true,
  targetId,
  gestureTier = "T0",
  openOverride,
  onToggleOverride,
  highlighted = false,
  t2Focused = false,
  children,
}: {
  title: string;
  index: string;
  badge?: string;
  badgeTone?: "neutral" | "ok" | "warn" | "crit";
  action?: ReactNode;
  defaultOpen?: boolean;
  targetId?: string;
  gestureTier?: "T0" | "T1" | "T2";
  openOverride?: boolean;
  onToggleOverride?: () => void;
  highlighted?: boolean;
  t2Focused?: boolean;
  children: ReactNode;
}) {
  const [localOpen, setLocalOpen] = useState(defaultOpen);
  const open = openOverride !== undefined ? openOverride : localOpen;
  const toggle = onToggleOverride ?? (() => setLocalOpen((v) => !v));

  return (
    <section
      className="aether-cc-panel"
      data-gesture-target={targetId}
      data-gesture-tier={targetId ? gestureTier : undefined}
      data-gesture-highlighted={highlighted ? "1" : "0"}
      data-t2-focused={t2Focused ? "1" : "0"}
    >
      <header className="aether-cc-panel-head">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="aether-cc-panel-toggle aether-os-focus"
        >
          {open ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronRight className="h-3 w-3 shrink-0" />}
          <span className="aether-cc-index">{index}</span>
          <h2>{title}</h2>
        </button>
        <div className="flex shrink-0 items-center gap-1.5">
          {action}
          {badge && <span className={`aether-cc-badge is-${badgeTone}`}>{badge}</span>}
        </div>
      </header>
      {open && <div className="aether-cc-panel-body">{children}</div>}
    </section>
  );
}

function MetricBar({
  label,
  percent,
  value,
  detail,
}: {
  label: string;
  percent: number | null;
  value: string;
  detail?: string;
}) {
  const safePercent = percent === null ? 0 : Math.min(100, Math.max(0, percent));
  const tone = safePercent >= 90 ? "critical" : safePercent >= 72 ? "warning" : "normal";
  return (
    <div className="aether-metric-row">
      <div className="flex items-end justify-between gap-2">
        <span className="aether-metric-label">{label}</span>
        <span className="aether-metric-value">{value}</span>
      </div>
      <div
        className="aether-metric-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? 0}
      >
        <span className={`aether-metric-fill ${tone}`} style={{ width: `${safePercent}%` }} />
      </div>
      {detail && <div className="aether-metric-detail">{detail}</div>}
    </div>
  );
}

function StatusRow({
  label,
  status,
  tone = "neutral",
  detail,
}: {
  label: string;
  status: string;
  tone?: "ok" | "warn" | "crit" | "neutral";
  detail?: string;
}) {
  return (
    <div className="aether-cc-status-row">
      <div className="min-w-0">
        <span className="aether-cc-status-label">{label}</span>
        {detail && <small className="aether-cc-status-detail">{detail}</small>}
      </div>
      <span className={`aether-cc-status-pill is-${tone}`}>{status}</span>
    </div>
  );
}

function formatRate(value: number | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "N/A";
  return value >= 1024 ? `${(value / 1024).toFixed(2)} MB/s` : `${value.toFixed(0)} KB/s`;
}

function formatUptime(seconds: number | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return "N/A";
  const hours = Math.floor(seconds / 3600);
  const days = Math.floor(hours / 24);
  const minutes = Math.floor((seconds % 3600) / 60);
  return days > 0 ? `${days}d ${hours % 24}h` : hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

const SAVED_COMMANDS = [
  "Summarize current system telemetry and alerts",
  "Review pending operator approvals",
  "Check model gateway connectivity",
];

export interface CommandCentreProps {
  user: UserProfileInfo | null;
  isAuthenticated: boolean;
  telemetry: LiveTelemetry | null;
  coreState: CoreVisualState;
  wsStatus?: WsConnectionStatus;
  providerHealth?: ProviderHealthSnapshot[];
  reducedMotion?: boolean;
  performanceMode?: boolean;
  onNavigate: (mod: ModuleId) => void;
  onLockedError: (reason: string) => void;
  onReplayWelcome?: () => void;
  onRequestAuth?: () => void;
}

export function CommandCentre({
  user,
  isAuthenticated,
  telemetry,
  coreState,
  wsStatus = "disconnected",
  providerHealth = [],
  reducedMotion = false,
  performanceMode = false,
  onNavigate,
  onLockedError,
  onReplayWelcome,
  onRequestAuth,
}: CommandCentreProps) {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [agentsData, setAgentsData] = useState<AgentListResponse | null>(null);
  const [usage, setUsage] = useState<UsageSummaryResponse | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [voiceCaps, setVoiceCaps] = useState<VoiceCaps | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dispatching, setDispatching] = useState(false);
  const [voiceMode, setVoiceMode] = useState<"idle" | "listening" | "processing" | "speaking">("idle");
  const [audioLevel, setAudioLevel] = useState(0);
  const [pulseKey, setPulseKey] = useState(0);
  const [recentlyCompleted, setRecentlyCompleted] = useState(false);
  const [assistantEngaged, setAssistantEngaged] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const [consentModalOpen, setConsentModalOpen] = useState(false);
  const [lastResponse, setLastResponse] = useState<{ text: string; provider: string; agent: string } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [executionMode, setExecutionMode] = useState<"LOCAL" | "CLOUD">("LOCAL");
  const [interruptSeq, setInterruptSeq] = useState(0);
  const [muteToggleSeq, setMuteToggleSeq] = useState(0);
  const [panelOpen, setPanelOpen] = useState<Record<string, boolean>>({
    "panel-conversations": true,
    "panel-tasks": true,
    "panel-commands": false,
    "panel-activity": false,
    "panel-hand-tracking": true,
    "panel-models": true,
    "panel-fleet": false,
    "panel-resources": false,
    "panel-economics": false,
    "panel-schedules": false,
  });
  const abortRef = useRef<boolean>(false);
  const requestAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef<number>(0);
  const completedTimerRef = useRef<number | null>(null);
  const interruptedTimerRef = useRef<number | null>(null);
  const voiceModeRef = useRef<"idle" | "listening" | "processing" | "speaking">("idle");
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const speechStartMsRef = useRef<number>(0);

  const togglePanelById = useCallback((id: string) => {
    setPanelOpen((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const stopActiveAudio = () => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  useEffect(() => {
    voiceModeRef.current = voiceMode;
  }, [voiceMode]);

  useEffect(() => {
    return () => {
      if (completedTimerRef.current !== null) {
        window.clearTimeout(completedTimerRef.current);
      }
      if (interruptedTimerRef.current !== null) {
        window.clearTimeout(interruptedTimerRef.current);
      }
      stopActiveAudio();
    };
  }, []);

  const agentStoreState = useAgentStore((s) => s.state);
  const storeWsStatus = useHudStore((s) => s.wsStatus);
  const storeProviders = useHudStore((s) => s.providerHealth);
  const immersiveMode = useHudStore((s) => s.immersiveMode);
  const effectiveWsStatus = wsStatus !== "disconnected" ? wsStatus : storeWsStatus;
  const effectiveProviders = providerHealth.length > 0 ? providerHealth : storeProviders;

  const loadAll = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setError(null);
    // Voice capabilities endpoint is unauthenticated — probe truthfully in all modes
    apiRequest<VoiceCaps>("/api/v1/voice/capabilities")
      .then((c) => {
        if (requestSeqRef.current === seq) setVoiceCaps(c);
      })
      .catch(() => {
        if (requestSeqRef.current === seq) setVoiceCaps(null);
      });

    if (!isAuthenticated) {
      setOverview(null);
      setAgentsData(null);
      setUsage(null);
      setConversations([]);
      setLastResponse(null);
      setBusyId(null);
      setDispatching(false);
      setVoiceMode("idle");
      setLoading(false);
      return;
    }

    try {
      const [ov, ag, us, conv] = await Promise.all([
        cognitiveOsApi.getOverview(onLockedError),
        cognitiveOsApi.getAgentsAndTasks(onLockedError),
        cognitiveOsApi.getUsageSummary(onLockedError),
        apiRequest<{ conversations?: ConversationSummary[] }>("/api/v1/ai/conversations", {}, onLockedError)
          .catch(() => ({ conversations: [] })),
      ]);
      if (requestSeqRef.current !== seq) return;
      setOverview(ov);
      setAgentsData(ag);
      setUsage(us);
      setConversations(conv.conversations ?? []);
    } catch (err) {
      if (requestSeqRef.current !== seq) return;
      setError(err instanceof Error ? err.message : "Unable to synchronize the command centre.");
    } finally {
      if (requestSeqRef.current === seq) setLoading(false);
    }
  }, [isAuthenticated, onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadAll();
    });
  }, [loadAll]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleDecision = async (taskId: string, approved: boolean) => {
    setBusyId(taskId);
    try {
      await cognitiveOsApi.decideApproval(taskId, approved, onLockedError);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval decision could not be completed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCommand = async (prompt: string, attachmentName?: string, speechStartMs?: number) => {
    let finalPrompt = attachmentName ? `${prompt} [Attachment: ${attachmentName}]` : prompt;
    if (speechStartMs) {
      const bound = gesture.bindVoiceTranscript(prompt, speechStartMs);
      if (bound.isDeictic && bound.needsClarification) {
        setError("Voice target unclear — point at a panel or specify what 'this' refers to.");
        return;
      }
      if (bound.targetId) {
        finalPrompt = `${finalPrompt} [Target context: ${bound.targetId}]`;
      }
    }
    if (!isAuthenticated) {
      setError("Backend session not connected. Connect an operator session to dispatch live AI commands.");
      return;
    }

    const triggeredByVoice = voiceModeRef.current === "listening";
    abortRef.current = false;
    setInterrupted(false);
    setAssistantEngaged(true);
    requestAbortRef.current?.abort();
    const ctrl = new AbortController();
    requestAbortRef.current = ctrl;
    setDispatching(true);
    setError(null);
    setVoiceMode("processing");
    setPulseKey((k) => k + 1);

    try {
      const res = await cognitiveOsApi.dispatchTask(
        { prompt: finalPrompt, model_identifier: "auto" },
        onLockedError,
        ctrl.signal
      );
      if (abortRef.current || ctrl.signal.aborted) return;
      setLastResponse({
        text: res.content,
        provider: `${res.provider}/${res.model}`,
        agent: res.agent_slug,
      });
      setRecentlyCompleted(true);
      setPulseKey((k) => k + 1);
      if (completedTimerRef.current !== null) {
        window.clearTimeout(completedTimerRef.current);
      }
      completedTimerRef.current = window.setTimeout(() => {
        completedTimerRef.current = null;
        setRecentlyCompleted(false);
      }, 1800);

      if (triggeredByVoice) {
        setVoiceMode("speaking");
        stopActiveAudio();
        const spokenText = res.content.slice(0, 480);
        const token = getStoredToken();
        let playedElevenLabs = false;

        if (voiceCaps?.elevenlabs?.configured && token) {
          try {
            const ttsResp = await fetch("/api/v1/voice/elevenlabs/tts", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ text: spokenText }),
            });
            if (ttsResp.ok) {
              const blob = await ttsResp.blob();
              const objectUrl = URL.createObjectURL(blob);
              audioUrlRef.current = objectUrl;
              const audio = new Audio(objectUrl);
              audioElRef.current = audio;
              audio.onended = () => {
                stopActiveAudio();
                setVoiceMode("idle");
              };
              audio.onerror = () => {
                stopActiveAudio();
                setVoiceMode("idle");
              };
              await audio.play();
              playedElevenLabs = true;
            }
          } catch {
            stopActiveAudio();
            playedElevenLabs = false;
          }
        }

        if (!playedElevenLabs) {
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            const u = new SpeechSynthesisUtterance(spokenText.slice(0, 320));
            u.onend = () => setVoiceMode("idle");
            u.onerror = () => setVoiceMode("idle");
            window.speechSynthesis.speak(u);
          } else {
            setVoiceMode("idle");
          }
        }
      } else {
        setVoiceMode("idle");
      }
      await loadAll();
    } catch (err) {
      if (ctrl.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
        return;
      }
      setError(err instanceof Error ? err.message : "Command dispatch failed.");
      setVoiceMode("idle");
    } finally {
      setDispatching(false);
    }
  };

  const handleStopGeneration = useCallback(() => {
    abortRef.current = true;
    requestAbortRef.current?.abort();
    requestAbortRef.current = null;
    setDispatching(false);
    setVoiceMode("idle");
    setInterrupted(true);
    if (interruptedTimerRef.current !== null) {
      window.clearTimeout(interruptedTimerRef.current);
    }
    interruptedTimerRef.current = window.setTimeout(() => {
      interruptedTimerRef.current = null;
      setInterrupted(false);
    }, 2200);
    stopActiveAudio();
    setInterruptSeq((k) => k + 1);
  }, []);

  const gestureStore = useGestureStore();
  const gestureHandlers = useMemo(
    () => ({
      onActivateTarget: (targetId: string) => {
        if (targetId in panelOpen) {
          togglePanelById(targetId);
        }
      },
      onInterruptSpeech: () => {
        handleStopGeneration();
      },
      onSwipeNavigate: (direction: "left" | "right") => {
        const active = useHudStore.getState().activeModule;
        const foundIdx = PRIMARY_HUB_ORDER.indexOf(active);
        const curIdx = foundIdx >= 0 ? foundIdx : 0;
        const nextIdx =
          direction === "right"
            ? (curIdx + 1) % PRIMARY_HUB_ORDER.length
            : (curIdx - 1 + PRIMARY_HUB_ORDER.length) % PRIMARY_HUB_ORDER.length;
        onNavigate(PRIMARY_HUB_ORDER[nextIdx]);
      },
      onToggleMicMute: () => {
        setMuteToggleSeq((k) => k + 1);
      },
      onFeedback: (kind: "up" | "down", targetId: string | null) => {
        useGestureStore
          .getState()
          .setLastGesture(kind === "up" ? "THUMB_UP" : "THUMB_DOWN", `Feedback ${kind} (${targetId ?? "core"})`);
      },
    }),
    [handleStopGeneration, onNavigate, panelOpen, togglePanelById]
  );

  const gesture = useGesture({
    locked: coreState === "LOCKED",
    handlers: gestureHandlers,
  });

  const requestToggleGesture = () => {
    const state = useGestureStore.getState();
    if (state.gestureModeEnabled || state.cameraLive) {
      gesture.stopGesture("Standby");
      return;
    }
    if (state.consentAckThisSession) {
      void gesture.startGesture();
    } else {
      setConsentModalOpen(true);
    }
  };

  // Wire top-bar Gesture / Stop Camera events & Playwright E2E gesture injection event
  useEffect(() => {
    const onToggle = () => {
      const state = useGestureStore.getState();
      if (state.gestureModeEnabled || state.cameraLive) {
        gesture.stopGesture("Standby");
        return;
      }
      if (state.consentAckThisSession) {
        void gesture.startGesture();
      } else {
        setConsentModalOpen(true);
      }
    };
    const onStop = () => gesture.stopGesture("Stopped from header");
    const onInject = (ev: Event) => {
      const detail = (ev as CustomEvent<GestureEvent>).detail;
      if (detail) gesture.injectGestureEvent(detail);
    };
    window.addEventListener("aether:toggle-gesture", onToggle);
    window.addEventListener("aether:stop-gesture", onStop);
    window.addEventListener("aether:inject-gesture", onInject);
    return () => {
      window.removeEventListener("aether:toggle-gesture", onToggle);
      window.removeEventListener("aether:stop-gesture", onStop);
      window.removeEventListener("aether:inject-gesture", onInject);
    };
  }, [gesture]);

  const resolvedCoreState = useMemo(
    () =>
      resolveAetherCoreState({
        coreState,
        agentState: agentStoreState,
        wsStatus: effectiveWsStatus,
        voiceMode,
        assistantEngaged,
        pendingApprovalsCount: overview?.fleet.pending_approvals ?? 0,
        interrupted,
        recentlyCompleted,
        hasError: Boolean(error && isAuthenticated),
        isOffline: !isAuthenticated && effectiveWsStatus === "disconnected",
      }),
    [coreState, agentStoreState, effectiveWsStatus, voiceMode, assistantEngaged, overview?.fleet.pending_approvals, interrupted, recentlyCompleted, error, isAuthenticated]
  );

  const specialists = (agentsData?.agents ?? []).filter((a) => a.specialist_role !== "SPECIALIST");
  const activeAgents = specialists.filter((a) => a.is_enabled);
  const pendingCount = overview?.fleet.pending_approvals ?? 0;
  const runningCount = overview?.fleet.running_tasks ?? 0;
  const spendSpark = (usage?.daily_14d ?? []).map((day) => day.total_usd);
  const cpu = telemetry?.cpu.percent ?? null;
  const memory = telemetry?.memory.percent ?? null;
  const disk = telemetry?.disks?.[0] ?? null;
  const budgetUsedPct =
    usage && usage.budget.monthly_limit_usd > 0
      ? (usage.budget.spent_month_usd / usage.budget.monthly_limit_usd) * 100
      : 0;

  const ollamaSnapshot = effectiveProviders.find((p) => p.slug === "ollama");
  const activeProvider = effectiveProviders.find((p) => p.state === "connected");
  const browserSpeechReady =
    typeof window !== "undefined" &&
    ("speechSynthesis" in window || "SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  const hour = now.getHours();
  const greeting = hour < 12 ? "GOOD MORNING" : hour < 18 ? "GOOD AFTERNOON" : "GOOD EVENING";
  const operatorName = user?.callsign || user?.display_name || "COMMANDER";
  const timeText = now.toLocaleTimeString("en-GB", { hour12: false });
  const dateText = now
    .toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" })
    .toUpperCase();

  return (
    <div
      className={`aether-cc-root ${immersiveMode ? "is-immersive" : ""}`}
      data-immersive={immersiveMode ? "1" : "0"}
    >
      <CameraConsentModal
        open={consentModalOpen}
        onCancel={() => setConsentModalOpen(false)}
        onConfirm={(dontShowAgain) => {
          if (dontShowAgain) {
            gestureStore.setConsentAckThisSession(true);
          }
          setConsentModalOpen(false);
          void gesture.startGesture();
        }}
      />
      {/* Compact Command-Centre Status Strip */}
      <div className="aether-cc-heading">
        <div>
          <div className="aether-cc-kicker">AETHER // COGNITIVE OPERATING SYSTEM</div>
          <h1>
            {greeting}, <span>{operatorName}</span>
          </h1>
          <p>
            {isAuthenticated
              ? loading
                ? "Synchronizing cognitive state, model gateway, and live telemetry..."
                : `${overview?.fleet.closed_24h ?? 0} tasks completed in 24h · ${pendingCount} awaiting operator approval.`
              : "Operating in standalone visual mode. Connect your backend session for live agents, memory, and telemetry."}
          </p>
        </div>

        <div className="aether-cc-heading-meta">
          <div className="mb-1.5 flex items-center justify-end gap-2">
            <button
              type="button"
              data-testid="engage-assistant-btn"
              aria-pressed={assistantEngaged}
              onClick={() => {
                setInterrupted(false);
                setAssistantEngaged((prev) => !prev);
                setPulseKey((k) => k + 1);
              }}
              className={`aether-engage-btn aether-os-focus ${assistantEngaged ? "is-engaged" : ""}`}
            >
              <Sparkles className="h-3 w-3" />
              <span>{assistantEngaged ? "ASSISTANT ENGAGED" : "ENGAGE ASSISTANT"}</span>
            </button>
          </div>
          <div className="aether-cc-live-state">
            <span className={`aether-cc-dot ${telemetry ? "is-live" : isAuthenticated ? "is-warn" : "is-idle"}`} />
            <span>
              {telemetry
                ? "LOCAL TELEMETRY LIVE"
                : isAuthenticated
                  ? "TELEMETRY STANDBY"
                  : "BACKEND DISCONNECTED"}
            </span>
          </div>
          <div className="aether-cc-time">{timeText}</div>
          <div className="aether-cc-date">{dateText}</div>
        </div>
      </div>

      {error && (
        <div className="aether-cc-error" role="alert">
          <span>{error}</span>
          <div className="flex items-center gap-3">
            {!isAuthenticated && onRequestAuth && (
              <button type="button" onClick={onRequestAuth}>
                <Lock className="h-3.5 w-3.5" /> CONNECT
              </button>
            )}
            <button type="button" onClick={() => void loadAll()}>
              <RefreshCw className="h-3.5 w-3.5" /> RETRY
            </button>
          </div>
        </div>
      )}

      {/* Balanced 3-Column Desktop Command Centre */}
      <div className="aether-cc-grid">
        {/* LEFT INTELLIGENCE PANEL */}
        <aside className="aether-cc-col aether-cc-col-left" aria-label="Intelligence Panel">
          <CollapsiblePanel
            title="CONVERSATIONS"
            index="01"
            targetId="panel-conversations"
            openOverride={panelOpen["panel-conversations"]}
            onToggleOverride={() => togglePanelById("panel-conversations")}
            highlighted={gestureStore.highlightedTargetId === "panel-conversations"}
            badge={conversations.length > 0 ? `${conversations.length}` : "EMPTY"}
            action={
              <button
                type="button"
                className="aether-cc-link"
                onClick={() => onNavigate("ai-assistant")}
              >
                OPEN <ArrowRight className="h-3 w-3" />
              </button>
            }
          >
            {conversations.length > 0 ? (
              <div className="space-y-2">
                {conversations.slice(0, 4).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onNavigate("ai-assistant")}
                    className="aether-cc-list-btn"
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{c.title || "Untitled session"}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="aether-cc-muted">
                {isAuthenticated
                  ? loading
                    ? "Loading conversation history..."
                    : "No saved conversations yet."
                  : "Connect session to view conversation history."}
              </div>
            )}
          </CollapsiblePanel>

          <CollapsiblePanel
            title="RECENT TASKS"
            index="02"
            targetId="panel-tasks"
            openOverride={panelOpen["panel-tasks"]}
            onToggleOverride={() => togglePanelById("panel-tasks")}
            highlighted={gestureStore.highlightedTargetId === "panel-tasks"}
            badge={`${runningCount} ACTIVE`}
            badgeTone={runningCount > 0 ? "ok" : "neutral"}
            action={
              <button type="button" className="aether-cc-link" onClick={() => onNavigate("tasks")}>
                ALL <ArrowRight className="h-3 w-3" />
              </button>
            }
          >
            <div className="space-y-2">
              {(agentsData?.tasks ?? []).slice(0, 3).map((t) => (
                <div key={t.id} className="aether-cc-task-row">
                  <span className={`aether-cc-dot ${t.status === "running" ? "is-live" : t.requires_approval ? "is-warn" : "is-idle"}`} />
                  <div className="min-w-0">
                    <div className="truncate text-[11px]" style={{ color: "var(--os-text-primary)" }}>
                      {t.title}
                    </div>
                    <small className="aether-mono text-[9px]" style={{ color: "var(--os-text-muted)" }}>
                      {t.agent_slug.replace("_agent", "").toUpperCase()} · {t.status.toUpperCase()}
                    </small>
                  </div>
                </div>
              ))}
              {(agentsData?.tasks ?? []).length === 0 && (
                <div className="aether-cc-muted">
                  {isAuthenticated ? "No recent tasks dispatched." : "Offline — task queue unavailable."}
                </div>
              )}
            </div>
          </CollapsiblePanel>

          <CollapsiblePanel
            title="SAVED COMMANDS"
            index="03"
            targetId="panel-commands"
            openOverride={panelOpen["panel-commands"]}
            onToggleOverride={() => togglePanelById("panel-commands")}
            highlighted={gestureStore.highlightedTargetId === "panel-commands"}
            defaultOpen={false}
            action={
              <button type="button" className="aether-cc-link" onClick={() => onNavigate("memory")}>
                MEMORY <ArrowRight className="h-3 w-3" />
              </button>
            }
          >
            <div className="space-y-1.5">
              {SAVED_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => void handleCommand(cmd)}
                  className="aether-cc-list-btn"
                >
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span className="truncate">{cmd}</span>
                </button>
              ))}
            </div>
          </CollapsiblePanel>

          <CollapsiblePanel
            title="RECENT ACTIVITY"
            index="04"
            targetId="panel-activity"
            openOverride={panelOpen["panel-activity"]}
            onToggleOverride={() => togglePanelById("panel-activity")}
            highlighted={gestureStore.highlightedTargetId === "panel-activity"}
            defaultOpen={false}
          >
            <div className="space-y-2">
              {(overview?.recent_activity ?? []).slice(0, 4).map((item) => (
                <div className="aether-cc-activity-row" key={item.id}>
                  <History className="h-3 w-3 shrink-0" />
                  <div className="min-w-0">
                    <strong className="truncate">{item.action.replaceAll("_", " ").toUpperCase()}</strong>
                    <small className="truncate">{item.resource} · {item.outcome.toUpperCase()}</small>
                  </div>
                </div>
              ))}
              {(overview?.recent_activity ?? []).length === 0 && (
                <div className="aether-cc-muted">No recent audit events.</div>
              )}
            </div>
          </CollapsiblePanel>
        </aside>

        {/* CENTRAL 3D AI CORE STAGE */}
        <main className="aether-cc-center">
          <GestureReticle reticleRef={gesture.reticleRef} />
          <div className="aether-cc-core-stage" aria-label="AETHER interactive 3D AI core">
            <div className="aether-cc-stage-reticle" aria-hidden="true" />
            <div
              className="aether-cc-stage-canvas"
              style={{ transform: `scale(${gestureStore.vizScale})`, transformOrigin: "center" }}
            >
              <AetherScene
                coreState={resolvedCoreState}
                audioLevel={audioLevel}
                reducedMotion={reducedMotion}
                performanceMode={performanceMode}
                pulseKey={pulseKey}
                showTierBadge={true}
                className="h-full w-full"
              />
            </div>

            <CameraPreviewPip
              videoRef={gesture.videoRef}
              overlayCanvasRef={gesture.overlayCanvasRef}
              onStopCamera={() => gesture.stopGesture("Stopped from preview")}
            />

            <SystemStatusHUD
              coreState={resolvedCoreState}
              audioLevel={audioLevel}
              activeModel={activeProvider?.display_name ?? (isAuthenticated ? "AUTO GATEWAY" : "DISCONNECTED")}
              voiceStatus={voiceCaps?.python_mic_available || browserSpeechReady ? "READY" : "UNAVAILABLE"}
              voiceActive={voiceMode === "listening" || voiceMode === "speaking"}
              wsStatus={effectiveWsStatus}
              runningTasks={runningCount}
              pendingApprovals={pendingCount}
              activeAgents={activeAgents.length || overview?.fleet.specialists_count || 0}
              totalAgents={overview?.fleet.total_agents ?? (specialists.length || 5)}
              onNavigate={onNavigate}
              onReplayWelcome={onReplayWelcome ?? (() => {})}
            />
          </div>

          {/* Live assistant response strip (only shown when a real response arrives) */}
          {lastResponse && (
            <div className="aether-cc-response">
              <div className="aether-mono flex items-center justify-between text-[9px] tracking-[0.14em]" style={{ color: "rgb(var(--os-accent-rgb))" }}>
                <span>{lastResponse.agent.toUpperCase()}</span>
                <span style={{ color: "var(--os-text-muted)" }}>{lastResponse.provider}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--os-text-primary)" }}>
                {lastResponse.text}
              </p>
            </div>
          )}

          {/* Operator Approval Queue */}
          <CollapsiblePanel
            title="OPERATOR APPROVAL QUEUE"
            index="05"
            badge={`${pendingCount} PENDING`}
            badgeTone={pendingCount > 0 ? "warn" : "ok"}
            action={
              <button type="button" className="aether-cc-link" onClick={() => onNavigate("approvals")}>
                OPEN QUEUE <ArrowRight className="h-3 w-3" />
              </button>
            }
          >
            {overview && overview.waiting_on_you.length > 0 ? (
              <div className="space-y-2">
                {overview.waiting_on_you.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    data-gesture-target={`approval-${item.id}`}
                    data-gesture-tier="T2"
                    data-t2-focused={gestureStore.t2FocusedTargetId === `approval-${item.id}` ? "1" : "0"}
                  >
                    <ApprovalDecisionCard
                      id={item.id}
                      agentLabel={item.agent_slug.replace("_agent", "").toUpperCase()}
                      title={item.title}
                      timestamp={item.created_at}
                      busy={busyId === item.id}
                      onApprove={(id) => void handleDecision(id, true)}
                      onDeny={(id) => void handleDecision(id, false)}
                      onInspect={() => onNavigate("approvals")}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="aether-cc-clear">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {isAuthenticated
                    ? loading
                      ? "Checking approval queue..."
                      : "Queue clear — no pending mutations require sign-off."
                    : "Connect operator session to monitor approval-gated actions."}
                </span>
              </div>
            )}
          </CollapsiblePanel>

          {/* Bottom Voice & Text Command Interface */}
          <VoiceCommandBar
            coreState={resolvedCoreState}
            isProcessing={dispatching}
            isAuthenticated={isAuthenticated}
            voiceAvailable={Boolean(voiceCaps?.local_tts_available || browserSpeechReady)}
            voiceModeActive={voiceMode === "listening" || voiceMode === "speaking"}
            lastError={null}
            executionMode={executionMode}
            elevenLabsConfigured={Boolean(voiceCaps?.elevenlabs?.configured)}
            boundTargetId={gestureStore.boundVoiceTargetId}
            gestureStatusText={gestureStore.gestureModeEnabled ? gestureStore.lastGestureNote : "OFF"}
            interruptSeq={interruptSeq}
            muteToggleSeq={muteToggleSeq}
            onSpeechStart={(ts) => {
              speechStartMsRef.current = ts;
            }}
            onSendCommand={handleCommand}
            onStopGeneration={handleStopGeneration}
            onVoiceModeChange={setVoiceMode}
            onAudioLevelChange={setAudioLevel}
            onOpenVoiceWorkspace={() => onNavigate("voice")}
            onRequestAuth={onRequestAuth}
          />
        </main>

        {/* RIGHT SYSTEM INTELLIGENCE PANEL */}
        <aside className="aether-cc-col aether-cc-col-right" aria-label="System Intelligence Panel">
          <CollapsiblePanel
            title="HAND TRACKING"
            index="06"
            targetId="panel-hand-tracking"
            openOverride={panelOpen["panel-hand-tracking"]}
            onToggleOverride={() => togglePanelById("panel-hand-tracking")}
            highlighted={gestureStore.highlightedTargetId === "panel-hand-tracking"}
            badge={gestureStore.cameraLive ? "LIVE" : gestureStore.cameraStatus.replaceAll("_", " ").toUpperCase()}
            badgeTone={gestureStore.cameraLive ? "warn" : gestureStore.cameraStatus === "error" ? "crit" : "neutral"}
          >
            <div className="space-y-2">
              <StatusRow
                label="CAMERA STATE"
                status={gestureStore.cameraStatus.replaceAll("_", " ").toUpperCase()}
                tone={gestureStore.cameraLive ? "warn" : gestureStore.cameraStatus === "error" ? "crit" : "neutral"}
                detail={gestureStore.cameraError ?? "Local browser worker only — zero uploads"}
              />
              <StatusRow
                label="CONFIDENCE"
                status={gestureStore.handCount > 0 ? `${Math.round(gestureStore.confidence * 100)}%` : "UNAVAILABLE"}
                tone={gestureStore.handCount > 0 ? "ok" : "neutral"}
                detail={
                  gestureStore.handCount > 0
                    ? `${gestureStore.handedness ?? "Unknown"} · ${gestureStore.trackingFps} FPS · ${gestureStore.inferenceMs}ms`
                    : "No hand in frame"
                }
              />
              <StatusRow
                label="LATENCY P95"
                status={gestureStore.latencyP95Ms !== null ? `${gestureStore.latencyP95Ms}ms` : "UNAVAILABLE"}
                tone="neutral"
                detail={gestureStore.lowLight ? "Low light warning active" : "Target ≤120ms"}
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={requestToggleGesture}
                  className="aether-mono aether-os-focus inline-flex items-center gap-1 border px-2 py-1 text-[9px]"
                  style={{
                    borderColor: gestureStore.gestureModeEnabled
                      ? "rgb(var(--os-crit-rgb) / 0.55)"
                      : "rgb(var(--os-accent-rgb) / 0.45)",
                    color: gestureStore.gestureModeEnabled
                      ? "rgb(var(--os-crit-rgb))"
                      : "rgb(var(--os-accent-rgb))",
                  }}
                >
                  <Hand className="h-3 w-3" />
                  <span>{gestureStore.gestureModeEnabled ? "STOP TRACKING" : "START GESTURE"}</span>
                </button>
                <button
                  type="button"
                  data-testid="capture-preset-btn"
                  onClick={() =>
                    gestureStore.setCapturePreset(
                      gestureStore.capturePreset === "balanced" ? "two-hand" : "balanced"
                    )
                  }
                  className="aether-mono aether-os-focus border px-2 py-1 text-[9px]"
                  style={{
                    borderColor: "rgb(var(--os-border-rgb) / 0.3)",
                    color: "var(--os-text-secondary)",
                  }}
                  title="Switch camera resolution and max tracked hands"
                >
                  {CAPTURE_PRESETS[gestureStore.capturePreset].label}
                </button>
                <button
                  type="button"
                  onClick={() => gestureStore.setFlipHandedness(!gestureStore.flipHandedness)}
                  className="aether-mono aether-os-focus border px-2 py-1 text-[9px]"
                  style={{
                    borderColor: "rgb(var(--os-border-rgb) / 0.3)",
                    color: "var(--os-text-secondary)",
                  }}
                >
                  FLIP L/R: {gestureStore.flipHandedness ? "ON" : "OFF"}
                </button>
                <button
                  type="button"
                  onClick={() => setExecutionMode((m) => (m === "LOCAL" ? "CLOUD" : "LOCAL"))}
                  className="aether-mono aether-os-focus border px-2 py-1 text-[9px]"
                  style={{
                    borderColor: executionMode === "CLOUD" ? "rgb(var(--os-warn-rgb) / 0.55)" : "rgb(var(--os-border-rgb) / 0.3)",
                    color: executionMode === "CLOUD" ? "rgb(var(--os-warn-rgb))" : "var(--os-text-secondary)",
                  }}
                >
                  MODE: {executionMode}
                </button>
              </div>
              {import.meta.env.DEV && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (gestureStore.recordingFixture) {
                        const json = gesture.exportRecordedFixture();
                        gestureStore.setRecordingFixture(false);
                        const blob = new Blob([json], { type: "application/json" });
                        const a = document.createElement("a");
                        a.href = URL.createObjectURL(blob);
                        a.download = "aether_gesture_fixture.json";
                        a.click();
                      } else {
                        gestureStore.setRecordingFixture(true);
                      }
                    }}
                    className="aether-mono aether-os-focus border px-2 py-0.5 text-[8px]"
                    style={{
                      borderColor: gestureStore.recordingFixture
                        ? "rgb(var(--os-warn-rgb) / 0.65)"
                        : "rgb(var(--os-border-rgb) / 0.25)",
                      color: gestureStore.recordingFixture ? "rgb(var(--os-warn-rgb))" : "var(--os-text-muted)",
                    }}
                  >
                    {gestureStore.recordingFixture ? "SAVE FIXTURE JSON" : "RECORD FIXTURE (DEV)"}
                  </button>
                </div>
              )}
            </div>
          </CollapsiblePanel>

          <CollapsiblePanel
            title="MODEL & VOICE"
            index="07"
            targetId="panel-models"
            openOverride={panelOpen["panel-models"]}
            onToggleOverride={() => togglePanelById("panel-models")}
            highlighted={gestureStore.highlightedTargetId === "panel-models"}
            badge={activeProvider ? "LINKED" : isAuthenticated ? "STANDBY" : "OFFLINE"}
            badgeTone={activeProvider ? "ok" : isAuthenticated ? "warn" : "neutral"}
            action={
              <button type="button" className="aether-cc-link" onClick={() => onNavigate("ai-models")}>
                GATEWAY <ArrowRight className="h-3 w-3" />
              </button>
            }
          >
            <div className="space-y-2">
              <StatusRow
                label="MODEL ARBITRATION"
                status={activeProvider ? activeProvider.state.toUpperCase() : isAuthenticated ? "STANDBY" : "DISCONNECTED"}
                tone={activeProvider ? "ok" : isAuthenticated ? "warn" : "neutral"}
                detail={activeProvider ? activeProvider.display_name : "No live cloud provider verified"}
              />
              <StatusRow
                label="OLLAMA RUNTIME"
                status={ollamaSnapshot?.state === "connected" ? "ONLINE" : "OFFLINE"}
                tone={ollamaSnapshot?.state === "connected" ? "ok" : "neutral"}
                detail={ollamaSnapshot?.last_latency_ms ? `${ollamaSnapshot.last_latency_ms}ms latency` : "Local endpoint not active"}
              />
              <StatusRow
                label="OMNIROUTE"
                status="UNCONFIGURED"
                tone="neutral"
                detail="Not installed in this repository"
              />
              <StatusRow
                label="ELEVENLABS VOICE"
                status={voiceCaps?.elevenlabs?.configured ? "CONFIGURED" : "UNCONFIGURED"}
                tone={voiceCaps?.elevenlabs?.configured ? "ok" : "neutral"}
                detail={
                  voiceCaps?.elevenlabs?.configured
                    ? voiceCaps.elevenlabs.has_default_voice_id
                      ? `Clone ID ready · ${voiceCaps.elevenlabs.model_id}`
                      : `API key set · ${voiceCaps.elevenlabs.model_id}`
                    : voiceCaps?.local_tts_available
                      ? "Using local TTS / Web Speech"
                      : browserSpeechReady
                        ? "Using browser Web Speech API"
                        : "No voice synthesis engine"
                }
              />
            </div>
          </CollapsiblePanel>

          <CollapsiblePanel
            title="AGENT FLEET"
            index="08"
            targetId="panel-fleet"
            openOverride={panelOpen["panel-fleet"]}
            onToggleOverride={() => togglePanelById("panel-fleet")}
            highlighted={gestureStore.highlightedTargetId === "panel-fleet"}
            defaultOpen={false}
            badge={`${specialists.length || 0} NODES`}
            action={
              <button type="button" className="aether-cc-link" onClick={() => onNavigate("agents")}>
                AGENT FLEET <ArrowRight className="h-3 w-3" />
              </button>
            }
          >
            <div className="aether-cc-fleet-list">
              {specialists.slice(0, 5).map((agent) => (
                <div className="aether-cc-fleet-row" key={agent.id}>
                  <Bot className="h-3.5 w-3.5 shrink-0" style={{ color: agent.is_enabled ? "rgb(var(--os-accent-rgb))" : "var(--os-text-muted)" }} />
                  <span className="truncate">{agent.name.replace(" Agent", "")}</span>
                  <small>{agent.is_enabled ? agent.status.toUpperCase() : "OFF"}</small>
                </div>
              ))}
              {specialists.length === 0 && (
                <div className="aether-cc-muted">
                  {isAuthenticated ? "Discovering agents..." : "Connect session to load specialist fleet."}
                </div>
              )}
            </div>
          </CollapsiblePanel>

          <CollapsiblePanel
            title="SYSTEM RESOURCES"
            index="09"
            targetId="panel-resources"
            openOverride={panelOpen["panel-resources"]}
            onToggleOverride={() => togglePanelById("panel-resources")}
            highlighted={gestureStore.highlightedTargetId === "panel-resources"}
            defaultOpen={false}
            badge={telemetry ? "PSUTIL" : "UNAVAILABLE"}
            badgeTone={telemetry ? "ok" : "neutral"}
          >
            <div className="space-y-3">
              <MetricBar
                label="PROCESSOR"
                percent={cpu}
                value={cpu === null ? "UNAVAILABLE" : `${Math.round(cpu)}%`}
                detail={telemetry ? `${telemetry.cpu.core_count} logical cores` : "Waiting for local companion"}
              />
              <MetricBar
                label="MEMORY MATRIX"
                percent={memory}
                value={memory === null ? "UNAVAILABLE" : `${Math.round(memory)}%`}
                detail={telemetry ? `${telemetry.memory.used_gb.toFixed(1)} / ${telemetry.memory.total_gb.toFixed(1)} GB` : "No host memory sample"}
              />
              <MetricBar
                label="PRIMARY STORAGE"
                percent={disk?.percent ?? null}
                value={disk ? `${Math.round(disk.percent)}%` : "UNAVAILABLE"}
                detail={disk ? `${disk.mountpoint} · ${disk.free_gb.toFixed(1)} GB free` : "Drive telemetry unavailable"}
              />
              <div className="aether-cc-net-pair">
                <div>
                  <ArrowDownRight className="h-3.5 w-3.5" />
                  <span>IN</span>
                  <strong>{formatRate(telemetry?.network.download_kbps)}</strong>
                </div>
                <div>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span>OUT</span>
                  <strong>{formatRate(telemetry?.network.upload_kbps)}</strong>
                </div>
              </div>
              <div className="aether-mono flex justify-between text-[9px]" style={{ color: "var(--os-text-muted)" }}>
                <span>UPTIME</span>
                <span>{formatUptime(telemetry?.uptime_seconds)}</span>
              </div>
            </div>
          </CollapsiblePanel>

          <CollapsiblePanel
            title="MODEL ECONOMICS"
            index="10"
            targetId="panel-economics"
            openOverride={panelOpen["panel-economics"]}
            onToggleOverride={() => togglePanelById("panel-economics")}
            highlighted={gestureStore.highlightedTargetId === "panel-economics"}
            badge={usage ? "MEASURED" : "UNAVAILABLE"}
            defaultOpen={false}
            action={
              <button type="button" className="aether-cc-link" onClick={() => onNavigate("usage")}>
                LEDGER <ArrowRight className="h-3 w-3" />
              </button>
            }
          >
            <div className="aether-spend-total">
              <strong>{`$${overview?.spend.today_usd.toFixed(3) ?? "0.000"}`}</strong>
              <span>SPEND / TODAY</span>
            </div>
            <OsSparkline values={spendSpark} height={38} filled ariaLabel="Fourteen day AI spend trend" />
            <div className="mt-2">
              <MetricBar
                label="BUDGET UTILIZATION"
                percent={budgetUsedPct}
                value={usage ? `${Math.round(budgetUsedPct)}%` : "N/A"}
                detail={usage ? `$${usage.budget.monthly_limit_usd.toFixed(0)} monthly limit` : "Connect session for budget data"}
              />
            </div>
          </CollapsiblePanel>

          <CollapsiblePanel
            title="SCHEDULED OPERATIONS"
            index="11"
            targetId="panel-schedules"
            openOverride={panelOpen["panel-schedules"]}
            onToggleOverride={() => togglePanelById("panel-schedules")}
            highlighted={gestureStore.highlightedTargetId === "panel-schedules"}
            defaultOpen={false}
            action={
              <button type="button" className="aether-cc-link" onClick={() => onNavigate("schedules")}>
                VIEW <ArrowRight className="h-3 w-3" />
              </button>
            }
          >
            <div className="space-y-2">
              {(overview?.schedule_preview ?? []).slice(0, 4).map((item) => (
                <div className="aether-cc-task-row" key={item.id}>
                  <CalendarDays className="h-3.5 w-3.5 shrink-0" style={{ color: "rgb(var(--os-accent-rgb))" }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[10px]" style={{ color: "var(--os-text-primary)" }}>{item.name}</div>
                    <small className="aether-mono text-[8px]" style={{ color: "var(--os-text-muted)" }}>
                      {item.trigger_type.replaceAll("_", " ").toUpperCase()}
                    </small>
                  </div>
                  <span className="aether-mono text-[9px]" style={{ color: item.is_enabled ? "rgb(var(--os-ok-rgb))" : "var(--os-text-muted)" }}>
                    {item.is_enabled ? "ON" : "OFF"}
                  </span>
                </div>
              ))}
              {(overview?.schedule_preview ?? []).length === 0 && (
                <div className="aether-cc-muted">No scheduled operations configured.</div>
              )}
            </div>
          </CollapsiblePanel>
        </aside>
      </div>

      {/* Technical Footer */}
      <footer className="aether-cc-footer">
        <span><Cpu className="h-3 w-3" /> LOCAL-FIRST RUNTIME</span>
        <span><Database className="h-3 w-3" /> {telemetry?.hostname ?? "NO COMPANION HOST"}</span>
        <span><Network className="h-3 w-3" /> WS: {effectiveWsStatus.toUpperCase()}</span>
        <span><Mic className="h-3 w-3" /> VOICE: {voiceCaps?.python_mic_available || browserSpeechReady ? "READY" : "OFFLINE"}</span>
        <span><ShieldCheck className="h-3 w-3" /> PERMISSION-GATED EXECUTION</span>
        <span><Activity className="h-3 w-3" /> {resolvedCoreState}</span>
        <button type="button" onClick={() => void loadAll()} disabled={loading}>
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> SYNC
        </button>
      </footer>
    </div>
  );
}
