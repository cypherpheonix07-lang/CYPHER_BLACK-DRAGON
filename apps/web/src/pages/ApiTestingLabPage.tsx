import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  FlaskConical,
  GitCompare,
  Play,
  RefreshCw,
  Square,
} from "lucide-react";
import { HUDFrame } from "../components/hud/HUDFrame";
import { StatusIndicator } from "../components/hud/HudPrimitives";
import { apiRequest } from "../services/api";
import type { ProviderTestRunRecord } from "../types/aether";

interface SingleTestResult {
  test_id: string;
  provider_slug: string;
  model_identifier: string;
  success: boolean;
  provider_state: string;
  error_category: string;
  http_status: number | null;
  latency_ms: number;
  tokens_in: number;
  tokens_out: number;
  response_text: string;
  error_message?: string;
  tested_at?: string;
}

export function ApiTestingLabPage({ onLockedError }: { onLockedError: (r: string) => void }) {
  const [provider, setProvider] = useState<"openai" | "gemini">("openai");
  const [discoveredOpenAi, setDiscoveredOpenAi] = useState<string[]>(["gpt-4o-mini", "gpt-5.2"]);
  const [discoveredGemini, setDiscoveredGemini] = useState<string[]>(["gemini-2.5-flash", "gemini-3-flash-preview"]);
  const [modelId, setModelId] = useState("gpt-4o-mini");
  const [openaiCompareModel, setOpenaiCompareModel] = useState("gpt-4o-mini");
  const [geminiCompareModel, setGeminiCompareModel] = useState("gemini-2.5-flash");
  const [prompt, setPrompt] = useState("Summarize why HTTP status code checks alone differ from credential validation in 2 sentences.");
  const [running, setRunning] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [lastResult, setLastResult] = useState<SingleTestResult | null>(null);
  const [comparisonResults, setComparisonResults] = useState<SingleTestResult[]>([]);
  const [history, setHistory] = useState<ProviderTestRunRecord[]>([]);
  const [providerFilter, setProviderFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const activeRunIdRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadHistory = useCallback(async () => {
    const res = await apiRequest<{ runs: ProviderTestRunRecord[] }>(
      "/api/v1/providers/test-history?limit=80",
      {},
      onLockedError
    );
    setHistory(res.runs);
  }, [onLockedError]);

  useEffect(() => {
    loadHistory().catch(() => {});
  }, [loadHistory]);

  const discoverModels = async (slug: "openai" | "gemini") => {
    const res = await apiRequest<{ models: Array<{ model_identifier: string }> }>(
      `/api/v1/providers/${slug}/models/discover`,
      { method: "POST", body: JSON.stringify({}) },
      onLockedError
    );
    const list = res.models.map((m) => m.model_identifier);
    if (list.length > 0) {
      if (slug === "openai") {
        setDiscoveredOpenAi(list);
        setOpenaiCompareModel(list[0]);
      } else {
        setDiscoveredGemini(list);
        setGeminiCompareModel(list[0]);
      }
      if (provider === slug) setModelId(list[0]);
    }
  };

  const runSingleTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || running) return;
    const runId = `lab-${Date.now()}`;
    activeRunIdRef.current = runId;
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    try {
      const res = await apiRequest<SingleTestResult>(
        `/api/v1/providers/${provider}/test`,
        {
          method: "POST",
          signal: controller.signal,
          body: JSON.stringify({ prompt: prompt.trim(), model_identifier: modelId, run_id: runId }),
        },
        onLockedError
      );
      setLastResult(res);
      await loadHistory();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Test request aborted";
      setLastResult({
        test_id: runId,
        provider_slug: provider,
        model_identifier: modelId,
        success: false,
        provider_state: "unknown",
        error_category: controller.signal.aborted ? "cancelled" : "upstream_error",
        http_status: null,
        latency_ms: 0,
        tokens_in: 0,
        tokens_out: 0,
        response_text: "",
        error_message: msg,
      });
    } finally {
      activeRunIdRef.current = null;
      abortRef.current = null;
      setRunning(false);
    }
  };

  const cancelActiveTest = async () => {
    const runId = activeRunIdRef.current;
    abortRef.current?.abort();
    if (runId) {
      await apiRequest(`/api/v1/providers/tests/${runId}/cancel`, { method: "POST" }, onLockedError).catch(() => {});
    }
    setRunning(false);
    await loadHistory().catch(() => {});
  };

  const runComparison = async () => {
    if (!prompt.trim() || comparing) return;
    setComparing(true);
    try {
      const res = await apiRequest<{ results: SingleTestResult[] }>(
        "/api/v1/providers/test-suite/run",
        {
          method: "POST",
          body: JSON.stringify({
            prompt: prompt.trim(),
            targets: [
              { provider_slug: "openai", model_identifier: openaiCompareModel },
              { provider_slug: "gemini", model_identifier: geminiCompareModel },
            ],
          }),
        },
        onLockedError
      );
      setComparisonResults(res.results);
      await loadHistory();
    } finally {
      setComparing(false);
    }
  };

  const filteredHistory = useMemo(
    () =>
      history.filter((r) => {
        if (providerFilter !== "all" && r.provider_slug !== providerFilter) return false;
        if (statusFilter !== "all" && r.status !== statusFilter) return false;
        return true;
      }),
    [history, providerFilter, statusFilter]
  );

  const exportHistoryJson = () => {
    const blob = new Blob([JSON.stringify(filteredHistory, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aether-api-test-history-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeModelOptions = provider === "openai" ? discoveredOpenAi : discoveredGemini;

  return (
    <div className="mx-auto max-w-[1640px] space-y-4 px-3 pt-2 pb-24 sm:px-4">
      {/* Top Runner + Live Result */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <HUDFrame title="API TESTING LAB // LIVE REQUEST RUNNER" badge={provider.toUpperCase()}>
            <form onSubmit={runSingleTest} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="font-mono-tech mb-1 block text-[10px] text-[#8BA4B3]">PROVIDER</label>
                  <select
                    value={provider}
                    onChange={(e) => {
                      const next = e.target.value as "openai" | "gemini";
                      setProvider(next);
                      setModelId(next === "openai" ? discoveredOpenAi[0] : discoveredGemini[0]);
                    }}
                    className="font-mono-tech w-full rounded-[2px] border border-[#263944] bg-[#05080D] px-2.5 py-1.5 text-white"
                  >
                    <option value="openai">OpenAI API</option>
                    <option value="gemini">Google Gemini API</option>
                  </select>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="font-mono-tech text-[10px] text-[#8BA4B3]">MODEL</label>
                    <button
                      type="button"
                      onClick={() => discoverModels(provider)}
                      className="font-mono-tech inline-flex items-center gap-1 text-[9.5px] text-[#00D9F5] hover:underline"
                    >
                      <RefreshCw className="h-2.5 w-2.5" /> DISCOVER
                    </button>
                  </div>
                  <select
                    value={modelId}
                    onChange={(e) => setModelId(e.target.value)}
                    className="font-mono-tech w-full rounded-[2px] border border-[#263944] bg-[#05080D] px-2.5 py-1.5 text-white"
                  >
                    {activeModelOptions.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-mono-tech mb-1 block text-[10px] text-[#8BA4B3]">TEST PROMPT</label>
                <textarea
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  className="font-mono-tech w-full rounded-[2px] border border-[#263944] bg-[#05080D] p-2.5 text-xs text-[#EAF7FC] focus:border-[#00D9F5] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={running}
                  className="font-hud inline-flex items-center gap-1.5 rounded-[2px] border border-[#00D9F5]/70 bg-[#168BFF]/25 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 text-[#00D9F5]" /> {running ? "RUNNING..." : "RUN TEST"}
                </button>
                {running && (
                  <button
                    type="button"
                    onClick={cancelActiveTest}
                    className="font-mono-tech inline-flex items-center gap-1 rounded-[2px] border border-[#FF515B] bg-[#FF515B]/20 px-3 py-2 text-xs text-[#FF8A91]"
                  >
                    <Square className="h-3 w-3" /> CANCEL TEST
                  </button>
                )}
              </div>
            </form>
          </HUDFrame>
        </div>

        <div className="lg:col-span-6">
          <HUDFrame title="LATEST TEST RESPONSE & TELEMETRY" badge={lastResult ? lastResult.test_id.slice(0, 8) : "IDLE"}>
            {!lastResult ? (
              <p className="font-mono-tech text-xs text-[#506471]">
                Execute a test prompt on the left to inspect measured HTTP status, token counts, latency, and sanitized upstream errors.
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusIndicator state={lastResult.provider_state} />
                  <div className="font-mono-tech flex gap-3 text-[10.5px] text-[#8BA4B3]">
                    <span>HTTP: <strong className="text-white">{lastResult.http_status ?? "N/A"}</strong></span>
                    <span>LATENCY: <strong className="text-[#00D9F5]">{lastResult.latency_ms}ms</strong></span>
                    <span>TOKENS: <strong className="text-white">{lastResult.tokens_in}/{lastResult.tokens_out}</strong></span>
                  </div>
                </div>
                {lastResult.error_message && (
                  <div className="font-mono-tech rounded-[2px] border border-[#FF515B]/50 bg-[#FF515B]/10 p-2 text-[11px] text-[#FF8A91]">
                    [{lastResult.error_category.toUpperCase()}] {lastResult.error_message}
                  </div>
                )}
                <pre className="font-mono-tech max-h-48 overflow-auto whitespace-pre-wrap rounded-[2px] border border-[#263944] bg-[#05080D] p-3 text-[11px] text-[#EAF7FC]">
                  {lastResult.response_text || "(no response text)"}
                </pre>
              </div>
            )}
          </HUDFrame>
        </div>
      </div>

      {/* Side-by-Side OpenAI vs Gemini Comparison */}
      <HUDFrame
        title="OPENAI VS. GOOGLE GEMINI SIDE-BY-SIDE COMPARISON"
        subtitle="Compares completed requests fairly across configured models and conditions without ranking superiority from single trials"
        badge={`${comparisonResults.length} RESULTS`}
      >
        <div className="mb-3 flex flex-wrap items-end gap-2 text-xs">
          <div>
            <label className="font-mono-tech mb-1 block text-[10px] text-[#8BA4B3]">OPENAI MODEL</label>
            <select
              value={openaiCompareModel}
              onChange={(e) => setOpenaiCompareModel(e.target.value)}
              className="font-mono-tech rounded-[2px] border border-[#263944] bg-[#05080D] px-2.5 py-1.5 text-white"
            >
              {discoveredOpenAi.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-mono-tech mb-1 block text-[10px] text-[#8BA4B3]">GEMINI MODEL</label>
            <select
              value={geminiCompareModel}
              onChange={(e) => setGeminiCompareModel(e.target.value)}
              className="font-mono-tech rounded-[2px] border border-[#263944] bg-[#05080D] px-2.5 py-1.5 text-white"
            >
              {discoveredGemini.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={comparing}
            onClick={runComparison}
            className="font-hud inline-flex items-center gap-1.5 rounded-[2px] border border-[#00D9F5] bg-[#168BFF]/25 px-3.5 py-1.5 text-xs text-white disabled:opacity-50"
          >
            <GitCompare className="h-3.5 w-3.5 text-[#00D9F5]" />
            {comparing ? "RUNNING SUITE..." : "RUN COMPARISON SUITE"}
          </button>
        </div>

        {comparisonResults.length > 0 && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {comparisonResults.map((r) => (
              <div key={r.test_id} className="rounded-[2px] border border-[#263944] bg-[#090F16] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-hud text-xs font-bold text-[#00D9F5] uppercase">
                    {r.provider_slug} · {r.model_identifier}
                  </span>
                  <StatusIndicator state={r.provider_state} />
                </div>
                <div className="font-mono-tech mt-1 flex gap-3 text-[10px] text-[#8BA4B3]">
                  <span>HTTP {r.http_status ?? "N/A"}</span>
                  <span>{r.latency_ms}ms</span>
                  <span>{r.tokens_in}/{r.tokens_out} tok</span>
                </div>
                <div className="font-mono-tech mt-2 max-h-32 overflow-y-auto text-[11px] text-[#EAF7FC]">
                  {r.success ? r.response_text : r.error_message}
                </div>
              </div>
            ))}
          </div>
        )}
      </HUDFrame>

      {/* Filterable & Exportable History Console */}
      <HUDFrame
        title="PERSISTED TEST EXECUTION LOGS"
        badge={`${filteredHistory.length}`}
        rightSlot={
          <button
            type="button"
            onClick={exportHistoryJson}
            className="font-mono-tech inline-flex items-center gap-1 rounded-[2px] border border-[#263944] px-2 py-1 text-[10px] text-[#00D9F5] hover:border-[#00D9F5]"
          >
            <Download className="h-3 w-3" /> EXPORT JSON
          </button>
        }
      >
        <div className="mb-2 flex flex-wrap gap-2 text-xs">
          <select
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="font-mono-tech rounded-[2px] border border-[#263944] bg-[#05080D] px-2 py-1 text-[10.5px] text-white"
          >
            <option value="all">All Providers</option>
            <option value="openai">OpenAI</option>
            <option value="gemini">Google Gemini</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="font-mono-tech rounded-[2px] border border-[#263944] bg-[#05080D] px-2 py-1 text-[10.5px] text-white"
          >
            <option value="all">All Outcomes</option>
            <option value="passed">Passed</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div className="max-h-64 overflow-x-auto">
          <table className="font-mono-tech w-full text-left text-[10.5px]">
            <thead className="border-b border-[#263944] text-[#8BA4B3]">
              <tr>
                <th className="py-1.5">PROVIDER</th>
                <th>MODEL</th>
                <th>KIND</th>
                <th>HTTP</th>
                <th>LATENCY</th>
                <th>STATE / ERROR</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.map((r) => (
                <tr key={r.id} className="border-b border-[#263944]/40 text-[#EAF7FC]">
                  <td className="py-1.5 font-semibold text-[#00D9F5] uppercase">{r.provider_slug}</td>
                  <td>{r.model_identifier || "-"}</td>
                  <td>{r.test_kind}</td>
                  <td>{r.http_status ?? "N/A"}</td>
                  <td>{r.latency_ms}ms</td>
                  <td>
                    <span className={r.status === "passed" ? "text-[#23D99A]" : "text-[#FF8A91]"}>
                      {r.error_category !== "none" ? r.error_category : r.status.toUpperCase()}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </HUDFrame>
    </div>
  );
}
