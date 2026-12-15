import { Suspense, useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { LiveConsole } from "../components/console/SystemConsolePrimitives";
import { HUDFrame } from "../components/hud/HUDFrame";
import { MetricWidget, StatusIndicator } from "../components/hud/HudPrimitives";
import { DataFreshnessBadge } from "../components/status/DataFreshnessBadge";
import {
  ConnectionCard,
  RadialGauge,
} from "../components/telemetry/TelemetryWidgets";
import { apiRequest } from "../services/api";
import { useHudStore } from "../stores/hudStore";
import { LazySystemTelemetryScene } from "../three";
import type {
  LiveTelemetry,
  ProviderHealthSnapshot,
  SystemCapabilities,
} from "../types/aether";

export function SystemMonitorPage({
  onLockedError,
  telemetry,
  capabilities,
}: {
  onLockedError: (r: string) => void;
  telemetry: LiveTelemetry | null;
  capabilities: SystemCapabilities | null;
}) {
  const {
    qualityTierOverride,
    wsStatus,
    wsLastUpdatedAt,
    wsError,
    providerHealth,
    setProviderHealth,
  } = useHudStore();
  const [backendReady, setBackendReady] = useState<{
    ready: boolean;
    database: string;
    ram_available_gb: number;
  } | null>(null);
  const [summary, setSummary] = useState({
    total: 0,
    passed: 0,
    failed: 0,
    average_latency_ms: 0,
  });
  const [refreshing, setRefreshing] = useState(false);

  const loadMonitor = useCallback(async () => {
    const [readyRes, histRes, provRes] = await Promise.all([
      fetch("/ready")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      apiRequest<{ summary: typeof summary }>(
        "/api/v1/providers/test-history",
        {},
        onLockedError,
      ).catch(() => ({
        summary: { total: 0, passed: 0, failed: 0, average_latency_ms: 0 },
      })),
      apiRequest<{ providers: ProviderHealthSnapshot[] }>(
        "/api/v1/providers/health",
        {},
        onLockedError,
      ).catch(() => ({
        providers: [],
      })),
    ]);
    setBackendReady(readyRes);
    setSummary(histRes.summary);
    setProviderHealth(provRes.providers);
  }, [onLockedError, setProviderHealth]);

  useEffect(() => {
    queueMicrotask(() => {
      loadMonitor().catch(() => {});
    });
  }, [loadMonitor]);

  const refreshSafe = async () => {
    setRefreshing(true);
    try {
      await apiRequest(
        "/api/v1/providers/health/refresh",
        { method: "POST" },
        onLockedError,
      );
      await loadMonitor();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <DataFreshnessBadge
          source="SYSTEM TELEMETRY"
          lastUpdatedAt={wsLastUpdatedAt}
          connectionStatus={wsStatus}
          error={wsError}
        />
        <button
          type="button"
          onClick={refreshSafe}
          className="aether-mono aether-os-btn-primary inline-flex items-center gap-1 px-3 py-1 text-[10px]"
        >
          <RefreshCw
            className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`}
          />{" "}
          REFRESH HEALTH
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <HUDFrame title="BACKEND & DB">
          <div className="flex items-center justify-between">
            <span
              className="aether-mono text-sm font-bold"
              style={{ color: "var(--os-text-primary)" }}
            >
              {backendReady?.ready ? "ONLINE" : "CHECK"}
            </span>
            <StatusIndicator
              state={backendReady?.ready ? "connected" : "disconnected"}
            />
          </div>
          <div
            className="aether-mono mt-1 text-[10px]"
            style={{ color: "var(--os-text-secondary)" }}
          >
            DB: {backendReady?.database ?? "sqlite"} · QUALITY:{" "}
            {qualityTierOverride}
          </div>
        </HUDFrame>
        <MetricWidget
          label="TEST RUNS"
          value={summary.total}
          sublabel={`${summary.passed} passed / ${summary.failed} failed`}
        />
        <MetricWidget
          label="AVG API LATENCY"
          value={`${summary.average_latency_ms} ms`}
          accent="blue"
        />
        <MetricWidget
          label="SIMULATED DEMO MODE"
          value={capabilities?.simulated_devices_enabled ? "ON" : "OFF"}
          accent="warning"
        />
      </div>

      {/* Real Host Resource Dials + 3D Compute Topology */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <HUDFrame title="SYSTEM RESOURCES (PSUTIL LIVE OR UNAVAILABLE)">
            <div className="grid grid-cols-2 gap-3">
              <RadialGauge
                label="CPU"
                value={telemetry ? telemetry.cpu.percent : null}
              />
              <RadialGauge
                label="MEMORY"
                value={telemetry ? telemetry.memory.percent : null}
              />
            </div>
            <div className="mt-3 space-y-1.5">
              {(telemetry?.top_processes ?? []).slice(0, 5).map((p) => (
                <div
                  key={p.pid}
                  className="aether-mono aether-os-inset flex justify-between px-2.5 py-1 text-[10.5px]"
                >
                  <span className="truncate">
                    {p.name} ({p.pid})
                  </span>
                  <span style={{ color: "rgb(var(--os-accent-rgb))" }}>
                    {p.memory_mb} MB
                  </span>
                </div>
              ))}
            </div>
          </HUDFrame>
        </div>

        <div className="space-y-3 lg:col-span-7">
          <HUDFrame title="3D COMPUTE TELEMETRY & PROVIDER MATRIX">
            <Suspense fallback={<div className="h-[190px]" />}>
              <LazySystemTelemetryScene
                perCore={telemetry?.cpu.per_core ?? []}
                ramPercent={telemetry?.memory.percent ?? 0}
              />
            </Suspense>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {providerHealth.map((p) => (
                <ConnectionCard key={p.slug} provider={p} />
              ))}
            </div>
          </HUDFrame>
        </div>
      </div>
    </div>
  );
}

export function LiveConsolePage() {
  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 pt-3 pb-24">
      <HUDFrame
        title="LIVE CONSOLE // REAL-TIME EVENT STREAM"
        subtitle="Sanitized structured application telemetry & provider events (all credentials scrubbed)"
        badge="READ-ONLY SAFE"
      >
        <LiveConsole maxHeightClass="max-h-[65vh]" />
      </HUDFrame>
    </div>
  );
}
