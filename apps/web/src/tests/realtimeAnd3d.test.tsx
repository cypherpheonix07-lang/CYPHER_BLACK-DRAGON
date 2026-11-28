import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseModuleFromHash } from "../app/router";
import { AetherCore } from "../components/AetherCore";
import { SidebarNav } from "../components/SidebarNav";
import { ActionLifecycleBar } from "../components/status/ActionLifecycleBar";
import { DataFreshnessBadge } from "../components/status/DataFreshnessBadge";
import { CommandCentreView } from "../modules/CommandCentreView";
import { GestureIntelligenceView } from "../modules/MultimodalModules";
import { RealtimeConnectionManager } from "../services/realtime/connectionManager";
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

  it("parses valid hash routes and navigates cleanly in SidebarNav", () => {
    expect(parseModuleFromHash("#/gestures")).toBe("gestures");
    expect(parseModuleFromHash("#/nonexistent-view")).toBe("command-centre");

    const onSelect = vi.fn();
    render(
      <SidebarNav
        activeModule="voice"
        collapsed={false}
        mobileOpen={false}
        onSelect={onSelect}
        onToggleCollapsed={() => {}}
        onCloseMobile={() => {}}
      />
    );
    const voiceBtn = screen.getByTitle("Voice Intelligence");
    expect(voiceBtn.getAttribute("aria-current")).toBe("page");
    act(() => {
      fireEvent.click(screen.getByTitle("Calendar Command"));
    });
    expect(onSelect).toHaveBeenCalledWith("calendar");
  });

  it("shows honest AUDIO IDLE bar when idle and MIC ACTIVE when listening", () => {
    const { rerender } = render(
      <AetherCore
        coreState="IDLE"
        activeModel="aether-offline-v1"
        taskTitle="Standby"
        deviceCount={2}
        cpuPercent={10}
        audioLevel={0}
        sentinelState="SECURE"
        reducedMotion={true}
      />
    );
    expect(screen.getByText("AUDIO IDLE")).toBeTruthy();

    rerender(
      <AetherCore
        coreState="LISTENING"
        activeModel="aether-offline-v1"
        taskTitle="Listening"
        deviceCount={2}
        cpuPercent={10}
        audioLevel={0.6}
        sentinelState="SECURE"
        reducedMotion={true}
      />
    );
    expect(screen.getByText("MIC ACTIVE")).toBeTruthy();
  });

  it("defaults to Standard Mode and explicitly toggles Immersive 3D Mode", () => {
    useHudStore.getState().setImmersiveMode(false);
    render(
      <AetherCore
        coreState="IDLE"
        activeModel="aether-offline-v1"
        taskTitle="Standby"
        deviceCount={2}
        cpuPercent={12}
        audioLevel={0}
        sentinelState="SECURE"
        reducedMotion={true}
      />
    );
    const toggleBtn = screen.getByRole("button", { name: /ENTER IMMERSIVE 3D/i });
    expect(toggleBtn.getAttribute("aria-pressed")).toBe("false");
    act(() => {
      fireEvent.click(toggleBtn);
    });
    expect(useHudStore.getState().immersiveMode).toBe(true);
    expect(screen.getByRole("button", { name: /EXIT IMMERSIVE 3D/i })).toBeTruthy();

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /EXIT IMMERSIVE 3D/i }));
    });
    expect(useHudStore.getState().immersiveMode).toBe(false);
  });

  it("keeps laptop camera off by default, stops cleanly, and handles denied permissions", async () => {
    const stopTrack = vi.fn();
    const getUserMedia = vi
      .fn()
      .mockResolvedValueOnce({ getTracks: () => [{ stop: stopTrack }] })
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

  it("renders CommandCentre layout, ReactorCore radial segments, and RadialLauncher controls", async () => {
    const onNavigate = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ devices: [], notes: [], integrations: [], providers: [] }),
      })
    );

    render(
      <CommandCentreView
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
          disks: [
            {
              device: "C:",
              mountpoint: "C:\\",
              fstype: "NTFS",
              status: "OK",
              total_gb: 500,
              used_gb: 210,
              free_gb: 290,
              percent: 42,
            },
          ],
          removable_drives: [],
          battery: null,
          top_processes: [],
        }}
        sentinel={null}
        capabilities={{
          platform: "Windows",
          providers: { openai_key_set: false, gemini_key_set: false },
          audio: { python_mic_available: true, local_tts_available: true, offline_stt_note: "ok" },
          simulated_devices_enabled: true,
          sentinel_default_grace_seconds: 10,
        }}
        coreState="IDLE"
        setCoreState={vi.fn()}
        perspective3D={true}
        reducedMotion={true}
        onNavigate={onNavigate}
        onLockNow={vi.fn()}
        onLockedError={vi.fn()}
      />
    );

    expect(screen.getByLabelText("AETHER Multi-Ring Circular Reactor")).toBeTruthy();
    expect(screen.getByText("NETWORK & BACKEND BUS")).toBeTruthy();
    expect(screen.getByText("AI & GITHUB STATUS")).toBeTruthy();
    expect(screen.getByText("RESOURCE TELEMETRY")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /RADIAL LAUNCHER/i }));
    });
    expect(screen.getByRole("menuitem", { name: /Launch GitHub Explorer/i })).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Reactor segment: API Testing Lab/i }));
    });
    expect(onNavigate).toHaveBeenCalledWith("api-testing-lab");
  });
});
