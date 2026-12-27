import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WelcomeSequence } from "../components/welcome/WelcomeSequence";
import { resolveAetherCoreState } from "../three/core/CoreStateController";
import { CORE_STATE_PROFILES } from "../three/core/coreStates";

describe("AETHER Cinematic Welcome & 3D Core State Machine", () => {
  it("maps every live application condition to the proper AetherCoreState", () => {
    expect(resolveAetherCoreState({ isBooting: true })).toBe("INITIALISING");
    expect(resolveAetherCoreState({ hasError: true })).toBe("ERROR");
    expect(resolveAetherCoreState({ coreState: "LOCKED" })).toBe("ERROR");
    expect(resolveAetherCoreState({ voiceMode: "listening" })).toBe("LISTENING");
    expect(resolveAetherCoreState({ voiceMode: "speaking" })).toBe("SPEAKING");
    expect(resolveAetherCoreState({ coreState: "EXECUTING" })).toBe("EXECUTING");
    expect(resolveAetherCoreState({ agentState: "thinking" })).toBe("THINKING");
    expect(resolveAetherCoreState({ coreState: "PROCESSING" })).toBe("PROCESSING");
    expect(resolveAetherCoreState({ recentlyCompleted: true })).toBe("COMPLETED");
    expect(resolveAetherCoreState({ isOffline: true })).toBe("OFFLINE");
    expect(resolveAetherCoreState({ assistantEngaged: true })).toBe("READY");
    expect(resolveAetherCoreState({ pendingApprovalsCount: 2 })).toBe("APPROVAL_REQUIRED");
    expect(resolveAetherCoreState({ interrupted: true })).toBe("INTERRUPTED");
    expect(resolveAetherCoreState({})).toBe("IDLE");

    expect(Object.keys(CORE_STATE_PROFILES)).toHaveLength(13);
  });

  it("renders WelcomeSequence with honest readiness states and allows instant skip", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();

    render(
      <WelcomeSequence
        onComplete={onComplete}
        reducedMotion={true}
        readiness={{
          backendConnected: false,
          voiceAvailable: true,
          gatewayAvailable: false,
          wsStatus: "disconnected",
        }}
      />
    );

    expect(screen.getByText("AETHER INITIALISING")).toBeTruthy();
    expect(screen.getByText("WELCOME HOME, COMMANDER.")).toBeTruthy();
    expect(screen.getByText("AETHER IS ONLINE.")).toBeTruthy();
    expect(screen.getByText("LOCAL ENVIRONMENT STANDALONE")).toBeTruthy();
    expect(screen.getByText("VOICE INTERFACE READY")).toBeTruthy();
    expect(screen.getByText("MODEL GATEWAY DISCONNECTED")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /SKIP INTRO/i }));
    vi.advanceTimersByTime(120);
    expect(onComplete).toHaveBeenCalled();
    vi.useRealTimers();
  });
});
