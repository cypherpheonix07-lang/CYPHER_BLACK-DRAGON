import React, { Suspense, useCallback, useEffect, useState } from "react";
import { Bot, Brain, CheckCircle2, Cpu, Key, Plus, Search, Send, Trash2, XCircle } from "lucide-react";
import { HudFrame } from "../components/HudFrame";
import { ActionLifecycleBar } from "../components/status/ActionLifecycleBar";
import { apiRequest } from "../services/api";
import { useHudStore } from "../stores/hudStore";
import { LazyNeuralNetworkScene } from "../three";
import type { CoreVisualState } from "../types/aether";

interface ModuleSharedProps {
  onLockedError: (reason: string) => void;
  setCoreState?: (s: CoreVisualState) => void;
}

export function AiAssistantView({ onLockedError, setCoreState }: ModuleSharedProps) {
  const [conversations, setConversations] = useState<Array<{ id: string; title: string; agent_slug: string }>>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Array<{
    id: string; role: string; content: string; provider?: string; model_name?: string;
    latency_ms?: number; tokens_in?: number; tokens_out?: number; estimated_cost_usd?: number;
    meta?: { mode?: string; task_id?: string; requires_confirmation?: boolean };
  }>>([]);
  const [agents, setAgents] = useState<Array<{ slug: string; name: string }>>([]);
  const [models, setModels] = useState<Array<{ model_identifier: string; display_name: string }>>([]);
  const [selectedAgent, setSelectedAgent] = useState("");
  const [selectedModel, setSelectedModel] = useState("auto");
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { assistantPhase, actionPhase, actionDetail, setAssistantPhase, setActionLifecycle } = useHudStore();

  const loadBase = useCallback(async () => {
    try {
      const [c, a, p] = await Promise.all([
        apiRequest<{ conversations: Array<{ id: string; title: string; agent_slug: string }> }>("/api/v1/ai/conversations", {}, onLockedError),
        apiRequest<{ agents: Array<{ slug: string; name: string }> }>("/api/v1/ai/agents", {}, onLockedError),
        apiRequest<{ models: Array<{ model_identifier: string; display_name: string }> }>("/api/v1/ai/providers", {}, onLockedError),
      ]);
      setConversations(c.conversations);
      setAgents(a.agents);
      setModels(p.models);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed loading assistant state");
    }
  }, [onLockedError]);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  const loadMessages = async (convId: string) => {
    setActiveConvId(convId);
    const res = await apiRequest<{ messages: typeof messages }>(`/api/v1/ai/conversations/${convId}/messages`, {}, onLockedError);
    setMessages(res.messages);
  };

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || sending) return;
    setSending(true);
    setError(null);
    setCoreState?.("PROCESSING");
    setAssistantPhase("UNDERSTANDING");
    setActionLifecycle("REQUESTED", "Analyzing directive and selecting model route");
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
        onLockedError
      );
      setAssistantPhase("VERIFYING");
      setActionLifecycle(
        res.requires_approval ? "PERMISSION_REQUIRED" : "VERIFIED",
        `Completed via ${res.provider}/${res.model} in ${res.latency_ms}ms`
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
    setActionLifecycle("EXECUTING", approved ? "Executing approved tool step" : "Cancelling action");
    await apiRequest(`/api/v1/ai/approvals/${taskId}`, { method: "POST", body: JSON.stringify({ approved }) }, onLockedError);
    setActionLifecycle(approved ? "VERIFIED" : "CANCELLED", approved ? "Approved execution finished" : "Rejected by operator");
    if (activeConvId) await loadMessages(activeConvId);
  };

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-12">
      <div className="lg:col-span-3">
        <HudFrame title="CONVERSATION LOGS" badge={`${conversations.length}`}>
          <button
            type="button"
            onClick={() => { setActiveConvId(null); setMessages([]); }}
            className="font-mono-tech mb-2.5 flex w-full items-center justify-center gap-1.5 rounded border border-[#00E5FF]/50 bg-[#00E5FF]/15 py-1.5 text-xs text-[#00E5FF] hover:bg-[#00E5FF]/25"
          >
            <Plus className="h-3.5 w-3.5" /> NEW COMMAND THREAD
          </button>
          <div className="max-h-[420px] space-y-1.5 overflow-y-auto">
            {conversations.length === 0 ? (
              <p className="font-mono-tech text-xs text-[#6E92A6]">No conversation history yet.</p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => loadMessages(c.id)}
                  className={`w-full rounded border px-2.5 py-2 text-left text-xs transition ${
                    activeConvId === c.id
                      ? "border-[#00E5FF] bg-[#00E5FF]/15 text-white"
                      : "border-[#00E5FF]/15 bg-[#04070D]/80 text-[#96BFD4] hover:border-[#00E5FF]/40"
                  }`}
                >
                  <div className="truncate font-medium">{c.title}</div>
                  <div className="font-mono-tech text-[10px] text-[#00E5FF]">{c.agent_slug}</div>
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
              className="font-mono-tech rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white"
            >
              <option value="">Auto-Select Agent</option>
              {agents.map((a) => (
                <option key={a.slug} value={a.slug}>{a.name}</option>
              ))}
            </select>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="font-mono-tech rounded border border-[#00E5FF]/30 bg-[#04070D] px-2.5 py-1.5 text-xs text-white"
            >
              <option value="auto">Auto Task Routing + Fallback</option>
              {models.map((m) => (
                <option key={m.model_identifier} value={m.model_identifier}>{m.display_name}</option>
              ))}
            </select>
          </div>

          <div className="mb-3 h-[380px] space-y-3 overflow-y-auto rounded border border-[#00E5FF]/20 bg-[#02050A]/90 p-3">
            {messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center">
                <p className="font-mono-tech max-w-md text-xs text-[#6E92A6]">
                  Ask AETHER to inspect system telemetry, query your memory vault, triage emails/calendar, or control authorized devices.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded border p-3 text-xs ${
                    m.role === "user"
                      ? "ml-10 border-[#FFB020]/35 bg-[#FF5500]/10 text-[#FFE8C2]"
                      : "mr-10 border-[#00E5FF]/30 bg-[#081322]/85 text-[#DFF6FF]"
                  }`}
                >
                  <div className="font-mono-tech mb-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#7DA7BE]">
                    <span>{m.role.toUpperCase()} {m.model_name ? `· ${m.model_name}` : ""}</span>
                    {m.role === "assistant" && (
                      <span>
                        {m.meta?.mode?.toUpperCase()} · {m.latency_ms}ms · {((m.tokens_in || 0) + (m.tokens_out || 0))} tok · ${m.estimated_cost_usd}
                      </span>
                    )}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans leading-relaxed">{m.content}</pre>
                  {m.meta?.requires_confirmation && m.meta?.task_id && (
                    <div className="mt-2 flex items-center gap-2 border-t border-[#00E5FF]/20 pt-2">
                      <span className="font-mono-tech text-[10px] text-[#FFB020]">HUMAN APPROVAL CHECKPOINT:</span>
                      <button
                        type="button"
                        onClick={() => approveTask(m.meta!.task_id!, true)}
                        className="font-mono-tech inline-flex items-center gap-1 rounded border border-[#00FFA3]/50 bg-[#00FFA3]/15 px-2 py-0.5 text-[10px] text-[#00FFA3]"
                      >
                        <CheckCircle2 className="h-3 w-3" /> APPROVE
                      </button>
                      <button
                        type="button"
                        onClick={() => approveTask(m.meta!.task_id!, false)}
                        className="font-mono-tech inline-flex items-center gap-1 rounded border border-[#FF2A2A]/50 bg-[#FF2A2A]/15 px-2 py-0.5 text-[10px] text-[#FF8A8A]"
                      >
                        <XCircle className="h-3 w-3" /> REJECT
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {error && <p className="mb-2 text-xs text-[#FF8080]">{error}</p>}

          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-tech rounded border border-[#00E5FF]/35 bg-[#04070D] px-2 py-0.5 text-[10px] text-[#00E5FF]">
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
              className="font-mono-tech min-w-0 flex-1 rounded border border-[#00E5FF]/35 bg-[#04070D] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending}
              className="font-hud flex items-center gap-1.5 rounded border border-[#00E5FF]/70 bg-[#00E5FF]/20 px-4 py-2 text-xs font-semibold text-[#00E5FF] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" /> {sending ? "RUNNING..." : "TRANSMIT"}
            </button>
          </form>
        </HudFrame>
      </div>
    </div>
  );
}

export function AiModelControlView({ onLockedError }: ModuleSharedProps) {
  const [providers, setProviders] = useState<Array<{
    slug: string; display_name: string; is_local: boolean; has_key_configured: boolean;
    health_status: string; last_latency_ms: number | null; local_models: string[]; base_url?: string;
  }>>([]);
  const [models, setModels] = useState<Array<{
    model_identifier: string; provider_slug: string; display_name: string; task_specialty: string;
    context_window: number; input_cost_per_1m: number; output_cost_per_1m: number;
  }>>([]);
  const [routing, setRouting] = useState({ mode: "auto", preferred_model: "aether-offline-v1", fallback_enabled: true });
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await apiRequest<{ providers: typeof providers; models: typeof models; routing: typeof routing }>(
      "/api/v1/ai/providers", {}, onLockedError
    );
    setProviders(res.providers);
    setModels(res.models);
    setRouting(res.routing);
  }, [onLockedError]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  const saveKey = async (slug: string) => {
    const key = keyDrafts[slug] || "";
    await apiRequest(`/api/v1/ai/providers/${slug}`, { method: "PUT", body: JSON.stringify({ api_key: key }) }, onLockedError);
    setKeyDrafts((prev) => ({ ...prev, [slug]: "" }));
    setStatus(`Encrypted API credential saved for ${slug}.`);
    await load();
  };

  const saveRouting = async (next: typeof routing) => {
    setRouting(next);
    await apiRequest("/api/v1/ai/routing", { method: "PUT", body: JSON.stringify(next) }, onLockedError);
    setStatus("Model routing policy updated.");
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame title="NEURAL PROVIDER TOPOLOGY // 3D" badge={`${providers.length} PROVIDERS`}>
        <Suspense fallback={<div className="h-[190px]" />}>
          <LazyNeuralNetworkScene providers={providers} activeAgent={routing.preferred_model} />
        </Suspense>
      </HudFrame>

      <HudFrame title="AI MODEL CONTROL & PROVIDER ENCRYPTION" subtitle="API keys are AES-256-GCM encrypted server-side and never exposed to client code">
        {status && <p className="font-mono-tech mb-3 text-xs text-[#00FFA3]">{status}</p>}
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded border border-[#00E5FF]/20 bg-[#04070D]/80 p-3">
          <span className="font-mono-tech text-xs text-[#9CC7DB]">ROUTING MODE:</span>
          <select
            value={routing.mode}
            onChange={(e) => saveRouting({ ...routing, mode: e.target.value })}
            className="font-mono-tech rounded border border-[#00E5FF]/35 bg-[#08101C] px-2.5 py-1 text-xs text-white"
          >
            <option value="auto">Automatic Task Routing</option>
            <option value="manual">Manual Preferred Model</option>
          </select>
          <label className="font-mono-tech flex items-center gap-2 text-xs text-[#9CC7DB]">
            <input
              type="checkbox"
              checked={routing.fallback_enabled}
              onChange={(e) => saveRouting({ ...routing, fallback_enabled: e.target.checked })}
            />
            Automatic Provider Fallback (Cloud → Ollama → Local Offline)
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {providers.map((p) => (
            <div key={p.slug} className="rounded border border-[#00E5FF]/25 bg-[#04070D]/85 p-3">
              <div className="flex items-center justify-between">
                <h4 className="font-hud text-xs font-semibold text-white">{p.display_name}</h4>
                <span className={`font-mono-tech rounded px-1.5 py-0.5 text-[10px] uppercase ${
                  p.health_status === "ready" || p.health_status === "configured"
                    ? "bg-[#00FFA3]/15 text-[#00FFA3]"
                    : "bg-[#FF5500]/20 text-[#FFB020]"
                }`}>
                  {p.health_status}
                </span>
              </div>
              <p className="font-mono-tech mt-1 text-[10px] text-[#7DA7BE]">
                {p.is_local ? "LOCAL RUNTIME" : "CLOUD ADAPTER"} · LATENCY: {p.last_latency_ms ? `${p.last_latency_ms}ms` : "N/A"}
              </p>
              {!p.is_local && (
                <div className="mt-2.5 flex gap-1.5">
                  <input
                    type="password"
                    value={keyDrafts[p.slug] || ""}
                    onChange={(e) => setKeyDrafts((prev) => ({ ...prev, [p.slug]: e.target.value }))}
                    placeholder={p.has_key_configured ? "•••••••• (replace key)" : "Enter API Key..."}
                    className="font-mono-tech flex-1 rounded border border-[#00E5FF]/25 bg-[#08101C] px-2 py-1 text-[11px] text-white"
                  />
                  <button
                    type="button"
                    onClick={() => saveKey(p.slug)}
                    className="font-mono-tech inline-flex items-center gap-1 rounded border border-[#00E5FF]/50 bg-[#00E5FF]/15 px-2.5 py-1 text-[10px] text-[#00E5FF]"
                  >
                    <Key className="h-3 w-3" /> SAVE
                  </button>
                </div>
              )}
              {p.local_models && p.local_models.length > 0 && (
                <p className="font-mono-tech mt-2 text-[10px] text-[#00E5FF]">Detected: {p.local_models.join(", ")}</p>
              )}
            </div>
          ))}
        </div>
      </HudFrame>

      <HudFrame title="MODEL REGISTRY & PRICING ESTIMATES" badge={`${models.length} MODELS`}>
        <div className="overflow-x-auto">
          <table className="font-mono-tech w-full text-left text-xs">
            <thead className="border-b border-[#00E5FF]/20 text-[10px] text-[#7DA7BE]">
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
                <tr key={m.model_identifier} className="border-b border-[#00E5FF]/10 text-[#CBEAF7]">
                  <td className="py-2 font-semibold text-[#00E5FF]">{m.model_identifier}</td>
                  <td>{m.provider_slug}</td>
                  <td>{m.task_specialty}</td>
                  <td>{m.context_window.toLocaleString()}</td>
                  <td>${m.input_cost_per_1m} / ${m.output_cost_per_1m}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </HudFrame>
    </div>
  );
}

export function AgentCommandView({ onLockedError }: ModuleSharedProps) {
  const [agents, setAgents] = useState<Array<{
    slug: string; name: string; description: string; allowed_tools: string[];
    preferred_model: string; requires_approval_for_mutations: boolean;
  }>>([]);
  const [tasks, setTasks] = useState<Array<{
    id: string; agent_slug: string; title: string; status: string;
    requires_approval: boolean; approved_by_user: boolean | null; result_summary: string | null;
  }>>([]);
  const [dispatchAgent, setDispatchAgent] = useState("research_agent");
  const [dispatchPrompt, setDispatchPrompt] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await apiRequest<{ agents: typeof agents; tasks: typeof tasks }>("/api/v1/ai/agents", {}, onLockedError);
    setAgents(res.agents);
    setTasks(res.tasks);
  }, [onLockedError]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  const runAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchPrompt.trim()) return;
    setBusy(true);
    try {
      await apiRequest("/api/v1/ai/chat", {
        method: "POST",
        body: JSON.stringify({ prompt: dispatchPrompt, agent_slug: dispatchAgent }),
      }, onLockedError);
      setDispatchPrompt("");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const decide = async (taskId: string, approved: boolean) => {
    await apiRequest(`/api/v1/ai/approvals/${taskId}`, { method: "POST", body: JSON.stringify({ approved }) }, onLockedError);
    await load();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HudFrame title="DISPATCH SPECIALIZED AGENT" badge="10 AGENTS">
        <form onSubmit={runAgent} className="flex flex-wrap gap-2">
          <select
            value={dispatchAgent}
            onChange={(e) => setDispatchAgent(e.target.value)}
            className="font-mono-tech rounded border border-[#00E5FF]/35 bg-[#04070D] px-3 py-2 text-xs text-white"
          >
            {agents.map((a) => (
              <option key={a.slug} value={a.slug}>{a.name}</option>
            ))}
          </select>
          <input
            value={dispatchPrompt}
            onChange={(e) => setDispatchPrompt(e.target.value)}
            placeholder="Assign task to specialized agent..."
            className="font-mono-tech min-w-[240px] flex-1 rounded border border-[#00E5FF]/35 bg-[#04070D] px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="font-hud rounded border border-[#00E5FF]/70 bg-[#00E5FF]/20 px-4 py-2 text-xs text-[#00E5FF]"
          >
            {busy ? "DISPATCHING..." : "DISPATCH"}
          </button>
        </form>
      </HudFrame>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {agents.map((a) => (
          <HudFrame key={a.slug} title={a.name} badge={a.preferred_model || "auto"}>
            <p className="text-xs text-[#BEE5F6]">{a.description}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {a.allowed_tools.map((t) => (
                <span key={t} className="font-mono-tech rounded border border-[#00E5FF]/25 bg-[#04070D] px-1.5 py-0.5 text-[10px] text-[#00E5FF]">
                  {t}
                </span>
              ))}
            </div>
            <p className="font-mono-tech mt-2 text-[10px] text-[#7DA7BE]">
              <Bot className="mr-1 inline h-3 w-3" />
              {a.requires_approval_for_mutations ? "Approval gate enforced" : "Read-safe"}
            </p>
          </HudFrame>
        ))}
      </div>

      <HudFrame title="AGENT TASK EXECUTION & APPROVAL QUEUE" badge={`${tasks.length}`}>
        <div className="space-y-2">
          {tasks.length === 0 ? (
            <p className="font-mono-tech text-xs text-[#6E92A6]">No tasks dispatched yet.</p>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#00E5FF]/20 bg-[#04070D]/80 p-2.5 text-xs">
                <div>
                  <div className="font-semibold text-white">{t.title}</div>
                  <div className="font-mono-tech text-[10px] text-[#8AB6CB]">{t.result_summary || t.agent_slug}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech rounded border border-[#00E5FF]/30 px-2 py-0.5 text-[10px] text-[#00E5FF] uppercase">
                    {t.status}
                  </span>
                  {t.status === "awaiting_approval" && (
                    <>
                      <button type="button" onClick={() => decide(t.id, true)} className="font-mono-tech rounded bg-[#00FFA3]/20 px-2 py-1 text-[10px] text-[#00FFA3]">APPROVE</button>
                      <button type="button" onClick={() => decide(t.id, false)} className="font-mono-tech rounded bg-[#FF2A2A]/20 px-2 py-1 text-[10px] text-[#FF8A8A]">REJECT</button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </HudFrame>
    </div>
  );
}

export function PersonalMemoryView({ onLockedError }: ModuleSharedProps) {
  const [memories, setMemories] = useState<Array<{
    id: string; title: string; category: string; content: string; memory_type: string; tags: string[]; retention_days: number;
  }>>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("preference");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{ id: string; title: string; content: string; score: number }>>([]);

  const load = useCallback(async () => {
    const res = await apiRequest<{ memories: typeof memories }>("/api/v1/memory", {}, onLockedError);
    setMemories(res.memories);
  }, [onLockedError]);

  useEffect(() => { load().catch(() => {}); }, [load]);

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    await apiRequest("/api/v1/memory", {
      method: "POST",
      body: JSON.stringify({ title, content, category, memory_type: "long_term", user_approved: true }),
    }, onLockedError);
    setTitle("");
    setContent("");
    await load();
  };

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const res = await apiRequest<{ results: typeof searchResults }>("/api/v1/memory/search", {
      method: "POST",
      body: JSON.stringify({ query: searchQuery, top_k: 5 }),
    }, onLockedError);
    setSearchResults(res.results);
  };

  const delMemory = async (id: string) => {
    await apiRequest(`/api/v1/memory/${id}`, { method: "DELETE" }, onLockedError);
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
              className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-3 py-2 text-xs text-white"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-3 py-2 text-xs text-white"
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
              className="font-mono-tech w-full rounded border border-[#00E5FF]/30 bg-[#04070D] px-3 py-2 text-xs text-white"
            />
            <button type="submit" className="font-hud w-full rounded border border-[#00E5FF]/70 bg-[#00E5FF]/20 py-2 text-xs text-[#00E5FF]">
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
              className="font-mono-tech flex-1 rounded border border-[#00E5FF]/30 bg-[#04070D] px-3 py-1.5 text-xs text-white"
            />
            <button type="submit" className="rounded border border-[#00E5FF]/50 bg-[#00E5FF]/15 px-3 text-xs text-[#00E5FF]">
              <Search className="h-4 w-4" />
            </button>
          </form>
          <div className="mt-3 space-y-2">
            {searchResults.map((r) => (
              <div key={r.id} className="rounded border border-[#00E5FF]/25 bg-[#04070D]/90 p-2 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold text-[#00E5FF]">{r.title}</span>
                  <span className="font-mono-tech text-[10px] text-[#FFB020]">SCORE {r.score}</span>
                </div>
                <p className="mt-1 text-[#BEE5F6]">{r.content}</p>
              </div>
            ))}
          </div>
        </HudFrame>
      </div>

      <div className="lg:col-span-7">
        <HudFrame title="PERSISTENT MEMORY VAULT" badge={`${memories.length} ENTRIES`}>
          <div className="space-y-2">
            {memories.length === 0 ? (
              <p className="font-mono-tech text-xs text-[#6E92A6]">
                <Brain className="mr-1 inline h-4 w-4" /> Memory vault is empty. Add user-approved context on the left.
              </p>
            ) : (
              memories.map((m) => (
                <div key={m.id} className="flex items-start justify-between gap-3 rounded border border-[#00E5FF]/20 bg-[#04070D]/85 p-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{m.title}</span>
                      <span className="font-mono-tech rounded bg-[#00E5FF]/15 px-1.5 py-0.5 text-[10px] text-[#00E5FF]">{m.category}</span>
                    </div>
                    <p className="mt-1 text-[#BEE5F6]">{m.content}</p>
                    <p className="font-mono-tech mt-1 text-[10px] text-[#6E92A6]">Retention: {m.retention_days} days</p>
                  </div>
                  <button type="button" onClick={() => delMemory(m.id)} className="text-[#FF6B6B] hover:text-[#FF2A2A]">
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
