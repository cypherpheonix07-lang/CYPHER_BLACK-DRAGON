import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AetherCore } from "./components/AetherCore";
import { ALL_MODULES, TacticalDock } from "./components/TacticalDock";
import { useHudStore } from "./stores/hudStore";

describe("AETHER Spatial HUD Components", () => {
  it("renders all 20 navigation modules in registry", () => {
    expect(ALL_MODULES).toHaveLength(20);
  });

  it("renders AetherCore telemetry state accurately", () => {
    render(
      <AetherCore
        coreState="IDLE"
        activeModel="gemini-3-flash-preview"
        taskTitle="Telemetry Active"
        deviceCount={6}
        cpuPercent={42}
        audioLevel={0.2}
        sentinelState="SECURE"
        reducedMotion={true}
      />
    );
    expect(screen.getByText("STANDBY // ONLINE")).toBeTruthy();
    expect(screen.getByText("42%")).toBeTruthy();
    expect(screen.getByText("gemini-3-flash-preview")).toBeTruthy();
  });

  it("renders TacticalDock with core shortcuts", () => {
    render(
      <TacticalDock
        activeModule="command-centre"
        onSelect={() => {}}
        drawerOpen={false}
        onToggleDrawer={() => {}}
      />
    );
    expect(screen.getByText("Home")).toBeTruthy();
    expect(screen.getByText("Voice")).toBeTruthy();
    expect(screen.getByText("Security")).toBeTruthy();
    expect(screen.getByText("All 20")).toBeTruthy();
  });

  it("updates Zustand HUD state cleanly", () => {
    useHudStore.getState().setCoreState("LISTENING");
    useHudStore.getState().setActiveModule("voice");
    expect(useHudStore.getState().coreState).toBe("LISTENING");
    expect(useHudStore.getState().activeModule).toBe("voice");
  });
});
