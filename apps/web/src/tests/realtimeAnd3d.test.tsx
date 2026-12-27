import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseModuleFromHash } from "../app/router";
import { RadialFleetCore } from "../components/os/RadialFleetCore";
import { AetherOsShell } from "../components/os/AetherOsShell";
import { OverviewHub } from "../pages/os/OverviewHub";
import { ActionLifecycleBar } from "../components/status/ActionLifecycleBar";
import { DataFreshnessBadge } from "../components/status/DataFreshnessBadge";
import { processHandLandmarksForRgb } from "../hooks/useHandGestureRgb";
import { GestureIntelligenceView } from "../modules/MultimodalModules";
import {
  fetchIntegrationConfigStatus,
  mapClassificationToStatusIndicator,
  testAllIntegrationProviders,
} from "../services/integrationServer";
import { RealtimeConnectionManager } from "../services/realtime/connectionManager";
import { useAetherThemeStore } from "../stores/aetherThemeStore";
import { useHudStore } from "../stores/hudStore";
import { resolveQualityTier, type GraphicsCapabilities } from "../three/gpuDetect";
import { parseIncomingWsMessage } from "../types/events";

describe("Realtime Event Contract & Connection Manager", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("normalizes legacy backend frames and typed envelopes", () => {
    const legacy = parseIncomingWsMessage(
      JSON.stringify({ type: "telemetry_tick", payload: { telemetry: { cpu: { percent: 18 } } } })
    );
    expect(legacy[0].event).toBe("system.telemetry.updated");

    const sec = parseIncomingWsMessage(
      JSON.stringify({ type: "security_tick", payload: { sentinel: { state: "SECURE" } } })
    );
    expect(sec[0].event).toBe("security.presence.updated");

    const grace = parseIncomingWsMessage(
      JSON.stringify({
        type: "telemetry_tick",
        payload: { sentinel: { state: "GRACE_PERIOD", remaining_grace_seconds: 6.5 } },
      })
    );
    expect(grace[0].event).toBe("security.lock.grace_started");

    const canonical = parseIncomingWsMessage(
      JSON.stringify({
        event_id: "ev-123",
        event: "device.command.acknowledged",
        timestamp: 1700000000000,
        source: "devices",
        payload: { device: "desk-lamp" },
      })
    );
    expect(canonical[0].event_id).toBe("ev-123");
    expect(canonical[0].event).toBe("device.command.acknowledged");
  });

  it("deduplicates repeated event_ids and triggers onResync on reconnect", () => {
    vi.useFakeTimers();
    const instances: Array<{
      onopen: (() => void) | null;
      onmessage: ((ev: { data: string }) => void) | null;
      onclose: (() => void) | null;
      onerror: (() => void) | null;
      readyState: number;
      send: ReturnType<typeof vi.fn>;
      close: ReturnType<typeof vi.fn>;
    }> = [];

    class MockWebSocket {
      static OPEN = 1;
      onopen: (() => void) | null = null;
      onmessage: ((ev: { data: string }) => void) | null = null;
      onclose: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readyState = 1;
      send = vi.fn();
      close = vi.fn();
      constructor(public url: string) {
        instances.push(this);
      }
    }

    vi.stubGlobal("WebSocket", MockWebSocket);
    const mgr = new RealtimeConnectionManager();
    const received: string[] = [];
    const resynced = vi.fn();

    mgr.subscribe("assistant.tool.started", (env) => received.push(env.event_id));
    mgr.onResync(resynced);
    mgr.connect("tok-abc", "stream");

    expect(instances).toHaveLength(1);
    instances[0].onopen?.();

    const frame = JSON.stringify({
      event_id: "dup-1",
      event: "assistant.tool.started",
      timestamp: Date.now(),
      payload: {},
    });
    instances[0].onmessage?.({ data: frame });
    instances[0].onmessage?.({ data: frame });
    expect(received).toEqual(["dup-1"]);

    // Simulate drop -> exponential backoff 1000ms -> reconnect -> resync callback
    instances[0].onclose?.();
    vi.advanceTimersByTime(1100);
    expect(instances).toHaveLength(2);
    instances[1].onopen?.();
    expect(resynced).toHaveBeenCalledTimes(1);

    mgr.disconnect();
  });
});

describe("Status Indicators, Routing, and GPU Fallback", () => {
  it("renders ActionLifecycleBar across VERIFIED and PERMISSION_REQUIRED states", () => {
    const { rerender } = render(<ActionLifecycleBar phase="EXECUTING" detail="Toggle plug" />);
    expect(screen.getByText("EXECUTING")).toBeTruthy();
    expect(screen.getByText("Toggle plug")).toBeTruthy();

    rerender(<ActionLifecycleBar phase="PERMISSION_REQUIRED" detail="Approve external action" />);
    expect(screen.getByText("PERMISSION_REQUIRED")).toBeTruthy();
  });

  it("renders DataFreshnessBadge reconnecting state cleanly", () => {
    render(<DataFreshnessBadge source="TELEMETRY" lastUpdatedAt={null} connectionStatus="reconnecting" />);
    expect(screen.getByText(/RECONNECTING \(CACHED\)/)).toBeTruthy();
  });

  it("enforces FALLBACK 3D quality tier when WebGL is absent", () => {
    const noGpuCaps: GraphicsCapabilities = {
      webgl2: false,
      webgl1: false,
      webgpu: false,
      rendererName: "Unavailable",
      deviceMemoryGb: 2,
      isMobileViewport: false,
      reducedMotion: false,
    };
    expect(resolveQualityTier(noGpuCaps, "HIGH", false)).toBe("FALLBACK");

    const goodGpuCaps: GraphicsCapabilities = {
      ...noGpuCaps,
      webgl2: true,
      deviceMemoryGb: 16,
      rendererName: "Test WebGL2 GPU",
    };
    expect(resolveQualityTier(goodGpuCaps, "AUTO", false)).toBe("BALANCED");
    expect(resolveQualityTier(goodGpuCaps, "HIGH", false)).toBe("HIGH");
    expect(resolveQualityTier(goodGpuCaps, "AUTO", true)).toBe("FALLBACK");
  });

  it("parses valid hash routes and navigates via AetherOsShell across 6 Cognitive OS hubs", () => {
    expect(parseModuleFromHash("#/gestures")).toBe("gestures");
    expect(parseModuleFromHash("#/approvals")).toBe("approvals");
    expect(parseModuleFromHash("#/tasks")).toBe("tasks");
    expect(parseModuleFromHash("#/schedules")).toBe("schedules");
    expect(parseModuleFromHash("#/usage")).toBe("usage");
    expect(parseModuleFromHash("#/nonexistent-view")).toBe("command-centre");

    const onNavigate = vi.fn();
    render(
      <AetherOsShell
        user={{
          id: "u1",
          email: "op@aether.local",
          username: "op",
          role: "admin",
          display_name: "Operator",
          callsign: "CIPHER",
        }}
        activeModule="command-centre"
        wsStatus="connected"
        pendingApprovalsCount={2}
        specialistsCount={5}
        activeSessionsCount={1}
        sentinel={null}
        onNavigate={onNavigate}
        onOpenPalette={() => {}}
        onLockNow={() => {}}
        onLogout={() => {}}
      >
        <div>Stage Content</div>
      </AetherOsShell>
    );

    expect(screen.getByText("AETHER OS")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Primary Cognitive OS Navigation" })).toBeTruthy();

    act(() => {
      fireEvent.click(screen.getAllByRole("button", { name: /AGENTS/i })[0]);
    });
    expect(onNavigate).toHaveBeenCalledWith("agents");
  });

  it("renders RadialFleetCore cleanly and updates preferredChatAgent handoff", () => {
    const { container } = render(
      <RadialFleetCore
        activeAgents={2}
        totalAgents={5}
        pendingApprovals={1}
        runningTasks={2}
        coreState="IDLE"
      />
    );
    expect(container.querySelector("svg")).toBeTruthy();

    useHudStore.getState().setPreferredChatAgent("coding_agent");
    expect(useHudStore.getState().preferredChatAgent).toBe("coding_agent");
    useHudStore.getState().setPreferredChatAgent("");
  });

  it("keeps laptop camera off by default, stops cleanly, and handles denied permissions", async () => {
    const stopTrack = vi.fn();
    const fakeVideoTrack = { readyState: "live", stop: stopTrack, addEventListener: vi.fn() };
    const getUserMedia = vi
      .fn()
      .mockResolvedValueOnce({
        getVideoTracks: () => [fakeVideoTrack],
        getTracks: () => [fakeVideoTrack],
      })
      .mockRejectedValueOnce(new Error("PermissionDeniedError"));

    vi.stubGlobal("navigator", {
      ...navigator,
      mediaDevices: { getUserMedia },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ profiles: [] }),
        json: async () => ({ profiles: [] }),
      })
    );

    render(<GestureIntelligenceView onLockedError={() => {}} onNavigate={() => {}} />);

    // Camera is never started automatically
    expect(screen.getByText(/PRIVACY: LOCAL BROWSER TRACKING ONLY/i)).toBeTruthy();
    expect(getUserMedia).not.toHaveBeenCalled();

    // Explicit opt-in activation -> active indicator -> stop control releases tracks
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /ENABLE CAMERA \(OPT-IN\)/i }));
    });
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText("CAMERA ACTIVE")).toBeTruthy());

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /STOP CAMERA/i }));
    });
    expect(stopTrack).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Webcam stopped.")).toBeTruthy();

    // Denied permission falls back gracefully without crashing
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /ENABLE CAMERA \(OPT-IN\)/i }));
    });
    await waitFor(() =>
      expect(screen.getByText(/Webcam permission denied or hardware missing/i)).toBeTruthy()
    );
  });

  it("renders redesigned Cognitive OS OverviewHub with RadialFleetCore, spend trend, and agent navigation", async () => {
    const onNavigate = vi.fn();
    const overviewPayload = {
      fleet: {
        total_agents: 5,
        specialists_count: 5,
        pending_approvals: 1,
        running_tasks: 2,
        closed_24h: 4,
        total_tasks: 7,
        success_rate_pct: 95,
      },
      spend: { today_usd: 1.25, total_usd: 4.5, today_by_provider: { gemini: 1.25 } },
      waiting_on_you: [],
      schedule_preview: [],
      recent_activity: [],
      gateway: { measured: true, totals: { requests: 3, errors: 0, fallbacks: 0, tokens_in: 100, tokens_out: 50 } },
      agents: [
        {
          id: "1",
          slug: "personal_assistant",
          name: "CORE",
          specialist_role: "CORE",
          description: "Lead",
          allowed_tools: [],
          preferred_model: "gemini-3-flash-preview",
          requires_approval_for_mutations: false,
          is_enabled: true,
          status: "WORKING",
        },
      ],
      tasks: [],
      totals: { today_usd: 1.25, last_7_days_usd: 2.0, this_month_usd: 4.5, projected_month_usd: 9.0, total_tokens: 150, responses_count: 3 },
      daily_14d: [],
      by_agent: [],
      budget: { monthly_limit_usd: 120, alert_threshold_pct: 80, spent_month_usd: 4.5 },
      external_quota_limits: { status: "unavailable", reason: "Not exposed" },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify(overviewPayload),
        json: async () => overviewPayload,
      })
    );

    render(
      <OverviewHub
        user={{
          id: "u1",
          email: "op@aether.local",
          username: "op",
          role: "admin",
          display_name: "Operator",
          callsign: "CIPHER",
        }}
        telemetry={{
          timestamp: Date.now(),
          hostname: "AETHER-CORE",
          os: "Windows",
          arch: "AMD64",
          uptime_seconds: 1200,
          cpu: { percent: 34, per_core: [30, 38], core_count: 2, freq_mhz: 3600, temp_c: null },
          memory: { percent: 52, used_gb: 8.2, total_gb: 16, available_gb: 7.8 },
          network: { download_kbps: 120, upload_kbps: 45, bytes_recv_mb: 240, bytes_sent_mb: 88 },
          disks: [],
          removable_drives: [],
          battery: null,
          top_processes: [],
        }}
        coreState="IDLE"
        onNavigate={onNavigate}
        onLockedError={vi.fn()}
      />
    );

    await waitFor(() => expect(screen.getByText(/CIPHER/)).toBeTruthy());
    expect(screen.getByText("OPERATOR APPROVAL QUEUE")).toBeTruthy();
    expect(screen.getByText("MODEL ECONOMICS")).toBeTruthy();
    // MODEL ECONOMICS starts collapsed by default on 768px-friendly layout (§5.3)
    fireEvent.click(screen.getByText("MODEL ECONOMICS"));
    expect(screen.getByText("SPEND / TODAY")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^AGENT FLEET$/i }));
    });
    expect(onNavigate).toHaveBeenCalledWith("agents");
  });

  it("maps 1-5 fingers, fist, and pinch to real-time RGB states and 3D parallax", () => {
    const baseHand = (ext: [boolean, boolean, boolean, boolean, boolean], pinchDist = 0.22) => {
      const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7, z: 0 }));
      lm[2] = { x: 0.4, y: 0.6, z: 0 };
      lm[4] = { x: ext[0] ? 0.25 : 0.41, y: 0.52, z: 0 };
      lm[9] = { x: 0.25, y: 0.35, z: 0 };
      const pairs: Array<[number, number]> = [
        [6, 8],
        [10, 12],
        [14, 16],
        [18, 20],
      ];
      pairs.forEach(([pip, tip], i) => {
        lm[pip] = { x: 0.5, y: 0.5, z: 0 };
        lm[tip] = { x: i === 0 ? lm[4].x + pinchDist : 0.5, y: ext[i + 1] ? 0.2 : 0.65, z: 0 };
      });
      return lm;
    };

    // Fist -> THINKING (Violet)
    processHandLandmarksForRgb(baseHand([false, false, false, false, false]));
    expect(useHudStore.getState().aiRgbMode).toBe("THINKING");

    // 1 finger -> RED
    processHandLandmarksForRgb(baseHand([false, true, false, false, false]));
    expect(useHudStore.getState().rgbTarget).toEqual({ r: 255, g: 40, b: 65 });

    // 2 fingers -> GREEN
    processHandLandmarksForRgb(baseHand([false, true, true, false, false]));
    expect(useHudStore.getState().rgbTarget).toEqual({ r: 0, g: 255, b: 136 });

    // 3 fingers -> BLUE/CYAN
    processHandLandmarksForRgb(baseHand([false, true, true, true, false]));
    expect(useHudStore.getState().rgbTarget).toEqual({ r: 0, g: 229, b: 255 });

    // 5 fingers -> RGB CYCLE
    processHandLandmarksForRgb(baseHand([true, true, true, true, true]));
    expect(useHudStore.getState().aiRgbMode).toBe("CYCLE");
    expect(useHudStore.getState().glowIntensity).toBeGreaterThan(0.6);
    expect(useHudStore.getState().pointerParallax.x).toBeGreaterThan(0);
  });

  it("applies obsidian-cyan dark palette and light surface contrast token and injects --os-on-accent contrast token", () => {
    const store = useAetherThemeStore.getState();
    store.setPalette("cyan");
    store.setPalette("light");
    expect(document.documentElement.dataset.aetherTheme).toBe("light");
    expect(document.documentElement.style.getPropertyValue("--os-on-accent")).toBe("#FFFFFF");

    store.toggleLightMode();
    expect(useAetherThemeStore.getState().palette).toBe("cyan");
    expect(document.documentElement.style.getPropertyValue("--os-on-accent")).toBe("#03060A");
  });

  it("queries 127.0.0.1:8000 integration client and maps classifications cleanly", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          app_env: "development",
          openai_configured: true,
          gemini_configured: false,
          github_configured: true,
          openai_test_model: "gpt-5.5",
          gemini_test_model: "gemini-2.5-flash",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          results: {
            openai: { provider: "openai", result: "AUTHENTICATED", configured: true, http_status: 200, latency_ms: 42, message: "ok" },
            gemini: { provider: "gemini", result: "NOT_CONFIGURED", configured: false, http_status: null, latency_ms: 0, message: "missing" },
            github: { provider: "github", result: "AUTHENTICATED", configured: true, http_status: 200, latency_ms: 55, message: "ok" },
          },
          summary: { total: 3, authenticated: 2, timestamp: 1 },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const cfg = await fetchIntegrationConfigStatus();
    expect(cfg.openai_configured).toBe(true);
    const all = await testAllIntegrationProviders();
    expect(all.summary.authenticated).toBe(2);
    expect(mapClassificationToStatusIndicator("AUTHENTICATED")).toBe("connected");
    expect(mapClassificationToStatusIndicator("NOT_CONFIGURED")).toBe("not_configured");
    expect(mapClassificationToStatusIndicator("RATE_LIMIT_OR_QUOTA_EXCEEDED")).toBe("rate_limited");
  });
});
