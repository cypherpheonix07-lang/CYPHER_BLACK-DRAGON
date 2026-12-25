import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  AudioLines,
  Mic,
  MicOff,
  Paperclip,
  Send,
  Square,
  X,
} from "lucide-react";
import type { AetherCoreState } from "../../three/core/coreStates";

export interface VoiceCommandBarProps {
  coreState: AetherCoreState;
  isProcessing: boolean;
  isAuthenticated: boolean;
  voiceAvailable: boolean;
  voiceModeActive: boolean;
  lastError: string | null;
  executionMode?: "LOCAL" | "CLOUD";
  elevenLabsConfigured?: boolean;
  boundTargetId?: string | null;
  gestureStatusText?: string;
  interruptSeq?: number;
  muteToggleSeq?: number;
  onSpeechStart?: (timestampMs: number) => void;
  onSendCommand: (text: string, attachmentName?: string, speechStartMs?: number) => Promise<void>;
  onStopGeneration: () => void;
  onVoiceModeChange: (mode: "idle" | "listening" | "processing" | "speaking") => void;
  onAudioLevelChange: (level: number) => void;
  onOpenVoiceWorkspace: () => void;
  onRequestAuth?: () => void;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { resultIndex?: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function VoiceCommandBar({
  coreState,
  isProcessing,
  isAuthenticated,
  voiceAvailable,
  voiceModeActive,
  lastError,
  executionMode = "LOCAL",
  elevenLabsConfigured = false,
  boundTargetId = null,
  gestureStatusText,
  interruptSeq = 0,
  muteToggleSeq = 0,
  onSpeechStart,
  onSendCommand,
  onStopGeneration,
  onVoiceModeChange,
  onAudioLevelChange,
  onOpenVoiceWorkspace,
  onRequestAuth,
}: VoiceCommandBarProps) {
  const [input, setInput] = useState("");
  const [attachment, setAttachment] = useState<string | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [conversationMode, setConversationMode] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const mountedRef = useRef<boolean>(true);
  const captureSeqRef = useRef<number>(0);
  const speechStartMsRef = useRef<number | null>(null);
  const lastInterruptSeqRef = useRef<number>(interruptSeq);
  const lastMuteSeqRef = useRef<number>(muteToggleSeq);
  const conversationModeRef = useRef<boolean>(false);
  const isProcessingRef = useRef<boolean>(isProcessing);
  const toggleMicRef = useRef<(overrideContinuous?: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    conversationModeRef.current = conversationMode;
  }, [conversationMode]);

  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);

  const stopMicCapture = () => {
    captureSeqRef.current += 1;
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    try {
      recRef.current?.stop();
    } catch {
      // already stopped
    }
    recRef.current = null;
    if (mountedRef.current) {
      setMicActive(false);
    }
    onAudioLevelChange(0);
    if (!isProcessingRef.current) onVoiceModeChange("idle");
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      captureSeqRef.current += 1;
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      recRef.current = null;
    };
  }, []);

  const toggleMic = async (overrideContinuous?: boolean) => {
    setMicError(null);
    if (micActive) {
      stopMicCapture();
      setConversationMode(false);
      conversationModeRef.current = false;
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicError("Microphone API unavailable in this browser context.");
      return;
    }

    const useContinuous = overrideContinuous ?? conversationModeRef.current;
    const seq = ++captureSeqRef.current;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      speechStartMsRef.current = performance.now();
      onSpeechStart?.(speechStartMsRef.current);
      if (!mountedRef.current || captureSeqRef.current !== seq) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!mountedRef.current || captureSeqRef.current !== seq) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / (data.length * 255);
          onAudioLevelChange(Math.min(1, avg * 2.4));
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }

      // webkitSpeechRecognition sends audio to browser cloud STT; NEVER use it in LOCAL mode (§3 #13, §7)
      const Ctor = executionMode === "CLOUD" ? getSpeechRecognitionCtor() : null;
      if (executionMode === "LOCAL" && getSpeechRecognitionCtor()) {
        setMicError("LOCAL mode: browser cloud STT disabled. Type command or switch to CLOUD mode.");
      }
      if (Ctor) {
        const rec = new Ctor();
        rec.continuous = useContinuous;
        rec.interimResults = true;
        rec.lang = "en-US";
        rec.onresult = (ev) => {
          const startIdx = typeof ev.resultIndex === "number" ? ev.resultIndex : 0;
          let finalText = "";
          let interim = "";
          for (let i = startIdx; i < ev.results.length; i++) {
            const res = ev.results[i];
            if (res.isFinal) finalText += res[0].transcript;
            else interim += res[0].transcript;
          }
          const combined = (finalText + interim).trim();
          if (combined) setInput(combined);
          if (finalText.trim()) {
            void onSendCommand(finalText.trim(), undefined, speechStartMsRef.current ?? undefined);
            setInput("");
            if (!conversationModeRef.current) {
              stopMicCapture();
            }
          }
        };
        rec.onerror = (ev) => {
          if (mountedRef.current) {
            setMicError(`Speech recognition error: ${ev.error}`);
          }
        };
        rec.onend = () => {
          if (!conversationModeRef.current && captureSeqRef.current === seq) {
            stopMicCapture();
          }
        };
        rec.start();
        recRef.current = rec;
      }

      setMicActive(true);
      onVoiceModeChange("listening");
    } catch {
      if (mountedRef.current) {
        setMicError("Microphone permission denied or no input device available.");
      }
      onVoiceModeChange("idle");
    }
  };

  useEffect(() => {
    toggleMicRef.current = toggleMic;
  });

  // External barge-in (Open Palm) stops mic capture cleanly
  useEffect(() => {
    if (interruptSeq !== lastInterruptSeqRef.current) {
      lastInterruptSeqRef.current = interruptSeq;
      if (micActive) stopMicCapture();
    }
  });

  // External mute toggle (Fist hold) toggles mic capture
  useEffect(() => {
    if (muteToggleSeq !== lastMuteSeqRef.current) {
      lastMuteSeqRef.current = muteToggleSeq;
      void toggleMicRef.current();
    }
  }, [muteToggleSeq]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        void toggleMicRef.current();
      }
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        textInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isProcessing) return;
    if (micActive) stopMicCapture();
    const fileLabel = attachment ?? undefined;
    setInput("");
    setAttachment(null);
    await onSendCommand(trimmed, fileLabel);
  };

  const stateHint = micActive
    ? "LISTENING — SPEAK COMMAND"
    : isProcessing
      ? "PROCESSING DIRECTIVE..."
      : !isAuthenticated
        ? "LOCAL MODE — CONNECT SESSION FOR BACKEND DISPATCH"
        : `${coreState} · READY`;

  return (
    <div className="aether-voice-bar-wrap">
      {(micError || lastError) && (
        <div
          role="alert"
          className="aether-mono mb-2 flex items-center justify-between gap-2 border px-3 py-1.5 text-[10px]"
          style={{
            borderColor: "rgb(var(--os-crit-rgb) / 0.45)",
            backgroundColor: "rgb(var(--os-crit-rgb) / 0.08)",
            color: "rgb(var(--os-crit-rgb))",
          }}
        >
          <span>{micError || lastError}</span>
          {micError && (
            <button type="button" onClick={() => setMicError(null)} aria-label="Dismiss microphone error">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {attachment && (
        <div className="aether-mono mb-1.5 inline-flex items-center gap-2 border px-2 py-0.5 text-[10px]" style={{ borderColor: "rgb(var(--os-accent-rgb) / 0.35)", color: "rgb(var(--os-accent-rgb))" }}>
          <Paperclip className="h-3 w-3" />
          <span>{attachment}</span>
          <button type="button" onClick={() => setAttachment(null)} aria-label="Remove attachment">
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      <form className="aether-voice-bar" onSubmit={(e) => void handleSubmit(e)}>
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setAttachment(f.name);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Attach file reference"
          aria-label="Attach file"
          className="aether-vb-icon-btn aether-os-focus"
        >
          <Paperclip className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => void toggleMic()}
          title={micActive ? "Stop microphone (Ctrl+Shift+V)" : "Activate microphone (Ctrl+Shift+V)"}
          aria-label={micActive ? "Stop microphone" : "Activate microphone"}
          aria-pressed={micActive}
          className={`aether-vb-icon-btn aether-os-focus ${micActive ? "is-listening" : ""}`}
        >
          {micActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !conversationMode;
            setConversationMode(next);
            conversationModeRef.current = next;
            if (next && !micActive) void toggleMic(true);
            else if (!next && micActive) stopMicCapture();
          }}
          title="Toggle voice conversation mode"
          aria-label="Toggle voice conversation mode"
          aria-pressed={conversationMode || voiceModeActive}
          className={`aether-vb-icon-btn aether-os-focus ${conversationMode ? "is-active" : ""}`}
        >
          <AudioLines className="h-4 w-4" />
        </button>

        <div className="min-w-0 flex-1">
          <label htmlFor="aether-directive-input" className="sr-only">
            Command AETHER
          </label>
          <input
            ref={textInputRef}
            id="aether-directive-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              micActive
                ? "Listening for voice directive..."
                : "Issue a directive, ask a question, or press Ctrl+Shift+V for voice..."
            }
            className="aether-vb-input"
          />
        </div>

        {isProcessing ? (
          <button
            type="button"
            onClick={onStopGeneration}
            aria-label="Stop generation"
            className="aether-vb-stop aether-os-focus"
          >
            <Square className="h-3.5 w-3.5" />
            <span>STOP</span>
          </button>
        ) : !isAuthenticated && onRequestAuth ? (
          <button
            type="button"
            onClick={onRequestAuth}
            className="aether-vb-connect aether-os-focus"
          >
            CONNECT
          </button>
        ) : null}

        <button
          type="submit"
          disabled={isProcessing || !input.trim()}
          aria-label="Execute command"
          className="aether-vb-send aether-os-focus"
        >
          <Send className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">EXECUTE</span>
        </button>
      </form>

      <div className="aether-mono mt-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[9px] tracking-[0.12em]" style={{ color: "var(--os-text-muted)" }}>
        <span className="flex items-center gap-2">
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: micActive
                ? "rgb(var(--os-ok-rgb))"
                : isProcessing
                  ? "rgb(var(--os-accent-rgb))"
                  : isAuthenticated
                    ? "rgb(var(--os-accent-rgb) / 0.65)"
                    : "rgb(var(--os-warn-rgb))",
            }}
          />
          <span>{stateHint}</span>
        </span>
        <div className="hidden items-center gap-3 md:flex">
          {boundTargetId && (
            <span
              className="border px-1.5 py-0.5 text-[8px]"
              style={{
                borderColor: "rgb(var(--os-accent-rgb) / 0.55)",
                color: "rgb(var(--os-accent-rgb))",
              }}
            >
              TARGET: {boundTargetId}
            </span>
          )}
          {gestureStatusText && <span>GESTURE: {gestureStatusText}</span>}
          {(elevenLabsConfigured || executionMode === "CLOUD") && (
            <span
              className="border px-1.5 py-0.5 text-[8px]"
              style={{
                borderColor: "rgb(var(--os-warn-rgb) / 0.55)",
                color: "rgb(var(--os-warn-rgb))",
              }}
            >
              CLOUD
            </span>
          )}
          <button
            type="button"
            onClick={onOpenVoiceWorkspace}
            className="transition hover:opacity-100"
            style={{ color: "rgb(var(--os-accent-rgb))" }}
          >
            VOICE: {voiceAvailable ? (executionMode === "CLOUD" ? "CLOUD STT" : "LOCAL READY") : "UNAVAILABLE"}
          </button>
          <span>/ FOCUS</span>
          <span>CTRL+SHIFT+V VOICE</span>
          <span>CTRL+SHIFT+G CAM OFF</span>
        </div>
      </div>
    </div>
  );
}
