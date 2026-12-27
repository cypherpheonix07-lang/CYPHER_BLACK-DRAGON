import { useCallback, useEffect, useRef } from "react";
import { useHudStore } from "../stores/hudStore";

async function invokeTauriFullscreen(fullscreen: boolean): Promise<void> {
  if (typeof window === "undefined") return;
  const win = window as unknown as {
    __TAURI_INTERNALS__?: { invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown> };
  };
  if (typeof win.__TAURI_INTERNALS__?.invoke === "function") {
    try {
      await win.__TAURI_INTERNALS__.invoke("set_window_fullscreen", { fullscreen });
    } catch {
      // Fallback cleanly to CSS full-viewport mode
    }
  }
}

/**
 * Manages AETHER Immersive Mode (Fullscreen API with graceful CSS fallback).
 * Invariant: entering or exiting immersive mode NEVER activates camera or microphone.
 */
export function useImmersiveMode() {
  const immersiveMode = useHudStore((s) => s.immersiveMode);
  const setImmersiveMode = useHudStore((s) => s.setImmersiveMode);
  const commandPaletteOpen = useHudStore((s) => s.commandPaletteOpen);
  const savedScrollYRef = useRef<number>(0);

  const restoreScroll = useCallback(() => {
    if (typeof window === "undefined") return;
    const targetY = savedScrollYRef.current;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: "auto" });
    });
  }, []);

  const enterImmersive = useCallback(async () => {
    if (typeof window !== "undefined") {
      savedScrollYRef.current = window.scrollY;
    }
    setImmersiveMode(true);
    if (typeof document !== "undefined" && !document.fullscreenElement) {
      const req = document.documentElement?.requestFullscreen;
      if (typeof req === "function") {
        try {
          await req.call(document.documentElement);
        } catch {
          // Graceful CSS full-viewport fallback when Fullscreen API is denied or unsupported
        }
      }
    }
    await invokeTauriFullscreen(true);
  }, [setImmersiveMode]);

  const exitImmersive = useCallback(async () => {
    setImmersiveMode(false);
    if (typeof document !== "undefined" && document.fullscreenElement) {
      const exit = document.exitFullscreen;
      if (typeof exit === "function") {
        try {
          await exit.call(document);
        } catch {
          // Ignore exit errors
        }
      }
    }
    await invokeTauriFullscreen(false);
    restoreScroll();
  }, [restoreScroll, setImmersiveMode]);

  const toggleImmersive = useCallback(async () => {
    if (useHudStore.getState().immersiveMode) {
      await exitImmersive();
    } else {
      await enterImmersive();
    }
  }, [enterImmersive, exitImmersive]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && useHudStore.getState().immersiveMode) {
        // User exited browser fullscreen via OS/Esc — keep React state synchronized
        // Only auto-exit if this document had previously entered native fullscreen
        if (nativeFullscreenActiveRef.current) {
          nativeFullscreenActiveRef.current = false;
          setImmersiveMode(false);
          restoreScroll();
        }
      } else if (document.fullscreenElement) {
        nativeFullscreenActiveRef.current = true;
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [restoreScroll, setImmersiveMode]);

  const nativeFullscreenActiveRef = useRef(false);

  useEffect(() => {
    if (!immersiveMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !commandPaletteOpen) {
        // Don't hijack Escape while typing inside an active modal dialog
        const activeModal = document.querySelector('[role="dialog"]');
        if (activeModal) return;
        e.preventDefault();
        void exitImmersive();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commandPaletteOpen, exitImmersive, immersiveMode]);

  return {
    immersiveMode,
    enterImmersive,
    exitImmersive,
    toggleImmersive,
  };
}
