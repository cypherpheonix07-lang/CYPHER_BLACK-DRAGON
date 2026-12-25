import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, Terminal } from "lucide-react";
import { AetherScene } from "../../three/core/AetherScene";
import type { WsConnectionStatus } from "../../services/realtime/connectionManager";

export interface WelcomeReadiness {
  backendConnected: boolean;
  voiceAvailable: boolean;
  gatewayAvailable: boolean;
  wsStatus: WsConnectionStatus;
}

interface WelcomeSequenceProps {
  onComplete: () => void;
  readiness: WelcomeReadiness;
  reducedMotion?: boolean;
  performanceMode?: boolean;
  operatorCallsign?: string;
}

const DECODE_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-#";

function useDecodedText(
  target: string,
  active: boolean,
  speedMs = 26,
  reduced = false,
): string {
  const [displayed, setDisplayed] = useState(reduced ? target : "");

  useEffect(() => {
    if (!active || reduced) {
      return;
    }

    let frame = 0;
    const totalFrames = target.length + 10;
    const id = window.setInterval(() => {
      frame += 1;
      const revealed = Math.max(0, frame - 4);
      let out = "";
      for (let i = 0; i < target.length; i++) {
        const ch = target[i];
        if (ch === " " || ch === "." || ch === "," || ch === "—") {
          out += ch;
        } else if (i < revealed) {
          out += ch;
        } else {
          out += DECODE_GLYPHS[(i * 7 + frame * 3) % DECODE_GLYPHS.length];
        }
      }
      setDisplayed(out);
      if (frame >= totalFrames) {
        setDisplayed(target);
        window.clearInterval(id);
      }
    }, speedMs);

    return () => window.clearInterval(id);
  }, [target, active, speedMs, reduced]);

  if (!active) return "";
  return reduced ? target : displayed;
}

export function WelcomeSequence({
  onComplete,
  readiness,
  reducedMotion = false,
  performanceMode = false,
  operatorCallsign,
}: WelcomeSequenceProps) {
  const prefersReduced =
    reducedMotion ||
    (typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches));

  const [stage, setStage] = useState(prefersReduced ? 4 : 0);
  const [bootPhase, setBootPhase] = useState(prefersReduced ? 1 : 0.08);
  const [pulseKey, setPulseKey] = useState(0);
  const [exiting, setExiting] = useState(false);

  const onCompleteRef = useRef(onComplete);
  const bootTimersRef = useRef<number[]>([]);
  const exitTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const exitingRef = useRef(false);
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const clearAllTimers = () => {
    bootTimersRef.current.forEach((id) => window.clearTimeout(id));
    bootTimersRef.current = [];
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  };

  const completeOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    clearAllTimers();
    onCompleteRef.current();
  };

  const finish = () => {
    if (exitingRef.current || completedRef.current) return;
    exitingRef.current = true;
    bootTimersRef.current.forEach((id) => window.clearTimeout(id));
    bootTimersRef.current = [];
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      completeOnce();
    }, prefersReduced ? 80 : 520);
  };

  useEffect(() => {
    finishRef.current = finish;
  });

  useEffect(() => {
    completedRef.current = false;
    exitingRef.current = false;

    if (prefersReduced) {
      bootTimersRef.current = [window.setTimeout(completeOnce, 1100)];
      return clearAllTimers;
    }

    bootTimersRef.current = [
      window.setTimeout(() => {
        setStage(1);
        setBootPhase(0.42);
      }, 650),
      window.setTimeout(() => {
        setStage(2);
        setBootPhase(0.78);
        setPulseKey((k) => k + 1);
      }, 1650),
      window.setTimeout(() => {
        setStage(3);
        setBootPhase(1);
        setPulseKey((k) => k + 1);
      }, 2850),
      window.setTimeout(() => {
        setStage(4);
      }, 3850),
      window.setTimeout(() => {
        exitingRef.current = true;
        setExiting(true);
      }, 5300),
      window.setTimeout(completeOnce, 5850),
    ];

    return clearAllTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefersReduced]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        finishRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const headline = operatorCallsign
    ? `WELCOME HOME, ${operatorCallsign.toUpperCase()}.`
    : "WELCOME HOME, COMMANDER.";

  const initText = useDecodedText(
    "AETHER INITIALISING",
    stage >= 0,
    22,
    prefersReduced,
  );
  const welcomeText = useDecodedText(headline, stage >= 2, 24, prefersReduced);
  const onlineText = useDecodedText(
    "AETHER IS ONLINE.",
    stage >= 3,
    24,
    prefersReduced,
  );

  const statusLines = useMemo(
    () => [
      {
        label: "COGNITIVE ENGINE INITIALISED",
        ok: true,
        state: "READY",
      },
      {
        label: readiness.backendConnected
          ? "LOCAL ENVIRONMENT CONNECTED"
          : "LOCAL ENVIRONMENT STANDALONE",
        ok: readiness.backendConnected,
        state: readiness.backendConnected ? "ONLINE" : "LOCAL",
      },
      {
        label: readiness.voiceAvailable
          ? "VOICE INTERFACE READY"
          : "VOICE INTERFACE STANDBY",
        ok: readiness.voiceAvailable,
        state: readiness.voiceAvailable ? "READY" : "CHECK MIC",
      },
      {
        label: readiness.gatewayAvailable
          ? "MODEL GATEWAY AVAILABLE"
          : "MODEL GATEWAY DISCONNECTED",
        ok: readiness.gatewayAvailable,
        state: readiness.gatewayAvailable ? "LINKED" : "OFFLINE",
      },
    ],
    [readiness],
  );

  return (
    <AnimatePresence>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="AETHER Welcome Initialisation Sequence"
        initial={{ opacity: 0 }}
        animate={{ opacity: exiting ? 0 : 1 }}
        transition={{
          duration: prefersReduced ? 0.1 : 0.45,
          ease: [0.22, 1, 0.36, 1],
        }}
        className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden"
        style={{ backgroundColor: "var(--os-bg-canvas)", color: "var(--os-text-primary)" }}
      >
        {/* Subtle grid emerging from darkness */}
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: stage >= 1 ? 1 : 0.25 }}
          transition={{ duration: 1.2 }}
          className="aether-os-grid-bg pointer-events-none fixed inset-0"
        />

        {/* Restrained sweeping scanline */}
        {!prefersReduced && (
          <div
            aria-hidden="true"
            className="aether-scan-sweep pointer-events-none fixed inset-x-0 top-0 h-[1px]"
            style={{
              background:
                "linear-gradient(90deg, transparent 5%, rgb(var(--os-accent-rgb) / 0.45) 50%, transparent 95%)",
            }}
          />
        )}

        {/* Precision corner reticles */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-4">
          <span className="absolute top-0 left-0 h-5 w-5 border-t border-l" style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.6)" }} />
          <span className="absolute top-0 right-0 h-5 w-5 border-t border-r" style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.6)" }} />
          <span className="absolute bottom-0 left-0 h-5 w-5 border-b border-l" style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.6)" }} />
          <span className="absolute right-0 bottom-0 h-5 w-5 border-r border-b" style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.6)" }} />
        </div>

        {/* Top technical strip */}
        <header className="relative z-10 flex items-center justify-between px-6 pt-6 sm:px-10">
          <div className="aether-mono flex items-center gap-3 text-[10px] tracking-[0.22em]" style={{ color: "var(--os-text-secondary)" }}>
            <Terminal className="h-3.5 w-3.5" style={{ color: "rgb(var(--os-accent-rgb))" }} />
            <span>AETHER // COGNITIVE OS</span>
            <span className="hidden sm:inline" style={{ color: "var(--os-text-muted)" }}>
              BOOT SEQUENCE 01
            </span>
          </div>

          <button
            type="button"
            onClick={finish}
            className="aether-mono aether-os-focus inline-flex items-center gap-1.5 border px-3 py-1.5 text-[10px] tracking-[0.16em] transition hover:opacity-100"
            style={{
              borderColor: "rgb(var(--os-accent-rgb) / 0.35)",
              backgroundColor: "color-mix(in srgb, var(--os-bg-surface) 80%, transparent)",
              color: "var(--os-text-primary)",
            }}
          >
            <span>SKIP INTRO</span>
            <ChevronRight className="h-3 w-3" />
          </button>
        </header>

        {/* Central 3D core assembly & welcome typography */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6">
          <div className="relative h-[300px] w-full max-w-[460px] sm:h-[360px] sm:max-w-[540px]">
            <AetherScene
              coreState={stage >= 3 ? "IDLE" : "INITIALISING"}
              bootPhase={bootPhase}
              pulseKey={pulseKey}
              reducedMotion={prefersReduced}
              performanceMode={performanceMode}
              interactive={false}
              className="h-full w-full"
            />
          </div>

          <div className="mt-2 flex min-h-[168px] w-full max-w-2xl flex-col items-center text-center">
            <div className="aether-mono text-[10px] tracking-[0.34em]" style={{ color: "rgb(var(--os-accent-rgb) / 0.9)" }}>
              {initText || "AETHER INITIALISING"}
            </div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: stage >= 2 ? 1 : 0, y: stage >= 2 ? 0 : 10 }}
              transition={{ duration: 0.45 }}
              className="aether-display mt-3 text-2xl font-semibold tracking-[0.12em] sm:text-4xl"
              style={{ color: "var(--os-text-primary)" }}
            >
              {welcomeText || headline}
            </motion.h1>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: stage >= 3 ? 1 : 0 }}
              transition={{ duration: 0.35 }}
              className="aether-mono mt-3.5 text-xs font-medium tracking-[0.32em] sm:text-sm"
              style={{ color: "rgb(var(--os-accent-rgb))" }}
            >
              {onlineText || "AETHER IS ONLINE."}
            </motion.div>

            {/* Live system readiness lines */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: stage >= 3 ? 1 : 0, y: stage >= 3 ? 0 : 8 }}
              transition={{ duration: 0.4 }}
              className="mt-6 grid w-full max-w-xl grid-cols-1 gap-x-8 gap-y-2 border-t pt-4 sm:grid-cols-2"
              style={{ borderColor: "rgb(var(--os-border-rgb) / 0.24)" }}
            >
              {statusLines.map((line) => (
                <div
                  key={line.label}
                  className="aether-mono flex items-center justify-between gap-3 text-[10px] tracking-[0.1em]"
                >
                  <span className="truncate" style={{ color: "var(--os-text-secondary)" }}>{line.label}</span>
                  <span
                    className="shrink-0 font-medium"
                    style={{ color: line.ok ? "rgb(var(--os-ok-rgb))" : "rgb(var(--os-warn-rgb))" }}
                  >
                    {line.state}
                  </span>
                </div>
              ))}
            </motion.div>
          </div>
        </div>

        {/* Bottom progress instrumentation */}
        <footer className="relative z-10 flex flex-col gap-2 px-6 pb-6 sm:px-10">
          <div className="h-[2px] w-full overflow-hidden" style={{ backgroundColor: "var(--os-bg-elevated)" }}>
            <motion.div
              initial={{ width: "8%" }}
              animate={{ width: `${Math.round(bootPhase * 100)}%` }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              className="h-full"
              style={{
                backgroundColor: "rgb(var(--os-accent-rgb))",
                boxShadow: "0 0 12px rgb(var(--os-accent-rgb) / 0.5)",
              }}
            />
          </div>
          <div className="aether-mono flex items-center justify-between text-[9px] tracking-[0.18em]" style={{ color: "var(--os-text-muted)" }}>
            <span>PRESS ENTER OR ESC TO ENTER COMMAND CENTRE</span>
            <span>
              {Math.round(bootPhase * 100)}% //{" "}
              {readiness.wsStatus.toUpperCase()}
            </span>
          </div>
        </footer>
      </motion.div>
    </AnimatePresence>
  );
}
