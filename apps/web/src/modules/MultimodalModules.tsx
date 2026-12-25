import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Download,
  Hand,
  Mic,
  MicOff,
  Play,
  Plus,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from "lucide-react";
import { HUDFrame as HudFrame } from "../components/hud/HUDFrame";
import { ElevenLabsVoicePanel } from "../components/voice/ElevenLabsVoicePanel";
import { apiRequest } from "../services/api";
import { LazyAudioWaveform3D, LazyGestureLandmarkScene } from "../three";
import type { CoreVisualState, ModuleId } from "../types/aether";

interface VoiceProps {
  onLockedError: (reason: string) => void;
  setCoreState: (s: CoreVisualState) => void;
  onNavigate: (m: ModuleId) => void;
  onLockTriggered: (r: string) => void;
}

export function VoiceIntelligenceView({
  onLockedError,
  setCoreState,
  onNavigate,
  onLockTriggered,
}: VoiceProps) {
  const [mode, setMode] = useState("push_to_talk");
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [speechRate, setSpeechRate] = useState(1.05);
  const [wakeWord, setWakeWord] = useState("hey aether");
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [bars, setBars] = useState<number[]>(() => Array(32).fill(8));
  const [history, setHistory] = useState<
    Array<{
      transcript: string;
      intent: string;
      confidence: number;
      response: string;
    }>
  >([]);
  const [caps, setCaps] = useState<{
    python_mic_available: boolean;
    local_tts_available: boolean;
    offline_stt_note: string;
  } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    transcript: string;
    explanation: string;
  } | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const recRef = useRef<unknown>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    apiRequest<{
      mode: string;
      tts_enabled: boolean;
      speech_rate: number;
      wake_word: string;
    }>("/api/v1/voice/preferences", {}, onLockedError)
      .then((p) => {
        setMode(p.mode);
        setTtsEnabled(p.tts_enabled);
        setSpeechRate(p.speech_rate);
        setWakeWord(p.wake_word);
      })
      .catch(() => {});
    apiRequest<typeof caps>("/api/v1/voice/capabilities")
      .then(setCaps)
      .catch(() => {});
    return () => {
      cancelAnimationFrame(rafRef.current);
      audioCtxRef.current?.close().catch(() => {});
    };
  }, [onLockedError]);

  const stopAudio = () => {
    setListening(false);
    setCoreState("IDLE");
    cancelAnimationFrame(rafRef.current);
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    try {
      (recRef.current as { stop?: () => void } | null)?.stop?.();
    } catch {
      // ignore
    }
    setBars(Array(32).fill(8));
  };

  const speakResponse = async (text: string) => {
    if (!ttsEnabled || mode === "private") return;
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.slice(0, 400));
      u.rate = speechRate;
      window.speechSynthesis.speak(u);
    } else {
      await apiRequest(
        "/api/v1/voice/speak",
        { method: "POST", body: JSON.stringify({ text: text.slice(0, 400) }) },
        onLockedError,
      ).catch(() => {});
    }
  };

  const executeTranscript = async (text: string, confirmed = false) => {
    if (!text.trim()) return;
    setCoreState("PROCESSING");
    try {
      const res = await apiRequest<{
        intent: string;
        confidence: number;
        response_text: string;
        route_module?: ModuleId | null;
        awaiting_confirmation?: boolean;
        explanation: string;
        executed: boolean;
      }>(
        "/api/v1/voice/interpret",
        {
          method: "POST",
          body: JSON.stringify({ transcript: text, execute: true, confirmed }),
        },
        onLockedError,
      );
      if (res.awaiting_confirmation) {
        setPendingConfirm({ transcript: text, explanation: res.explanation });
        setCoreState("WARNING");
        return;
      }
      setPendingConfirm(null);
      setHistory((prev) => [
        {
          transcript: text,
          intent: res.intent,
          confidence: res.confidence,
          response: res.response_text,
        },
        ...prev,
      ]);
      setCoreState("RESPONDING");
      await speakResponse(res.response_text);
      if (res.intent === "sentinel_lock" && res.executed) {
        onLockTriggered("Locked by voice command");
        return;
      }
      if (res.route_module && res.route_module !== "voice") {
        setTimeout(() => onNavigate(res.route_module as ModuleId), 700);
      }
      setTimeout(() => setCoreState("IDLE"), 1200);
    } catch (err) {
      setStatusNote(
        err instanceof Error ? err.message : "Voice command failed",
      );
      setCoreState("IDLE");
    }
  };

  const toggleListening = async () => {
    if (listening) {
      stopAudio();
      return;
    }
    setStatusNote(null);
    setListening(true);
    setCoreState("LISTENING");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(buf);
        setBars(
          Array.from(buf.slice(0, 32)).map((v) =>
            Math.max(6, Math.round((v / 255) * 64)),
          ),
        );
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setStatusNote(
        "Microphone unavailable or permission denied — you can still enter voice commands manually below.",
      );
    }

    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => unknown;
          webkitSpeechRecognition?: new () => unknown;
        }
      ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition;

    if (SpeechRec) {
      const rec = new SpeechRec() as {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: (ev: {
          results: ArrayLike<ArrayLike<{ transcript: string }>>;
        }) => void;
        onerror: () => void;
        start: () => void;
      };
      rec.continuous = mode === "continuous" || mode === "hands_free";
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.onresult = (ev) => {
        const last = ev.results[ev.results.length - 1];
        const text = last?.[0]?.transcript || "";
        setTranscript(text);
        if ((last as unknown as { isFinal?: boolean }).isFinal) {
          if (
            mode !== "wake_word" ||
            text.toLowerCase().includes(wakeWord.toLowerCase())
          ) {
            executeTranscript(text);
          }
        }
      };
      rec.onerror = () =>
        setStatusNote(
          "Browser Web Speech engine unavailable offline; manual transcript console active.",
        );
      rec.start();
      recRef.current = rec;
    } else {
      setStatusNote(
        "Browser SpeechRecognition API not exposed in this browser; waveform + manual NLU active.",
      );
    }
  };

  const savePrefs = async (
    nextMode: string,
    nextTts: boolean,
    nextRate: number,
  ) => {
    setMode(nextMode);
    setTtsEnabled(nextTts);
    setSpeechRate(nextRate);
    await apiRequest(
      "/api/v1/voice/preferences",
      {
        method: "PUT",
        body: JSON.stringify({
          mode: nextMode,
          tts_enabled: nextTts,
          speech_rate: nextRate,
          wake_word: wakeWord,
        }),
      },
      onLockedError,
    );
  };

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-5">
        <HudFrame
          title="AETHER VOICE ENGINE"
          subtitle="Web Audio waveform · 3D spectrum · NLU router"
          badge={listening ? "LISTENING" : mode.toUpperCase()}
        >
          <div className="mb-3">
            <Suspense fallback={<div className="h-[150px]" />}>
              <LazyAudioWaveform3D bars={bars} isActive={listening} />
            </Suspense>
          </div>
          <div className="aether-os-inset flex h-20 items-end justify-center gap-1 p-3">
            {bars.map((h, i) => (
              <span
                key={i}
                style={{
                  height: `${listening ? h : 4}px`,
                  backgroundColor: listening
                    ? "rgb(var(--os-ok-rgb))"
                    : "rgb(var(--os-border-rgb) / 0.25)",
                }}
                className="w-1.5 rounded-t transition-all duration-75"
              />
            ))}
          </div>

          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={toggleListening}
              className={`aether-mono flex flex-1 items-center justify-center gap-2 py-2.5 text-xs font-semibold ${
                listening ? "aether-os-btn-crit" : "aether-os-btn-primary"
              }`}
            >
              {listening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
              {listening ? "STOP LISTENING" : "ACTIVATE MICROPHONE"}
            </button>
            <button
              type="button"
              onClick={() => window.speechSynthesis?.cancel()}
              className="aether-mono aether-os-btn-warn flex items-center gap-1 px-3 text-xs"
            >
              <Square className="h-3.5 w-3.5" /> INTERRUPT TTS
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div>
              <label
                className="aether-mono mb-1 block text-[10px]"
                style={{ color: "var(--os-text-secondary)" }}
              >
                VOICE MODE
              </label>
              <select
                value={mode}
                onChange={(e) =>
                  savePrefs(e.target.value, ttsEnabled, speechRate)
                }
                className="aether-mono aether-os-input w-full px-2 py-1.5 text-xs"
              >
                <option value="push_to_talk">Push-to-Talk</option>
                <option value="continuous">Explicit Continuous</option>
                <option value="wake_word">Wake-Word (Tab Active)</option>
                <option value="hands_free">Hands-Free Conversational</option>
                <option value="private">Private (No TTS Output)</option>
              </select>
            </div>
            <div>
              <label
                className="aether-mono mb-1 block text-[10px]"
                style={{ color: "var(--os-text-secondary)" }}
              >
                SPEECH RATE ({speechRate}x)
              </label>
              <input
                type="range"
                min={0.7}
                max={1.5}
                step={0.05}
                value={speechRate}
                onChange={(e) =>
                  savePrefs(mode, ttsEnabled, Number(e.target.value))
                }
                className="mt-2 w-full"
                style={{ accentColor: "rgb(var(--os-accent-rgb))" }}
              />
            </div>
          </div>

          <label
            className="aether-mono mt-2 flex items-center gap-2 text-xs"
            style={{ color: "var(--os-text-secondary)" }}
          >
            <input
              type="checkbox"
              checked={ttsEnabled}
              onChange={(e) => savePrefs(mode, e.target.checked, speechRate)}
            />
            <Volume2
              className="h-3.5 w-3.5"
              style={{ color: "rgb(var(--os-accent-rgb))" }}
            />{" "}
            Enable Voice Synthesis Responses
          </label>

          {caps && (
            <p
              className="aether-mono mt-2 text-[10px]"
              style={{ color: "var(--os-text-muted)" }}
            >
              Host Mic: {caps.python_mic_available ? "Detected" : "Unavailable"}{" "}
              · Host SAPI5 TTS:{" "}
              {caps.local_tts_available ? "Ready" : "Unavailable"}
            </p>
          )}
          {statusNote && (
            <p
              className="mt-2 text-xs"
              style={{ color: "rgb(var(--os-warn-rgb))" }}
            >
              {statusNote}
            </p>
          )}
        </HudFrame>

        <HudFrame title="COMMAND & TRANSCRIPT CONSOLE">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeTranscript(transcript);
            }}
            className="space-y-2"
          >
            <textarea
              rows={2}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder='Speak or type: "Turn off the living room lights", "Show me all unread emails", "Lock the system immediately"'
              className="aether-mono aether-os-input w-full p-2.5 text-xs"
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                "Open my calendar",
                "Show me all unread emails",
                "Turn off the living room lights",
                "Set room temperature to 23 degrees",
                "Enable gesture control",
                "Summarize today's activities",
              ].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setTranscript(ex);
                    executeTranscript(ex);
                  }}
                  className="aether-mono aether-os-btn-ghost px-2 py-1 text-[10px]"
                >
                  {ex}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="aether-mono aether-os-btn-solid flex w-full items-center justify-center gap-1.5 py-2 text-xs font-bold"
            >
              <Play className="h-3.5 w-3.5" /> INTERPRET & EXECUTE COMMAND
            </button>
          </form>

          {pendingConfirm && (
            <div className="aether-os-alert-warn mt-3 p-3 text-xs">
              <p className="font-semibold">Confirmation Required</p>
              <p className="mt-1" style={{ color: "var(--os-text-primary)" }}>
                {pendingConfirm.explanation}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    executeTranscript(pendingConfirm.transcript, true)
                  }
                  className="aether-mono aether-os-btn-ok px-3 py-1 text-[11px]"
                >
                  CONFIRM EXECUTION
                </button>
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="aether-mono aether-os-btn-crit px-3 py-1 text-[11px]"
                >
                  CANCEL
                </button>
              </div>
            </div>
          )}
        </HudFrame>
      </div>

      <div className="space-y-4 lg:col-span-7">
        <ElevenLabsVoicePanel onLockedError={onLockedError} />
        <HudFrame title="VOICE EXECUTION HISTORY" badge={`${history.length}`}>
          <div className="space-y-2.5">
            {history.length === 0 ? (
              <p
                className="aether-mono text-xs"
                style={{ color: "var(--os-text-muted)" }}
              >
                No voice commands executed in this session yet.
              </p>
            ) : (
              history.map((h, i) => (
                <div key={i} className="aether-os-inset p-3 text-xs">
                  <div
                    className="aether-mono flex justify-between text-[10px]"
                    style={{ color: "rgb(var(--os-accent-rgb))" }}
                  >
                    <span>INTENT: {h.intent}</span>
                    <span>CONFIDENCE: {Math.round(h.confidence * 100)}%</span>
                  </div>
                  <div
                    className="mt-1 font-medium"
                    style={{ color: "var(--os-text-primary)" }}
                  >
                    “{h.transcript}”
                  </div>
                  <p
                    className="mt-1"
                    style={{ color: "var(--os-text-secondary)" }}
                  >
                    {h.response}
                  </p>
                </div>
              ))
            )}
          </div>
        </HudFrame>
      </div>
    </div>
  );
}

// Synthetic 21-point hand posture templates for hardware-free calibration & verification
function syntheticLandmarks(
  preset:
    | "open_palm"
    | "closed_fist"
    | "pinch"
    | "two_finger_point"
    | "thumbs_up",
): number[][] {
  const pts: number[][] = Array.from({ length: 21 }, () => [0.5, 0.72, 0]);
  const ext = {
    open_palm: [true, true, true, true, true],
    closed_fist: [false, false, false, false, false],
    pinch: [false, false, true, true, true],
    two_finger_point: [false, true, true, false, false],
    thumbs_up: [true, false, false, false, false],
  }[preset];

  pts[1] = [0.44, 0.66, 0];
  pts[2] = [0.39, 0.6, 0];
  pts[3] = [ext[0] ? 0.34 : 0.44, ext[0] ? 0.54 : 0.61, 0];
  pts[4] = [
    preset === "pinch" ? 0.44 : ext[0] ? 0.28 : 0.46,
    preset === "thumbs_up" ? 0.44 : 0.58,
    0,
  ];

  const cols: Array<[number, number]> = [
    [5, 0.44],
    [9, 0.5],
    [13, 0.56],
    [17, 0.62],
  ];
  cols.forEach(([mcp, x], i) => {
    const isExt = ext[i + 1];
    pts[mcp] = [x, 0.52, 0];
    if (isExt) {
      pts[mcp + 1] = [x, 0.41, 0];
      pts[mcp + 2] = [x, 0.31, 0];
      pts[mcp + 3] = [x, 0.22, 0];
    } else if (preset === "pinch" && mcp === 5) {
      pts[6] = [0.44, 0.48, 0];
      pts[7] = [0.44, 0.53, 0];
      pts[8] = [0.44, 0.57, 0];
    } else {
      pts[mcp + 1] = [x, 0.5, 0];
      pts[mcp + 2] = [x, 0.58, 0];
      pts[mcp + 3] = [x, 0.64, 0];
    }
  });
  // Small deterministic jitter for multi-sample recording variety
  return pts.map(([x, y, z]) => [
    Number((x + (Math.random() - 0.5) * 0.012).toFixed(4)),
    Number((y + (Math.random() - 0.5) * 0.012).toFixed(4)),
    z,
  ]);
}

export function GestureIntelligenceView({
  onLockedError,
  onNavigate: _onNavigate,
}: {
  onLockedError: (r: string) => void;
  onNavigate: (m: ModuleId) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [camActive, setCamActive] = useState(false);
  const [trackingNote, setTrackingNote] = useState(
    "Camera paused — start webcam or use 21-landmark posture test pad.",
  );
  const [profiles, setProfiles] = useState<
    Array<{
      id: string;
      name: string;
      label: string;
      action: string;
      sample_count: number;
      requires_confirmation: boolean;
      accuracy_score: number | null;
    }>
  >([]);
  const [newName, setNewName] = useState("");
  const [newAction, setNewAction] = useState("open_ai_assistant");
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [liveResult, setLiveResult] = useState<{
    gesture: string;
    confidence: number;
    source: string;
    mapped_action: string | null;
    cursor: number[];
  } | null>(null);
  const [trainReport, setTrainReport] = useState<{
    version: number;
    accuracy: number;
    sample_count: number;
    confusion_matrix?: { labels: string[]; matrix: number[][] };
  } | null>(null);
  const [lastLandmarks, setLastLandmarks] = useState<number[][] | null>(null);
  const activeProfileId = selectedProfileId || (profiles[0]?.id ?? "");

  const loadProfiles = useCallback(async () => {
    const res = await apiRequest<{
      profiles: typeof profiles;
      model_metrics: typeof trainReport;
    }>("/api/v1/gestures/profiles", {}, onLockedError);
    setProfiles(res.profiles);
    if (res.model_metrics && res.model_metrics.sample_count) {
      setTrainReport(res.model_metrics);
    }
  }, [onLockedError]);

  useEffect(() => {
    const videoEl = videoRef.current;
    queueMicrotask(() => {
      loadProfiles().catch(() => {});
    });
    return () => {
      const s = videoEl?.srcObject as MediaStream | null;
      s?.getTracks().forEach((t) => t.stop());
    };
  }, [loadProfiles]);

  const drawLandmarks = (landmarks: number[][]) => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    const links = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [0, 5],
      [5, 6],
      [6, 7],
      [7, 8],
      [0, 9],
      [9, 10],
      [10, 11],
      [11, 12],
      [0, 13],
      [13, 14],
      [14, 15],
      [15, 16],
      [0, 17],
      [17, 18],
      [18, 19],
      [19, 20],
    ];
    const computed = getComputedStyle(document.documentElement);
    const toCssRgb = (raw: string, fallback: string) => {
      const cleaned = raw.trim().replace(/\s+/g, ", ");
      return cleaned ? `rgb(${cleaned})` : fallback;
    };
    ctx.strokeStyle = toCssRgb(computed.getPropertyValue("--os-accent-rgb"), "rgb(0, 229, 255)");
    ctx.lineWidth = 2;
    for (const [a, b] of links) {
      ctx.beginPath();
      ctx.moveTo(landmarks[a][0] * c.width, landmarks[a][1] * c.height);
      ctx.lineTo(landmarks[b][0] * c.width, landmarks[b][1] * c.height);
      ctx.stroke();
    }
    ctx.fillStyle = toCssRgb(computed.getPropertyValue("--os-warn-rgb"), "rgb(255, 176, 32)");
    for (const [x, y] of landmarks) {
      ctx.beginPath();
      ctx.arc(x * c.width, y * c.height, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const toggleWebcam = async () => {
    if (camActive) {
      const s = videoRef.current?.srcObject as MediaStream | null;
      s?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
      setCamActive(false);
      setTrackingNote("Webcam stopped.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
      });
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCamActive(true);
      setTrackingNote(
        "Webcam live — attempting MediaPipe Hands landmark tracking...",
      );
      // Attempt dynamic MediaPipe HandLandmarker initialization if WASM CDN reachable
      try {
        const vision = await import("@mediapipe/tasks-vision");
        const fileset = await vision.FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm",
        );
        const landmarker = await vision.HandLandmarker.createFromOptions(
          fileset,
          {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            },
            runningMode: "VIDEO",
            numHands: 1,
          },
        );
        setTrackingNote("MediaPipe HandLandmarker LIVE");
        const loop = () => {
          if (!videoRef.current || !videoRef.current.srcObject) return;
          if (videoRef.current.readyState >= 2) {
            const res = landmarker.detectForVideo(
              videoRef.current,
              performance.now(),
            );
            if (res.landmarks && res.landmarks[0]) {
              const pts = res.landmarks[0].map((p) => [p.x, p.y, p.z]);
              setLastLandmarks(pts);
              drawLandmarks(pts);
              apiRequest<typeof liveResult>(
                "/api/v1/gestures/classify",
                {
                  method: "POST",
                  body: JSON.stringify({ landmarks: pts }),
                },
                onLockedError,
              )
                .then(setLiveResult)
                .catch(() => {});
            }
          }
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      } catch {
        setTrackingNote(
          "Webcam active. External MediaPipe model CDN unreachable offline — use landmark test presets below to record & train.",
        );
      }
    } catch {
      setTrackingNote(
        "Webcam permission denied or hardware missing — use landmark posture presets below.",
      );
    }
  };

  const classifyPreset = async (
    preset:
      | "open_palm"
      | "closed_fist"
      | "pinch"
      | "two_finger_point"
      | "thumbs_up",
  ) => {
    const pts = syntheticLandmarks(preset);
    setLastLandmarks(pts);
    drawLandmarks(pts);
    const res = await apiRequest<typeof liveResult>(
      "/api/v1/gestures/classify",
      {
        method: "POST",
        body: JSON.stringify({ landmarks: pts, debounce_seconds: 0.2 }),
      },
      onLockedError,
    );
    setLiveResult(res);
  };

  const createProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created = await apiRequest<{ id: string }>(
      "/api/v1/gestures/profiles",
      {
        method: "POST",
        body: JSON.stringify({
          name: newName,
          label: newName.toLowerCase().replace(/\s+/g, "_"),
          action: newAction,
        }),
      },
      onLockedError,
    );
    setNewName("");
    setSelectedProfileId(created.id);
    await loadProfiles();
  };

  const recordSample = async () => {
    if (!activeProfileId) return;
    const pts = lastLandmarks || syntheticLandmarks("open_palm");
    await apiRequest(
      "/api/v1/gestures/samples",
      {
        method: "POST",
        body: JSON.stringify({ profile_id: activeProfileId, landmarks: pts }),
      },
      onLockedError,
    );
    await loadProfiles();
  };

  const trainModel = async () => {
    try {
      const rep = await apiRequest<typeof trainReport>(
        "/api/v1/gestures/train",
        { method: "POST" },
        onLockedError,
      );
      setTrainReport(rep);
      await loadProfiles();
    } catch (err) {
      setTrackingNote(
        err instanceof Error
          ? err.message
          : "Training requires 2+ gesture classes & 4+ samples",
      );
    }
  };

  const exportConfig = async () => {
    const data = await apiRequest("/api/v1/gestures/export", {}, onLockedError);
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "aether_gestures.json";
    a.click();
  };

  const importConfig = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const txt = await file.text();
    const parsed = JSON.parse(txt);
    await apiRequest(
      "/api/v1/gestures/import",
      { method: "POST", body: JSON.stringify(parsed) },
      onLockedError,
    );
    await loadProfiles();
  };

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 pt-3 pb-24 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-6">
        <HudFrame
          title="AETHER MOTION // 21-LANDMARK TRACKER"
          badge={liveResult ? liveResult.gesture.toUpperCase() : "STANDBY"}
        >
          <div
            className="relative aspect-[4/3] overflow-hidden border bg-black"
            style={{ borderColor: "rgb(var(--os-border-rgb) / 0.28)" }}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover opacity-80"
            />
            <canvas
              ref={canvasRef}
              width={480}
              height={360}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
            {liveResult && (
              <div
                style={{
                  left: `${liveResult.cursor[0] * 100}%`,
                  top: `${liveResult.cursor[1] * 100}%`,
                  borderColor: "rgb(var(--os-ok-rgb))",
                  boxShadow: "0 0 12px rgb(var(--os-ok-rgb))",
                }}
                className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
              />
            )}
          </div>
          <div className="mt-3">
            <Suspense fallback={<div className="h-[220px]" />}>
              <LazyGestureLandmarkScene landmarks={lastLandmarks} />
            </Suspense>
          </div>
          <p
            className="aether-mono mt-2 text-[11px]"
            style={{ color: "var(--os-text-secondary)" }}
          >
            {trackingNote}
          </p>

          {/* Opt-In Camera Disclosure & Active Stop Guardrail */}
          <div className="aether-os-inset mt-2 p-2 text-[10px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="aether-mono uppercase"
                style={{ color: "rgb(var(--os-accent-rgb))" }}
              >
                PRIVACY: LOCAL BROWSER TRACKING ONLY
              </span>
              {camActive && (
                <span className="aether-mono aether-os-alert-ok animate-pulse px-1.5 py-0.5 text-[9px]">
                  CAMERA ACTIVE
                </span>
              )}
            </div>
            <p className="mt-1" style={{ color: "var(--os-text-muted)" }}>
              Webcam access is opt-in and off by default. Frames are processed
              locally in-browser and never recorded or uploaded. Gesture
              mappings trigger low-risk UI controls; test buttons below provide
              full keyboard/mouse access.
            </p>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={toggleWebcam}
              className={`aether-mono px-3 py-1.5 text-xs ${
                camActive ? "aether-os-btn-crit" : "aether-os-btn-primary"
              }`}
            >
              <Hand className="mr-1 inline h-3.5 w-3.5" />{" "}
              {camActive ? "STOP CAMERA" : "ENABLE CAMERA (OPT-IN)"}
            </button>
            {(
              [
                "open_palm",
                "closed_fist",
                "pinch",
                "two_finger_point",
                "thumbs_up",
              ] as const
            ).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => classifyPreset(p)}
                className="aether-mono aether-os-btn-ghost px-2 py-1 text-[10px]"
              >
                TEST: {p}
              </button>
            ))}
          </div>
          {liveResult && (
            <div className="aether-mono aether-os-inset mt-3 p-2.5 text-xs">
              DETECTED:{" "}
              <span style={{ color: "rgb(var(--os-ok-rgb))" }}>
                {liveResult.gesture}
              </span>{" "}
              ({Math.round(liveResult.confidence * 100)}%) · SOURCE:{" "}
              {liveResult.source} · ACTION: {liveResult.mapped_action || "none"}
            </div>
          )}
        </HudFrame>
      </div>

      <div className="space-y-4 lg:col-span-6">
        <HudFrame
          title="CUSTOM GESTURE TRAINING STUDIO"
          badge={
            trainReport
              ? `v${trainReport.version} · ${Math.round(trainReport.accuracy * 100)}% ACC`
              : "ML READY"
          }
        >
          <form onSubmit={createProfile} className="mb-3 flex flex-wrap gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Custom gesture name (e.g., Force Shield)"
              className="aether-mono aether-os-input flex-1 px-2.5 py-1.5 text-xs"
            />
            <input
              value={newAction}
              onChange={(e) => setNewAction(e.target.value)}
              placeholder="Mapped action"
              className="aether-mono aether-os-input w-40 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="aether-mono aether-os-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> CREATE
            </button>
          </form>

          <div className="mb-3 flex flex-wrap items-center gap-2">
            <select
              value={activeProfileId}
              onChange={(e) => setSelectedProfileId(e.target.value)}
              className="aether-mono aether-os-input flex-1 px-2.5 py-1.5 text-xs"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sample_count} samples) → {p.action}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={recordSample}
              className="aether-mono aether-os-btn-warn px-3 py-1.5 text-xs"
            >
              RECORD SAMPLE
            </button>
            <button
              type="button"
              onClick={trainModel}
              className="aether-mono aether-os-btn-ok inline-flex items-center gap-1 px-3 py-1.5 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" /> TRAIN CLASSIFIER
            </button>
          </div>

          <div className="mb-3 flex gap-2">
            <button
              type="button"
              onClick={exportConfig}
              className="aether-mono aether-os-btn-ghost inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
            >
              <Download className="h-3.5 w-3.5" /> EXPORT JSON
            </button>
            <label className="aether-mono aether-os-btn-ghost inline-flex cursor-pointer items-center gap-1 px-2.5 py-1 text-[11px]">
              <Upload className="h-3.5 w-3.5" /> IMPORT JSON
              <input
                type="file"
                accept="application/json"
                onChange={importConfig}
                className="hidden"
              />
            </label>
          </div>

          {trainReport && (
            <div className="aether-os-alert-ok mb-3 p-2.5 text-xs">
              <div className="aether-mono font-semibold">
                LOOCV ACCURACY: {(trainReport.accuracy * 100).toFixed(1)}% (
                {trainReport.sample_count} samples)
              </div>
              {trainReport.confusion_matrix && (
                <div
                  className="aether-mono mt-1 text-[10px]"
                  style={{ color: "var(--os-text-secondary)" }}
                >
                  Classes: {trainReport.confusion_matrix.labels.join(", ")}
                </div>
              )}
            </div>
          )}

          <div className="max-h-56 space-y-1.5 overflow-y-auto">
            {profiles.map((p) => (
              <div
                key={p.id}
                className="aether-mono aether-os-inset flex items-center justify-between px-2.5 py-1.5 text-[11px]"
              >
                <div>
                  <span>{p.name}</span>{" "}
                  <span style={{ color: "rgb(var(--os-accent-rgb))" }}>
                    → {p.action}
                  </span>{" "}
                  <span style={{ color: "var(--os-text-muted)" }}>
                    ({p.sample_count} samples)
                  </span>
                </div>
                {p.requires_confirmation && (
                  <span
                    className="text-[10px]"
                    style={{ color: "rgb(var(--os-warn-rgb))" }}
                  >
                    CONFIRM
                  </span>
                )}
              </div>
            ))}
          </div>
        </HudFrame>
      </div>
    </div>
  );
}
