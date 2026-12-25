import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Send, Trash2 } from "lucide-react";
import { HUDFrame as HudFrame } from "../components/hud/HUDFrame";
import { apiRequest } from "../services/api";

interface KnowledgeEntry {
  id: string;
  memory_type: string;
  category: string;
  title: string;
  content: string;
  tags: string[];
  user_approved: boolean;
  created_at?: string;
  score?: number;
}

export function KnowledgeLibraryView({
  onLockedError,
}: {
  onLockedError: (reason: string) => void;
}) {
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [searchResults, setSearchResults] = useState<KnowledgeEntry[] | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("architecture");
  const [content, setContent] = useState("");
  const [tagsText, setTagsText] = useState("aether,spec");
  const [status, setStatus] = useState<
    "CHECKING" | "CONNECTED" | "DISCONNECTED"
  >("CHECKING");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadKnowledge = useCallback(async () => {
    setStatus("CHECKING");
    setError(null);
    try {
      const res = await apiRequest<{ memories: KnowledgeEntry[] }>(
        "/api/v1/memory",
        {},
        onLockedError,
      );
      setEntries(res.memories);
      setStatus("CONNECTED");
    } catch (err) {
      setStatus("DISCONNECTED");
      setError(
        err instanceof Error ? err.message : "Failed to load Knowledge Library",
      );
    }
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadKnowledge();
    });
  }, [loadKnowledge]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await apiRequest<{ results: KnowledgeEntry[] }>(
        "/api/v1/memory/search",
        {
          method: "POST",
          body: JSON.stringify({ query: query.trim(), top_k: 8 }),
        },
        onLockedError,
      );
      setSearchResults(res.results);
      setStatus("CONNECTED");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Semantic search failed");
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest(
        "/api/v1/memory",
        {
          method: "POST",
          body: JSON.stringify({
            title: title.trim(),
            content: content.trim(),
            category,
            memory_type: "project_knowledge",
            tags: tagsText
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
            user_approved: true,
          }),
        },
        onLockedError,
      );
      setTitle("");
      setContent("");
      await loadKnowledge();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save knowledge entry",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(
        `/api/v1/memory/${id}`,
        { method: "DELETE" },
        onLockedError,
      );
      setSearchResults((prev) =>
        prev ? prev.filter((item) => item.id !== id) : null,
      );
      await loadKnowledge();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete entry");
    }
  };

  const displayed = searchResults ?? entries;

  return (
    <div className="space-y-4 p-4">
      <HudFrame
        title="KNOWLEDGE LIBRARY // VECTOR RAG CORPUS"
        subtitle={`Status: ${status} · Entries: ${entries.length}`}
      >
        {error && <div className="aether-os-alert-crit mb-3 px-3 py-2 text-xs">{error}</div>}

        <form onSubmit={handleSearch} className="mb-4 flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Semantic vector search across approved knowledge..."
            className="aether-mono aether-os-input flex-1 px-3 py-2 text-xs"
          />
          <button type="submit" className="aether-mono aether-os-btn-primary flex items-center gap-1.5 px-3 py-2 text-xs">
            <Search className="h-3.5 w-3.5" />
            SEARCH
          </button>
          {searchResults !== null && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSearchResults(null);
              }}
              className="aether-mono aether-os-btn-ghost px-3 py-2 text-xs"
            >
              CLEAR
            </button>
          )}
        </form>

        <form onSubmit={handleAdd} className="aether-os-inset mb-4 grid gap-2 p-3 md:grid-cols-4">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Document / Knowledge title"
            className="aether-mono aether-os-input px-2.5 py-1.5 text-xs md:col-span-2"
          />
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category (e.g. architecture)"
            className="aether-mono aether-os-input px-2.5 py-1.5 text-xs"
          />
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Tags comma-separated"
            className="aether-mono aether-os-input px-2.5 py-1.5 text-xs"
          />
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={2}
            placeholder="Knowledge snippet or specification..."
            className="aether-mono aether-os-input px-2.5 py-1.5 text-xs md:col-span-3"
          />
          <button
            type="submit"
            disabled={saving}
            className="aether-mono aether-os-btn-ok flex items-center justify-center gap-1.5 px-3 py-2 text-xs disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {saving ? "INDEXING..." : "INDEX ENTRY"}
          </button>
        </form>

        <div className="space-y-2">
          {displayed.length === 0 ? (
            <div className="aether-os-inset p-4 text-center text-xs" style={{ color: "var(--os-text-muted)" }}>
              No knowledge entries indexed yet. Add a specification or search
              query above.
            </div>
          ) : (
            displayed.map((item) => (
              <div key={item.id} className="aether-os-inset flex items-start justify-between gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="aether-mono text-xs font-semibold" style={{ color: "var(--os-text-primary)" }}>
                      {item.title}
                    </span>
                    <span
                      className="aether-mono border px-1.5 py-0.5 text-[10px]"
                      style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.4)", color: "rgb(var(--os-accent-rgb))" }}
                    >
                      {item.category}
                    </span>
                    {typeof item.score === "number" && (
                      <span className="aether-mono text-[10px]" style={{ color: "rgb(var(--os-ok-rgb))" }}>
                        score {item.score.toFixed(3)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs" style={{ color: "var(--os-text-secondary)" }}>{item.content}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Delete knowledge ${item.title}`}
                  onClick={() => void handleDelete(item.id)}
                  className="p-1.5"
                  style={{ color: "rgb(var(--os-crit-rgb))" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </HudFrame>
    </div>
  );
}

interface ResearchReport {
  content: string;
  provider: string;
  model: string;
  latency_ms: number;
  tokens_in: number;
  tokens_out: number;
  memories_used: string[];
  trace_id: string;
}

export function ResearchWorkspaceView({
  onLockedError,
}: {
  onLockedError: (reason: string) => void;
}) {
  const [topic, setTopic] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ResearchReport | null>(null);

  const runResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || running) return;
    setRunning(true);
    setError(null);
    try {
      const res = await apiRequest<ResearchReport>(
        "/api/v1/ai/chat",
        {
          method: "POST",
          body: JSON.stringify({
            prompt: topic.trim(),
            agent_slug: "research_agent",
            model_identifier: "auto",
          }),
        },
        onLockedError,
      );
      setReport(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Research agent execution failed",
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4 p-4">
      <HudFrame
        title="RESEARCH WORKSPACE // AGENT 02 (RESEARCH & KNOWLEDGE)"
        subtitle="Grounded multi-source synthesis backed by local RAG corpus and AI Gateway"
      >
        <form onSubmit={runResearch} className="mb-4 flex gap-2">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter research topic, architecture comparison, or citation query..."
            className="aether-mono aether-os-input flex-1 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={running}
            className="aether-mono aether-os-btn-solid flex items-center gap-1.5 px-4 py-2 text-xs font-bold disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {running ? "RESEARCHING..." : "SYNTHESIZE"}
          </button>
        </form>

        {error && <div className="aether-os-alert-crit mb-3 px-3 py-2 text-xs">{error}</div>}

        {report ? (
          <div className="aether-os-inset space-y-3 p-4">
            <div className="aether-mono flex flex-wrap gap-3 text-[11px]" style={{ color: "var(--os-text-secondary)" }}>
              <span>PROVIDER: {report.provider}</span>
              <span>MODEL: {report.model}</span>
              <span>LATENCY: {report.latency_ms} ms</span>
              <span>TOKENS: {report.tokens_in + report.tokens_out}</span>
              <span>TRACE: {report.trace_id.slice(0, 12)}</span>
            </div>
            <div className="whitespace-pre-wrap text-xs leading-relaxed" style={{ color: "var(--os-text-primary)" }}>
              {report.content}
            </div>
            <div>
              <div className="aether-mono mb-1 text-[10px] tracking-wider" style={{ color: "rgb(var(--os-accent-rgb))" }}>
                RETRIEVED CITATIONS ({report.memories_used.length})
              </div>
              {report.memories_used.length === 0 ? (
                <div className="text-[11px]" style={{ color: "var(--os-text-muted)" }}>
                  No matching local RAG citations found.
                </div>
              ) : (
                <ul className="space-y-1 text-[11px]" style={{ color: "var(--os-text-secondary)" }}>
                  {report.memories_used.map((m, idx) => (
                    <li key={idx} className="aether-os-card px-2 py-1">
                      {m}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div className="aether-os-inset p-4 text-xs" style={{ color: "var(--os-text-muted)" }}>
            Submit a research query to run Agent 02 (`research_agent`) with RAG
            grounding and citation tracing.
          </div>
        )}
      </HudFrame>
    </div>
  );
}
