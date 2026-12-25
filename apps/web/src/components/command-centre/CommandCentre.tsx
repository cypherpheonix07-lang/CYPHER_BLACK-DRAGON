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

function CollapsiblePanel({
  title,
  index,
  badge,
  badgeTone = "neutral",
  action,
  defaultOpen = true,
  children,
}: {
  title: string;
  index: string;
  badge?: string;
  badgeTone?: "neutral" | "ok" | "warn" | "crit";
  action?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="aether-cc-panel">
      <header className="aether-cc-panel-head">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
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
  const [lastResponse, setLastResponse] = useState<{ text: string; provider: string; agent: string } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const abortRef = useRef<boolean>(false);
  const requestSeqRef = useRef<number>(0);
  const completedTimerRef = useRef<number | null>(null);
  const voiceModeRef = useRef<"idle" | "listening" | "processing" | "speaking">("idle");
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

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
      stopActiveAudio();
    };
  }, []);

  const agentStoreState = useAgentStore((s) => s.state);
  const storeWsStatus = useHudStore((s) => s.wsStatus);
  const storeProviders = useHudStore((s) => s.providerHealth);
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

  const handleCommand = async (prompt: string, attachmentName?: string) => {
    const finalPrompt = attachmentName ? `${prompt} [Attachment: ${attachmentName}]` : prompt;
    if (!isAuthenticated) {
      setError("Backend session not connected. Connect an operator session to dispatch live AI commands.");
      return;
    }

    const triggeredByVoice = voiceModeRef.current === "listening";
    abortRef.current = false;
    setDispatching(true);
    setError(null);
    setVoiceMode("processing");
    setPulseKey((k) => k + 1);

    try {
      const res = await cognitiveOsApi.dispatchTask(
        { prompt: finalPrompt, model_identifier: "auto" },
        onLockedError
      );
      if (abortRef.current) return;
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
      setError(err instanceof Error ? err.message : "Command dispatch failed.");
      setVoiceMode("idle");
    } finally {
      setDispatching(false);
    }
  };

  const handleStopGeneration = () => {
    abortRef.current = true;
    setDispatching(false);
    setVoiceMode("idle");
    stopActiveAudio();
  };

  const resolvedCoreState = useMemo(
    () =>
      resolveAetherCoreState({
        coreState,
        agentState: agentStoreState,
        wsStatus: effectiveWsStatus,
        voiceMode,
        recentlyCompleted,
        hasError: Boolean(error && isAuthenticated),
        isOffline: !isAuthenticated && effectiveWsStatus === "disconnected",
      }),
    [coreState, agentStoreState, effectiveWsStatus, voiceMode, recentlyCompleted, error, isAuthenticated]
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
    <div className="aether-cc-root">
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
            title="CONVERSATIONS & HISTORY"
            index="01"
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
            title="RECENT TASKS & WORKFLOWS"
            index="02"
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
            defaultOpen={true}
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
          <div className="aether-cc-core-stage" aria-label="AETHER interactive 3D AI core">
            <div className="aether-cc-stage-reticle" aria-hidden="true" />
            <div className="aether-cc-stage-canvas">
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
                  <ApprovalDecisionCard
                    key={item.id}
                    id={item.id}
                    agentLabel={item.agent_slug.replace("_agent", "").toUpperCase()}
                    title={item.title}
                    timestamp={item.created_at}
                    busy={busyId === item.id}
                    onApprove={(id) => void handleDecision(id, true)}
                    onDeny={(id) => void handleDecision(id, false)}
                    onInspect={() => onNavigate("approvals")}
                  />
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
            title="MODEL & VOICE STATUS"
            index="06"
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
            title="SPECIALIST FLEET"
            index="07"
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
            index="08"
            badge={telemetry ? "PSUTIL" : "NO FEED"}
            badgeTone={telemetry ? "ok" : "neutral"}
          >
            <div className="space-y-3">
              <MetricBar
                label="PROCESSOR"
                percent={cpu}
                value={cpu === null ? "N/A" : `${Math.round(cpu)}%`}
                detail={telemetry ? `${telemetry.cpu.core_count} logical cores` : "Waiting for local companion"}
              />
              <MetricBar
                label="MEMORY MATRIX"
                percent={memory}
                value={memory === null ? "N/A" : `${Math.round(memory)}%`}
                detail={telemetry ? `${telemetry.memory.used_gb.toFixed(1)} / ${telemetry.memory.total_gb.toFixed(1)} GB` : "No host memory sample"}
              />
              <MetricBar
                label="PRIMARY STORAGE"
                percent={disk?.percent ?? null}
                value={disk ? `${Math.round(disk.percent)}%` : "N/A"}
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
            index="09"
            badge={usage ? "MEASURED" : "SYNCING"}
            defaultOpen={true}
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
            index="10"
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
