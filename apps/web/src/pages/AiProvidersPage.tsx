import { Suspense, useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Key,
  Play,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { HUDFrame } from "../components/hud/HUDFrame";
import {
  ErrorState,
  LoadingState,
  StatusIndicator,
} from "../components/hud/HudPrimitives";
import { apiRequest } from "../services/api";
import {
  fetchIntegrationConfigStatus,
  INTEGRATION_SERVER_BASE_URL,
  mapClassificationToStatusIndicator,
  testAllIntegrationProviders,
  testIntegrationProvider,
  type IntegrationConfigStatusResponse,
  type IntegrationTestAllResponse,
} from "../services/integrationServer";
import { useHudStore } from "../stores/hudStore";
import { LazyNeuralNetworkScene } from "../three";
import type {
  ModuleId,
  ProviderHealthSnapshot,
  ProviderTestRunRecord,
} from "../types/aether";

interface DiscoveredModel {
  model_identifier: string;
  display_name: string;
  capabilities: string[];
}

export function AiProvidersPage({
  onLockedError,
  onNavigate,
}: {
  onLockedError: (r: string) => void;
  onNavigate: (mod: ModuleId) => void;
}) {
  const { setProviderHealth } = useHudStore();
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
  const [healthList, setHealthList] = useState<ProviderHealthSnapshot[]>([]);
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
  const [discoveredMap, setDiscoveredMap] = useState<
    Record<string, DiscoveredModel[]>
  >({});
  const [selectedTestModel, setSelectedTestModel] = useState<
    Record<string, string>
  >({
    openai: "gpt-4o-mini",
    gemini: "gemini-2.5-flash",
  });
  const [routing, setRouting] = useState({
    mode: "auto",
    preferred_model: "aether-offline-v1",
    fallback_enabled: true,
  });
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [showKey, setShowKey] = useState<Record<string, boolean>>({});
  const [persistDraft, setPersistDraft] = useState<Record<string, boolean>>({
    openai: false,
    gemini: false,
  });
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [history, setHistory] = useState<ProviderTestRunRecord[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [localConfig, setLocalConfig] =
    useState<IntegrationConfigStatusResponse | null>(null);
  const [localAllProbe, setLocalAllProbe] =
    useState<IntegrationTestAllResponse | null>(null);
  const [localProbing, setLocalProbing] = useState(false);
  const [localOffline, setLocalOffline] = useState(false);

  const probeLocalIntegrationServer = useCallback(async () => {
    setLocalProbing(true);
    try {
      const [cfg, allRes] = await Promise.all([
        fetchIntegrationConfigStatus(),
        testAllIntegrationProviders(),
      ]);
      setLocalConfig(cfg);
      setLocalAllProbe(allRes);
      setLocalOffline(false);

      const oaModels = allRes.results.openai.sample_models || [];
      const gmModels = allRes.results.gemini.sample_models || [];
      if (oaModels.length > 0) {
        setDiscoveredMap((prev) => ({
          ...prev,
          openai: oaModels.map((id) => ({
            model_identifier: id,
            display_name: id,
            capabilities: ["chat"],
          })),
        }));
      }
      if (gmModels.length > 0) {
        setDiscoveredMap((prev) => ({
          ...prev,
          gemini: gmModels.map((id) => ({
            model_identifier: id,
            display_name: id,
            capabilities: ["generateContent"],
          })),
        }));
      }
    } catch {
      setLocalOffline(true);
    } finally {
      setLocalProbing(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [provRes, healthRes, histRes] = await Promise.all([
        apiRequest<{
          providers: typeof providers;
          models: typeof models;
          routing: typeof routing;
        }>("/api/v1/ai/providers", {}, onLockedError),
        apiRequest<{ providers: ProviderHealthSnapshot[] }>(
          "/api/v1/providers/health",
          {},
          onLockedError,
        ),
        apiRequest<{ runs: ProviderTestRunRecord[] }>(
          "/api/v1/providers/test-history?limit=15",
          {},
          onLockedError,
        ),
      ]);
      setProviders(provRes.providers);
      setModels(provRes.models);
      setRouting(provRes.routing);
      setHealthList(healthRes.providers);
      setProviderHealth(healthRes.providers);
      setHistory(histRes.runs);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed loading provider registry",
      );
    } finally {
      setLoading(false);
    }
  }, [onLockedError, setProviderHealth]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadAll();
    });
    fetchIntegrationConfigStatus()
      .then((cfg) => {
        setLocalConfig(cfg);
        setLocalOffline(false);
      })
      .catch(() => setLocalOffline(true));
  }, [loadAll]);

  const validateKey = async (slug: "openai" | "gemini") => {
    setBusySlug(slug);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const draft = (keyDrafts[slug] || "").trim();
      const res = await apiRequest<{
        valid: boolean;
        provider_state: string;
        http_status?: number;
        latency_ms: number;
        tested_model?: string;
        discovered_models_count: number;
        tokens_in: number;
        tokens_out: number;
        message: string;
      }>(
        `/api/v1/providers/${slug}/validate`,
        {
          method: "POST",
          body: JSON.stringify({
            api_key: draft || null,
            model_identifier: selectedTestModel[slug] || null,
            persist: Boolean(draft && persistDraft[slug]),
          }),
        },
        onLockedError,
      );
      if (draft && persistDraft[slug]) {
        setKeyDrafts((prev) => ({ ...prev, [slug]: "" }));
      }
      setFeedback(
        `${slug.toUpperCase()} -> ${res.provider_state.toUpperCase()} (${res.latency_ms}ms${res.http_status ? `, HTTP ${res.http_status}` : ""}): ${res.message}`,
      );
      await loadAll();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Validation request failed",
      );
    } finally {
      setBusySlug(null);
    }
  };

  const discoverModels = async (slug: "openai" | "gemini") => {
    setBusySlug(slug);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const draft = (keyDrafts[slug] || "").trim();
      const res = await apiRequest<{
        discovered: boolean;
        models: DiscoveredModel[];
        latency_ms?: number;
        message?: string;
      }>(
        `/api/v1/providers/${slug}/models/discover`,
        { method: "POST", body: JSON.stringify({ api_key: draft || null }) },
        onLockedError,
      );
      setDiscoveredMap((prev) => ({ ...prev, [slug]: res.models }));
      if (res.models.length > 0) {
        setSelectedTestModel((prev) => ({
          ...prev,
          [slug]: res.models[0].model_identifier,
        }));
      }
      setFeedback(
        res.discovered
          ? `Discovered ${res.models.length} live ${slug.toUpperCase()} models (${res.latency_ms}ms).`
          : res.message || `No models returned for ${slug}`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Model discovery failed",
      );
    } finally {
      setBusySlug(null);
    }
  };

  const runQuickPromptTest = async (slug: "openai" | "gemini") => {
    setBusySlug(slug);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const draft = (keyDrafts[slug] || "").trim();
      const res = await apiRequest<{
        success: boolean;
        latency_ms: number;
        http_status?: number;
        tokens_in: number;
        tokens_out: number;
        response_text: string;
        error_message?: string;
      }>(
        `/api/v1/providers/${slug}/test`,
        {
          method: "POST",
          body: JSON.stringify({
            api_key: draft || null,
            model_identifier: selectedTestModel[slug],
            prompt: "Respond strictly with: AETHER_PROVIDER_OK",
          }),
        },
        onLockedError,
      );
      setFeedback(
        res.success
          ? `${slug.toUpperCase()} [${selectedTestModel[slug]}] OK in ${res.latency_ms}ms · Tokens ${res.tokens_in}/${res.tokens_out} · "${res.response_text}"`
          : `Test failed (${res.http_status || "ERR"}): ${res.error_message}`,
      );
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Test execution failed");
    } finally {
      setBusySlug(null);
    }
  };

  const removeCredential = async (slug: string) => {
    if (
      !window.confirm(
        `Remove stored encrypted credential for ${slug.toUpperCase()}?`,
      )
    )
      return;
    await apiRequest(
      `/api/v1/providers/${slug}/credential`,
      { method: "DELETE" },
      onLockedError,
    );
    setFeedback(
      `Stored encrypted credential cleared for ${slug.toUpperCase()}.`,
    );
    await loadAll();
  };

  const saveRouting = async (next: typeof routing) => {
    setRouting(next);
    await apiRequest(
      "/api/v1/ai/routing",
      { method: "PUT", body: JSON.stringify(next) },
      onLockedError,
    );
    setFeedback("Routing policy updated.");
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HUDFrame
        title="NEURAL PROVIDER TOPOLOGY // LIVE VALIDATION"
        badge={`${providers.length} ADAPTERS`}
        rightSlot={
          <button
            type="button"
            onClick={() => onNavigate("api-testing-lab")}
            className="aether-mono aether-os-btn-primary px-2.5 py-1 text-[10px]"
          >
            OPEN API TESTING LAB →
          </button>
        }
      >
        <Suspense fallback={<div className="h-[170px]" />}>
          <LazyNeuralNetworkScene
            providers={providers}
            activeAgent={routing.preferred_model}
          />
        </Suspense>
      </HUDFrame>

      <HUDFrame
        title="LOCAL PYTHON INTEGRATION SERVER (127.0.0.1:8000)"
        subtitle={`Server-side .env checks via ${INTEGRATION_SERVER_BASE_URL} — booleans & classifications only, never API keys`}
        badge={
          localOffline
            ? "OFFLINE"
            : localConfig
              ? `ENV: ${localConfig.app_env.toUpperCase()}`
              : "READY"
        }
        rightSlot={
          <button
            type="button"
            disabled={localProbing}
            onClick={probeLocalIntegrationServer}
            className="aether-mono aether-os-btn-primary inline-flex items-center gap-1 px-2.5 py-1 text-[10px] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${localProbing ? "animate-spin" : ""}`}
            />
            {localProbing ? "PROBING :8000..." : "TEST ALL (:8000)"}
          </button>
        }
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(["openai", "gemini", "github"] as const).map((slug) => {
            const probe = localAllProbe?.results?.[slug];
            const configured =
              slug === "openai"
                ? localConfig?.openai_configured
                : slug === "gemini"
                  ? localConfig?.gemini_configured
                  : localConfig?.github_configured;
            return (
              <div key={slug} className="aether-os-inset p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="aether-mono text-[11px] font-bold uppercase"
                    style={{ color: "var(--os-text-primary)" }}
                  >
                    {slug}
                  </span>
                  <StatusIndicator
                    state={
                      probe
                        ? mapClassificationToStatusIndicator(probe.result)
                        : configured
                          ? "unknown"
                          : "not_configured"
                    }
                    labelOverride={
                      probe
                        ? probe.result
                        : configured
                          ? "CONFIGURED"
                          : "NOT CONFIGURED"
                    }
                  />
                </div>
                <div
                  className="aether-mono mt-1 text-[9.5px]"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  {probe
                    ? `${probe.latency_ms}ms · ${probe.message}`
                    : localOffline
                      ? "Start `python main.py` on 127.0.0.1:8000 to probe live."
                      : `Model: ${
                          slug === "openai"
                            ? localConfig?.openai_test_model
                            : slug === "gemini"
                              ? localConfig?.gemini_test_model
                              : "GitHub REST /user"
                        }`}
                </div>
                <button
                  type="button"
                  disabled={localProbing}
                  onClick={async () => {
                    setLocalProbing(true);
                    try {
                      const res = await testIntegrationProvider(slug);
                      setLocalOffline(false);
                      setLocalAllProbe((prev) => ({
                        results: {
                          openai: prev?.results.openai ?? res,
                          gemini: prev?.results.gemini ?? res,
                          github: prev?.results.github ?? res,
                          [slug]: res,
                        },
                        summary: prev?.summary ?? {
                          total: 3,
                          authenticated: res.result === "AUTHENTICATED" ? 1 : 0,
                          timestamp: Date.now(),
                        },
                      }));
                      setFeedback(
                        `:8000 /test/${slug} -> ${res.result} (${res.latency_ms}ms): ${res.message}`,
                      );
                    } catch {
                      setLocalOffline(true);
                    } finally {
                      setLocalProbing(false);
                    }
                  }}
                  className="aether-mono aether-os-btn-primary mt-1.5 px-2 py-0.5 text-[9px]"
                >
                  PROBE /test/{slug}
                </button>
              </div>
            );
          })}
        </div>
      </HUDFrame>

      {loading && (
        <LoadingState message="Synchronizing provider registry & encryption status..." />
      )}
      {errorMsg && <ErrorState message={errorMsg} onRetry={loadAll} />}
      {feedback && (
        <div className="aether-mono aether-os-alert-info flex items-center gap-2 px-3 py-2 text-xs">
          <CheckCircle2
            className="h-4 w-4 shrink-0"
            style={{ color: "rgb(var(--os-ok-rgb))" }}
          />
          <span>{feedback}</span>
        </div>
      )}

      {/* OpenAI & Gemini Interactive Validation Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {(["openai", "gemini"] as const).map((slug) => {
          const snap = healthList.find((h) => h.slug === slug);
          const list = discoveredMap[slug] || [];
          const isBusy = busySlug === slug;
          return (
            <HUDFrame
              key={slug}
              title={
                slug === "openai"
                  ? "OPENAI API VALIDATOR"
                  : "GOOGLE GEMINI API VALIDATOR"
              }
              subtitle="Format check never counts as auth · transient keys never persisted unless toggled"
              rightSlot={<StatusIndicator state={snap?.state ?? "unknown"} />}
            >
              <div className="space-y-3 text-xs">
                <div
                  className="aether-mono aether-os-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-[10px]"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  <span>
                    KEY SOURCE: {snap?.key_source?.toUpperCase() || "NONE"} (
                    {snap?.masked_key || "unset"})
                  </span>
                  <span>
                    LATENCY:{" "}
                    {snap?.last_latency_ms
                      ? `${snap.last_latency_ms}ms`
                      : "N/A"}
                  </span>
                </div>

                {/* Credential input + Show/Hide + Optional Encrypted Storage */}
                <div className="space-y-1.5">
                  <label
                    className="aether-mono block text-[10px]"
                    style={{ color: "var(--os-text-secondary)" }}
                  >
                    API CREDENTIAL (
                    {snap?.configured
                      ? "optional override for transient test"
                      : "required to validate"}
                    )
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type={showKey[slug] ? "text" : "password"}
                      value={keyDrafts[slug] || ""}
                      onChange={(e) =>
                        setKeyDrafts((p) => ({ ...p, [slug]: e.target.value }))
                      }
                      placeholder={
                        slug === "openai" ? "sk-proj-..." : "AIza..."
                      }
                      className="aether-mono aether-os-input min-w-0 flex-1 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      aria-label={
                        showKey[slug] ? `Hide ${slug} key` : `Show ${slug} key`
                      }
                      onClick={() =>
                        setShowKey((p) => ({ ...p, [slug]: !p[slug] }))
                      }
                      className="aether-os-btn-ghost px-2"
                    >
                      {showKey[slug] ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <label
                    className="aether-mono flex items-center gap-2 text-[10px]"
                    style={{ color: "var(--os-text-secondary)" }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(persistDraft[slug])}
                      onChange={(e) =>
                        setPersistDraft((p) => ({
                          ...p,
                          [slug]: e.target.checked,
                        }))
                      }
                    />
                    Persist credential AES-256-GCM encrypted in SQLite vault
                    (unchecked = transient request memory only)
                  </label>
                </div>

                {/* Discovered Model Selector */}
                <div className="flex flex-wrap gap-2">
                  <select
                    value={selectedTestModel[slug] || ""}
                    onChange={(e) =>
                      setSelectedTestModel((p) => ({
                        ...p,
                        [slug]: e.target.value,
                      }))
                    }
                    className="aether-mono aether-os-input min-w-[160px] flex-1 px-2.5 py-1.5 text-xs"
                  >
                    {list.length > 0 ? (
                      list.map((m) => (
                        <option
                          key={m.model_identifier}
                          value={m.model_identifier}
                        >
                          {m.model_identifier}
                        </option>
                      ))
                    ) : (
                      <>
                        {models
                          .filter((m) => m.provider_slug === slug)
                          .map((m) => (
                            <option
                              key={m.model_identifier}
                              value={m.model_identifier}
                            >
                              {m.model_identifier}
                            </option>
                          ))}
                        <option
                          value={
                            slug === "openai"
                              ? "gpt-4o-mini"
                              : "gemini-2.5-flash"
                          }
                        >
                          {slug === "openai"
                            ? "gpt-4o-mini (default probe)"
                            : "gemini-2.5-flash (default probe)"}
                        </option>
                      </>
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => discoverModels(slug)}
                    className="aether-mono aether-os-btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${isBusy ? "animate-spin" : ""}`}
                    />{" "}
                    DISCOVER MODELS
                  </button>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => validateKey(slug)}
                    className="aether-mono aether-os-btn-solid inline-flex items-center gap-1 px-3 py-1.5 text-[10.5px] font-bold disabled:opacity-50"
                  >
                    <Key className="h-3.5 w-3.5" />
                    {isBusy ? "PROBING..." : "VALIDATE API KEY"}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => runQuickPromptTest(slug)}
                    className="aether-mono aether-os-btn-ok inline-flex items-center gap-1 px-3 py-1.5 text-[10.5px] disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" /> RUN SANITY PROMPT
                  </button>
                  <button
                    type="button"
                    onClick={() => removeCredential(slug)}
                    className="aether-mono aether-os-btn-crit inline-flex items-center gap-1 px-2.5 py-1.5 text-[10.5px]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> REMOVE DB KEY
                  </button>
                </div>
              </div>
            </HUDFrame>
          );
        })}
      </div>

      {/* Routing Policy & Connection Audit History */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <HUDFrame
            title="ROUTING & LOCAL FALLBACK POLICY"
            badge={routing.mode}
          >
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="aether-mono"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  ROUTING MODE
                </span>
                <select
                  value={routing.mode}
                  onChange={(e) =>
                    saveRouting({ ...routing, mode: e.target.value })
                  }
                  className="aether-mono aether-os-input px-2.5 py-1 text-xs"
                >
                  <option value="auto">Automatic Task Routing</option>
                  <option value="manual">Manual Preferred Model</option>
                </select>
              </div>
              <label
                className="aether-mono flex items-center gap-2"
                style={{ color: "var(--os-text-secondary)" }}
              >
                <input
                  type="checkbox"
                  checked={routing.fallback_enabled}
                  onChange={(e) =>
                    saveRouting({
                      ...routing,
                      fallback_enabled: e.target.checked,
                    })
                  }
                />
                Fallback chain: Cloud → Local Ollama → Offline Deterministic
              </label>
            </div>
          </HUDFrame>
        </div>

        <div className="lg:col-span-7">
          <HUDFrame
            title="VERIFIED CREDENTIAL & TEST HISTORY"
            badge={`${history.length} RUNS`}
          >
            <div className="max-h-52 space-y-1.5 overflow-y-auto">
              {history.map((run) => (
                <div
                  key={run.id}
                  className="aether-mono aether-os-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-[10px]"
                >
                  <span>
                    <strong style={{ color: "rgb(var(--os-accent-rgb))" }}>
                      {run.provider_slug.toUpperCase()}
                    </strong>{" "}
                    · {run.model_identifier || run.test_kind}
                  </span>
                  <div className="flex items-center gap-2">
                    <span style={{ color: "var(--os-text-secondary)" }}>
                      {run.latency_ms}ms
                    </span>
                    <StatusIndicator state={run.provider_state} />
                  </div>
                </div>
              ))}
            </div>
          </HUDFrame>
        </div>
      </div>
    </div>
  );
}
