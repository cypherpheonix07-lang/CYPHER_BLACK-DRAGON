import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CameraConsentModal } from "../components/gesture/CameraConsentModal";
import { useImmersiveMode } from "../hooks/useImmersiveMode";
import { cognitiveOsApi } from "../services/cognitiveOsApi";
import { useHudStore } from "../stores/hudStore";

afterEach(() => {
  useHudStore.getState().setImmersiveMode(false);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Immersive mode, camera consent modal & abort propagation", () => {
  it("enters and exits immersive mode with Escape fallback when Fullscreen API is unavailable", async () => {
    const { result } = renderHook(() => useImmersiveMode());
    expect(result.current.immersiveMode).toBe(false);

    await act(async () => {
      await result.current.enterImmersive();
    });
    expect(useHudStore.getState().immersiveMode).toBe(true);

    act(() => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    expect(useHudStore.getState().immersiveMode).toBe(false);
  });

  it("handles camera consent cancel and allow with session-only checkbox", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();

    render(<CameraConsentModal open={true} onCancel={onCancel} onConfirm={onConfirm} />);

    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByTestId("camera-consent-cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("camera-consent-dont-show"));
    fireEvent.click(screen.getByTestId("camera-consent-allow"));
    expect(onConfirm).toHaveBeenCalledWith(true);
  });

  it("forwards AbortSignal into fetch() for cognitiveOsApi.dispatchTask", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          conversation_id: "c1",
          content: "ok",
          provider: "ollama",
          model: "local",
          agent_slug: "personal_assistant",
          task_id: "t1",
          requires_approval: false,
        }),
    });
    vi.stubGlobal("fetch", fetchSpy);

    const ctrl = new AbortController();
    await cognitiveOsApi.dispatchTask({ prompt: "hello" }, undefined, ctrl.signal);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(init.signal).toBe(ctrl.signal);
  });
});
