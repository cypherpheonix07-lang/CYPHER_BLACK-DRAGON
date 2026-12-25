import React, { Suspense, useCallback, useEffect, useState } from "react";
import {
  Brain,
  CheckCircle2,
  Key,
  Plus,
  Search,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { HUDFrame as HudFrame } from "../components/hud/HUDFrame";
import { ActionLifecycleBar } from "../components/status/ActionLifecycleBar";
import { apiRequest } from "../services/api";
import { useHudStore } from "../stores/hudStore";
import { LazyNeuralNetworkScene } from "../three";
import type { CoreVisualState } from "../types/aether";

interface ModuleSharedProps {
  onLockedError: (reason: string) => void;
  setCoreState?: (s: CoreVisualState) => void;
}

export function AiAssistantView({
  onLockedError,
  setCoreState,
}: ModuleSharedProps) {
  const [conversations, setConversations] = useState<
    Array<{ id: string; title: string; agent_slug: string }>
  >([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<
    Array<{
      id: string;
      role: string;
      content: string;
      provider?: string;
      model_name?: string;
      latency_ms?: number;
      tokens_in?: number;
      tokens_out?: number;
      estimated_cost_usd?: number;
      meta?: {
        mode?: string;
        task_id?: string;
        requires_confirmation?: boolean;
      };
    }>
  >([]);
  const [agents, setAgents] = useState<Array<{ slug: string; name: string }>>(
    [],
  );
  const [models, setModels] = useState<
    Array<{ model_identifier: string; display_name: string }>
  >([]);
  const {
    assistantPhase,
    actionPhase,
    actionDetail,
    preferredChatAgent,
    setAssistantPhase,
    setActionLifecycle,
    setPreferredChatAgent,
  } = useHudStore();
  const [selectedAgent, setSelectedAgent] = useState(() => preferredChatAgent);
  const [selectedModel, setSelectedModel] = useState("auto");
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!preferredChatAgent) return;
    queueMicrotask(() => {
      setSelectedAgent(preferredChatAgent);
      setActiveConvId(null);
      setMessages([]);
      setPreferredChatAgent("");
    });
  }, [preferredChatAgent, setPreferredChatAgent]);

  const loadBase = useCallback(async () => {
    try {
      const [c, a, p] = await Promise.all([
        apiRequest<{
          conversations: Array<{
            id: string;
            title: string;
            agent_slug: string;
          }>;
        }>("/api/v1/ai/conversations", {}, onLockedError),
        apiRequest<{ agents: Array<{ slug: string; name: string }> }>(
          "/api/v1/ai/agents",
          {},
          onLockedError,
        ),
        apiRequest<{
          models: Array<{ model_identifier: string; display_name: string }>;
        }>("/api/v1/ai/providers", {}, onLockedError),
      ]);
      setConversations(c.conversations);
      setAgents(a.agents);
      setModels(p.models);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed loading assistant state",
      );
    }
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadBase();
    });
  }, [loadBase]);

  const loadMessages = async (convId: string) => {
    setActiveConvId(convId);
    const res = await apiRequest<{ messages: typeof messages }>(
      `/api/v1/ai/conversations/${convId}/messages`,
      {},
      onLockedError,
    );
    setMessages(res.messages);
  };

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || sending) return;
    setSending(true);
    setError(null);
    setCoreState?.("PROCESSING");
    setAssistantPhase("UNDERSTANDING");
    setActionLifecycle(
      "REQUESTED",
      "Analyzing directive and selecting model route",
    );
    try {
      setAssistantPhase("EXECUTING");
      setActionLifecycle("AUTHORIZED", "Dispatching request to orchestrator");
      const res = await apiRequest<{
        conversation_id: string;
        content: string;
        provider: string;
        model: string;
        mode: string;
        latency_ms: number;
        tokens_in: number;
        tokens_out: number;
        estimated_cost_usd: number;
        task_id: string;
        requires_approval: boolean;
      }>(
        "/api/v1/ai/chat",
        {
          method: "POST",
          body: JSON.stringify({
            prompt: prompt.trim(),
            conversation_id: activeConvId,
            agent_slug: selectedAgent || null,
            model_identifier: selectedModel,
          }),
        },
        onLockedError,
      );
      setAssistantPhase("VERIFYING");
      setActionLifecycle(
        res.requires_approval ? "PERMISSION_REQUIRED" : "VERIFIED",
        `Completed via ${res.provider}/${res.model} in ${res.latency_ms}ms`,
      );
      setPrompt("");
      setActiveConvId(res.conversation_id);
      await loadMessages(res.conversation_id);
      await loadBase();
      setAssistantPhase("IDLE");
      setCoreState?.("IDLE");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Chat failed";
      setError(msg);
      setAssistantPhase("FAILED");
      setActionLifecycle("FAILED", msg);
      setCoreState?.("WARNING");
    } finally {
      setSending(false);
    }
  };

  const approveTask = async (taskId: string, approved: boolean) => {
    setActionLifecycle(
      "EXECUTING",
      approved ? "Executing approved tool step" : "Cancelling action",
    );
    await apiRequest(
      `/api/v1/ai/approvals/${taskId}`,
      { method: "POST", body: JSON.stringify({ approved }) },
      onLockedError,
    );
    setActionLifecycle(
      approved ? "VERIFIED" : "CANCELLED",
      approved ? "Approved execution finished" : "Rejected by operator",
    );
    if (activeConvId) await loadMessages(activeConvId);
  };

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-12">
      <div className="lg:col-span-3">
        <HudFrame title="CONVERSATION LOGS" badge={`${conversations.length}`}>
          <button
            type="button"
            onClick={() => {
              setActiveConvId(null);
              setMessages([]);
            }}
            className="aether-mono aether-os-btn-primary mb-2.5 flex w-full items-center justify-center gap-1.5 py-1.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> NEW COMMAND THREAD
          </button>
          <div className="max-h-[420px] space-y-1.5 overflow-y-auto">
            {conversations.length === 0 ? (
              <p
                className="aether-mono text-xs"
                style={{ color: "var(--os-text-muted)" }}
              >
                No conversation history yet.
              </p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => loadMessages(c.id)}
                  className="aether-os-focus w-full border px-2.5 py-2 text-left text-xs transition"
                  style={
                    activeConvId === c.id
                      ? {
                          borderColor: "rgb(var(--os-accent-rgb))",
                          backgroundColor: "rgb(var(--os-accent-rgb) / 0.14)",
                          color: "var(--os-text-primary)",
                        }
                      : {
                          borderColor: "rgb(var(--os-border-rgb) / 0.2)",
                          backgroundColor: "var(--os-bg-canvas)",
                          color: "var(--os-text-secondary)",
                        }
                  }
                >
                  <div className="truncate font-medium">{c.title}</div>
                  <div
                    className="aether-mono text-[10px]"
                    style={{ color: "rgb(var(--os-accent-rgb))" }}
                  >
                    {c.agent_slug}
                  </div>
                </button>
              ))
            )}
          </div>
        </HudFrame>
      </div>

      <div className="lg:col-span-9">
        <HudFrame
          title="AETHER INTELLIGENCE CONSOLE"
          subtitle="RAG personal memory · multi-provider routing · policy-gated agents"
          badge={selectedModel}
        >
          <div className="mb-3 flex flex-wrap gap-2">
            <select
              value={selectedAgent}
              onChange={(e) => setSelectedAgent(e.target.value)}
              className="aether-mono aether-os-input px-2.5 py-1.5 text-xs"
            >
              <option value="">Auto-Select Agent</option>
              {agents.map((a) => (
                <option key={a.slug} value={a.slug}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="aether-mono aether-os-input px-2.5 py-1.5 text-xs"
            >
              <option value="auto">Auto Task Routing + Fallback</option>
              {models.map((m) => (
                <option key={m.model_identifier} value={m.model_identifier}>
                  {m.display_name}
                </option>
              ))}
            </select>
          </div>

          <div className="aether-os-inset mb-3 h-[380px] space-y-3 overflow-y-auto p-3">
            {messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center">
                <p
                  className="aether-mono max-w-md text-xs"
                  style={{ color: "var(--os-text-muted)" }}
                >
                  Ask AETHER to inspect system telemetry, query your memory
                  vault, triage emails/calendar, or control authorized devices.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`border p-3 text-xs ${m.role === "user" ? "ml-10" : "mr-10"}`}
                  style={
                    m.role === "user"
                      ? {
                          borderColor: "rgb(var(--os-warn-rgb) / 0.4)",
                          backgroundColor: "rgb(var(--os-warn-rgb) / 0.08)",
                          color: "var(--os-text-primary)",
                        }
                      : {
                          borderColor: "rgb(var(--os-accent-rgb) / 0.3)",
                          backgroundColor: "var(--os-bg-surface)",
                          color: "var(--os-text-primary)",
                        }
                  }
                >
                  <div
                    className="aether-mono mb-1 flex flex-wrap items-center justify-between gap-2 text-[10px]"
                    style={{ color: "var(--os-text-secondary)" }}
                  >
                    <span>
                      {m.role.toUpperCase()}{" "}
                      {m.model_name ? `· ${m.model_name}` : ""}
                    </span>
                    {m.role === "assistant" && (
                      <span>
                        {m.meta?.mode?.toUpperCase()} · {m.latency_ms}ms ·{" "}
                        {(m.tokens_in || 0) + (m.tokens_out || 0)} tok · $
                        {m.estimated_cost_usd}
                      </span>
                    )}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans leading-relaxed">
                    {m.content}
                  </pre>
                  {m.meta?.requires_confirmation && m.meta?.task_id && (
                    <div
                      className="mt-2 flex items-center gap-2 border-t pt-2"
                      style={{ borderColor: "rgb(var(--os-border-rgb) / 0.2)" }}
                    >
                      <span
                        className="aether-mono text-[10px]"
                        style={{ color: "rgb(var(--os-warn-rgb))" }}
                      >
                        HUMAN APPROVAL CHECKPOINT:
                      </span>
                      <button
                        type="button"
                        onClick={() => approveTask(m.meta!.task_id!, true)}
                        className="aether-mono aether-os-btn-ok inline-flex items-center gap-1 px-2 py-0.5 text-[10px]"
                      >
                        <CheckCircle2 className="h-3 w-3" /> APPROVE
                      </button>
                      <button
                        type="button"
                        onClick={() => approveTask(m.meta!.task_id!, false)}
                        className="aether-mono aether-os-btn-crit inline-flex items-center gap-1 px-2 py-0.5 text-[10px]"
                      >
                        <XCircle className="h-3 w-3" /> REJECT
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {error && (
            <p
              className="mb-2 text-xs"
              style={{ color: "rgb(var(--os-crit-rgb))" }}
            >
              {error}
            </p>
          )}

          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span
              className="aether-mono aether-os-inset px-2 py-0.5 text-[10px]"
              style={{ color: "rgb(var(--os-accent-rgb))" }}
            >
              STATE: {assistantPhase}
            </span>
          </div>
          <div className="mb-2">
            <ActionLifecycleBar phase={actionPhase} detail={actionDetail} />
          </div>

          <form onSubmit={sendChat} className="flex gap-2">
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Send directive to AETHER..."
              className="aether-mono aether-os-input min-w-0 flex-1 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={sending}
              className="aether-mono aether-os-btn-solid flex items-center gap-1.5 px-4 py-2 text-xs font-bold disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />{" "}
              {sending ? "RUNNING..." : "TRANSMIT"}
            </button>
          </form>
        </HudFrame>
      </div>
    </div>
  );
}

export function AiModelControlView({ onLockedError }: ModuleSharedProps) {
  const [providers, setProviders] = useState<
    Array<{
      slug: string;
      display_name: string;
      is_local: boolean;
      has_key_configured: boolean;
      health_status: string;
      last_latency_ms: number | null;
      local_models: string[];
      base_url?: string;
    }>
  >([]);
  const [models, setModels] = useState<
    Array<{
      model_identifier: string;
      provider_slug: string;
      display_name: string;
      task_specialty: string;
      context_window: number;
      input_cost_per_1m: number;
      output_cost_per_1m: number;
    }>
  >([]);
  const [routing, setRouting] = useState({
    mode: "auto",
    preferred_model: "aether-offline-v1",
    fallback_enabled: true,
  });
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiRequest<{
      providers: typeof providers;
      models: typeof models;
      routing: typeof routing;
    }>("/api/v1/ai/providers", {}, onLockedError);
    setProviders(res.providers);
    setModels(res.models);
    setRouting(res.routing);
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
  }, [load]);

  const saveKey = async (slug: string) => {
    const key = keyDrafts[slug] || "";
    await apiRequest(
      `/api/v1/ai/providers/${slug}`,
      { method: "PUT", body: JSON.stringify({ api_key: key }) },
      onLockedError,
    );
    setKeyDrafts((prev) => ({ ...prev, [slug]: "" }));
    setStatus(`Encrypted API credential saved for ${slug}.`);
    await load();
  };

  const saveRouting = async (next: typeof routing) => {
    setRouting(next);
    await apiRequest(
      "/api/v1/ai/routing",
      { method: "PUT", body: JSON.stringify(next) },
      onLockedError,
    );
    setStatus("Model routing policy updated.");
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame
        title="NEURAL PROVIDER TOPOLOGY // 3D"
        badge={`${providers.length} PROVIDERS`}
      >
        <Suspense fallback={<div className="h-[190px]" />}>
          <LazyNeuralNetworkScene
            providers={providers}
            activeAgent={routing.preferred_model}
          />
        </Suspense>
      </HudFrame>

      <HudFrame
        title="AI MODEL CONTROL & PROVIDER ENCRYPTION"
        subtitle="API keys are AES-256-GCM encrypted server-side and never exposed to client code"
      >
        {status && (
          <p
            className="aether-mono mb-3 text-xs"
            style={{ color: "rgb(var(--os-ok-rgb))" }}
          >
            {status}
          </p>
        )}
        <div className="aether-os-inset mb-4 flex flex-wrap items-center gap-3 p-3">
          <span
            className="aether-mono text-xs"
            style={{ color: "var(--os-text-secondary)" }}
          >
            ROUTING MODE:
          </span>
          <select
            value={routing.mode}
            onChange={(e) => saveRouting({ ...routing, mode: e.target.value })}
            className="aether-mono aether-os-input px-2.5 py-1 text-xs"
          >
            <option value="auto">Automatic Task Routing</option>
            <option value="manual">Manual Preferred Model</option>
          </select>
          <label
            className="aether-mono flex items-center gap-2 text-xs"
            style={{ color: "var(--os-text-secondary)" }}
          >
            <input
              type="checkbox"
              checked={routing.fallback_enabled}
              onChange={(e) =>
                saveRouting({ ...routing, fallback_enabled: e.target.checked })
              }
            />
            Automatic Provider Fallback (Cloud → Ollama → Local Offline)
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {providers.map((p) => (
            <div key={p.slug} className="aether-os-inset p-3">
              <div className="flex items-center justify-between">
                <h4
                  className="aether-mono text-xs font-semibold"
                  style={{ color: "var(--os-text-primary)" }}
                >
                  {p.display_name}
                </h4>
                <span
                  className="aether-mono border px-1.5 py-0.5 text-[10px] uppercase"
                  style={
                    p.health_status === "ready" ||
                    p.health_status === "configured"
                      ? {
                          borderColor: "rgb(var(--os-ok-rgb) / 0.45)",
                          backgroundColor: "rgb(var(--os-ok-rgb) / 0.12)",
                          color: "rgb(var(--os-ok-rgb))",
                        }
                      : {
                          borderColor: "rgb(var(--os-warn-rgb) / 0.45)",
                          backgroundColor: "rgb(var(--os-warn-rgb) / 0.12)",
                          color: "rgb(var(--os-warn-rgb))",
                        }
                  }
                >
                  {p.health_status}
                </span>
              </div>
              <p
                className="aether-mono mt-1 text-[10px]"
                style={{ color: "var(--os-text-muted)" }}
              >
                {p.is_local ? "LOCAL RUNTIME" : "CLOUD ADAPTER"} · LATENCY:{" "}
                {p.last_latency_ms ? `${p.last_latency_ms}ms` : "N/A"}
              </p>
              {!p.is_local && (
                <div className="mt-2.5 flex gap-1.5">
                  <input
                    type="password"
                    value={keyDrafts[p.slug] || ""}
                    onChange={(e) =>
                      setKeyDrafts((prev) => ({
                        ...prev,
                        [p.slug]: e.target.value,
                      }))
                    }
                    placeholder={
                      p.has_key_configured
                        ? "•••••••• (replace key)"
                        : "Enter API Key..."
                    }
                    className="aether-mono aether-os-input flex-1 px-2 py-1 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => saveKey(p.slug)}
                    className="aether-mono aether-os-btn-primary inline-flex items-center gap-1 px-2.5 py-1 text-[10px]"
                  >
                    <Key className="h-3 w-3" /> SAVE
                  </button>
                </div>
              )}
              {p.local_models && p.local_models.length > 0 && (
                <p
                  className="aether-mono mt-2 text-[10px]"
                  style={{ color: "rgb(var(--os-accent-rgb))" }}
                >
                  Detected: {p.local_models.join(", ")}
                </p>
              )}
            </div>
          ))}
        </div>
      </HudFrame>

      <HudFrame
        title="MODEL REGISTRY & PRICING ESTIMATES"
        badge={`${models.length} MODELS`}
      >
        <div className="overflow-x-auto">
          <table className="aether-mono w-full text-left text-xs">
            <thead
              className="border-b text-[10px]"
              style={{
                borderColor: "rgb(var(--os-border-rgb) / 0.22)",
                color: "var(--os-text-muted)",
              }}
            >
              <tr>
                <th className="py-2">MODEL ID</th>
                <th>PROVIDER</th>
                <th>SPECIALTY</th>
                <th>CONTEXT</th>
                <th>COST / 1M IN · OUT</th>
              </tr>
            </thead>
            <tbody>
              {models.map((m) => (
                <tr
                  key={m.model_identifier}
                  className="border-b"
                  style={{
                    borderColor: "rgb(var(--os-border-rgb) / 0.12)",
                    color: "var(--os-text-secondary)",
                  }}
                >
                  <td
                    className="py-2 font-semibold"
                    style={{ color: "rgb(var(--os-accent-rgb))" }}
                  >
                    {m.model_identifier}
                  </td>
                  <td>{m.provider_slug}</td>
                  <td>{m.task_specialty}</td>
                  <td>{m.context_window.toLocaleString()}</td>
                  <td>
                    ${m.input_cost_per_1m} / ${m.output_cost_per_1m}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </HudFrame>
    </div>
  );
}

export function PersonalMemoryView({ onLockedError }: ModuleSharedProps) {
  const [memories, setMemories] = useState<
    Array<{
      id: string;
      title: string;
      category: string;
      content: string;
      memory_type: string;
      tags: string[];
      retention_days: number;
    }>
  >([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("preference");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<
    Array<{ id: string; title: string; content: string; score: number }>
  >([]);

  const load = useCallback(async () => {
    const res = await apiRequest<{ memories: typeof memories }>(
      "/api/v1/memory",
      {},
      onLockedError,
    );
    setMemories(res.memories);
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      load().catch(() => {});
    });
  }, [load]);

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    await apiRequest(
      "/api/v1/memory",
      {
        method: "POST",
        body: JSON.stringify({
          title,
          content,
          category,
          memory_type: "long_term",
          user_approved: true,
        }),
      },
      onLockedError,
    );
    setTitle("");
    setContent("");
    await load();
  };

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const res = await apiRequest<{ results: typeof searchResults }>(
      "/api/v1/memory/search",
      {
        method: "POST",
        body: JSON.stringify({ query: searchQuery, top_k: 5 }),
      },
      onLockedError,
    );
    setSearchResults(res.results);
  };

  const delMemory = async (id: string) => {
    await apiRequest(
      `/api/v1/memory/${id}`,
      { method: "DELETE" },
      onLockedError,
    );
    await load();
  };

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-5">
        <HudFrame title="STORE USER-APPROVED MEMORY" badge="128-D VECTOR">
          <form onSubmit={addMemory} className="space-y-2.5">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Memory title (e.g., Preferred Briefing Format)"
              className="aether-mono aether-os-input w-full px-3 py-2 text-xs"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="aether-mono aether-os-input w-full px-3 py-2 text-xs"
            >
              <option value="preference">Preference</option>
              <option value="routine">Routine</option>
              <option value="project">Project Context</option>
              <option value="contact">Contact / Fact</option>
            </select>
            <textarea
              required
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Only approved, non-sensitive facts should be persisted..."
              className="aether-mono aether-os-input w-full px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="aether-mono aether-os-btn-solid w-full py-2 text-xs font-bold"
            >
              INDEX INTO VECTOR MEMORY
            </button>
          </form>
        </HudFrame>

        <HudFrame title="SEMANTIC VECTOR SEARCH" badge="COSINE RAG">
          <form onSubmit={runSearch} className="flex gap-2">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Semantic search query..."
              className="aether-mono aether-os-input flex-1 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="aether-os-btn-primary px-3 text-xs"
            >
              <Search className="h-4 w-4" />
            </button>
          </form>
          <div className="mt-3 space-y-2">
            {searchResults.map((r) => (
              <div key={r.id} className="aether-os-inset p-2 text-xs">
                <div className="flex justify-between">
                  <span
                    className="font-semibold"
                    style={{ color: "rgb(var(--os-accent-rgb))" }}
                  >
                    {r.title}
                  </span>
                  <span
                    className="aether-mono text-[10px]"
                    style={{ color: "rgb(var(--os-warn-rgb))" }}
                  >
                    SCORE {r.score}
                  </span>
                </div>
                <p
                  className="mt-1"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  {r.content}
                </p>
              </div>
            ))}
          </div>
        </HudFrame>
      </div>

      <div className="lg:col-span-7">
        <HudFrame
          title="PERSISTENT MEMORY VAULT"
          badge={`${memories.length} ENTRIES`}
        >
          <div className="space-y-2">
            {memories.length === 0 ? (
              <p
                className="aether-mono text-xs"
                style={{ color: "var(--os-text-muted)" }}
              >
                <Brain className="mr-1 inline h-4 w-4" /> Memory vault is empty.
                Add user-approved context on the left.
              </p>
            ) : (
              memories.map((m) => (
                <div
                  key={m.id}
                  className="aether-os-inset flex items-start justify-between gap-3 p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="font-semibold"
                        style={{ color: "var(--os-text-primary)" }}
                      >
                        {m.title}
                      </span>
                      <span
                        className="aether-mono border px-1.5 py-0.5 text-[10px]"
                        style={{
                          borderColor: "rgb(var(--os-accent-rgb) / 0.35)",
                          color: "rgb(var(--os-accent-rgb))",
                        }}
                      >
                        {m.category}
                      </span>
                    </div>
                    <p
                      className="mt-1"
                      style={{ color: "var(--os-text-secondary)" }}
                    >
                      {m.content}
                    </p>
                    <p
                      className="aether-mono mt-1 text-[10px]"
                      style={{ color: "var(--os-text-muted)" }}
                    >
                      Retention: {m.retention_days} days
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete memory ${m.title}`}
                    onClick={() => delMemory(m.id)}
                    style={{ color: "rgb(var(--os-crit-rgb))" }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </HudFrame>
      </div>
    </div>
  );
}
