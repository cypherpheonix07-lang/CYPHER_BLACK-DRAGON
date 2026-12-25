import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Check, Copy, RefreshCw, Upload, Volume2 } from "lucide-react";
import { HUDFrame as HudFrame } from "../hud/HUDFrame";
import { apiRequest, getStoredToken } from "../../services/api";

interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  category: string;
}

interface VoicesResponse {
  configured: boolean;
  available: boolean;
  default_voice_id?: string | null;
  voices: ElevenLabsVoice[];
  message?: string;
}

interface ElevenLabsVoicePanelProps {
  onLockedError: (reason: string) => void;
}

export function ElevenLabsVoicePanel({ onLockedError }: ElevenLabsVoicePanelProps) {
  const [status, setStatus] = useState<VoicesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedVoiceId, setSelectedVoiceId] = useState("");
  const [sampleText, setSampleText] = useState("Welcome home, Commander. AETHER is online.");
  const [stability, setStability] = useState(0.5);
  const [similarityBoost, setSimilarityBoost] = useState(0.75);
  const [speaking, setSpeaking] = useState(false);

  const [cloneName, setCloneName] = useState("");
  const [cloneDescription, setCloneDescription] = useState("");
  const [cloneFiles, setCloneFiles] = useState<File[]>([]);
  const [cloning, setCloning] = useState(false);
  const [clonedVoiceId, setClonedVoiceId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopAudio = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopAudio();
  }, [stopAudio]);

  const loadVoices = useCallback(async () => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await apiRequest<VoicesResponse>("/api/v1/voice/elevenlabs/voices", {}, onLockedError);
      setStatus(res);
      if (res.default_voice_id) {
        setSelectedVoiceId((prev) => prev || res.default_voice_id || "");
      } else if (res.voices.length > 0) {
        setSelectedVoiceId((prev) => prev || res.voices[0].voice_id);
      }
    } catch (err) {
      setStatus(null);
      setNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Unable to reach ElevenLabs backend route.",
      });
    } finally {
      setLoading(false);
    }
  }, [onLockedError]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadVoices();
    });
  }, [loadVoices]);

  const handleSynthesize = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = sampleText.trim();
    if (!text || speaking) return;
    const token = getStoredToken();
    if (!token) {
      setNotice({ tone: "warn", text: "Connect an operator session first to synthesize audio." });
      return;
    }

    stopAudio();
    setSpeaking(true);
    setNotice(null);

    try {
      const resp = await fetch("/api/v1/voice/elevenlabs/tts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          text,
          voice_id: selectedVoiceId || undefined,
          stability,
          similarity_boost: similarityBoost,
        }),
      });
      if (resp.status === 423) {
        onLockedError("Session locked by AETHER Sentinel");
        setSpeaking(false);
        return;
      }
      if (!resp.ok) {
        const errText = await resp.text();
        let detail = errText;
        try {
          const parsed = JSON.parse(errText) as { detail?: string };
          if (typeof parsed.detail === "string") detail = parsed.detail;
        } catch {
          // keep raw text fallback
        }
        throw new Error(detail || `HTTP ${resp.status}`);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioElRef.current = audio;
      audio.onended = () => {
        stopAudio();
        setSpeaking(false);
      };
      audio.onerror = () => {
        stopAudio();
        setSpeaking(false);
        setNotice({ tone: "err", text: "Audio playback failed in browser." });
      };
      await audio.play();
    } catch (err) {
      stopAudio();
      setSpeaking(false);
      setNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "ElevenLabs synthesis failed.",
      });
    }
  };

  const handleClone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneName.trim() || cloneFiles.length === 0 || cloning) return;
    setCloning(true);
    setNotice(null);
    setClonedVoiceId(null);

    try {
      const fd = new FormData();
      fd.append("name", cloneName.trim());
      fd.append("description", cloneDescription.trim());
      for (const f of cloneFiles.slice(0, 5)) {
        fd.append("files", f);
      }
      const res = await apiRequest<{ voice_id: string; name: string }>(
        "/api/v1/voice/elevenlabs/clone",
        { method: "POST", body: fd },
        onLockedError
      );
      setClonedVoiceId(res.voice_id);
      setSelectedVoiceId(res.voice_id);
      setCloneName("");
      setCloneDescription("");
      setCloneFiles([]);
      setNotice({
        tone: "ok",
        text: `Cloned voice "${res.name}" created. Set ELEVENLABS_VOICE_ID in .env to make it default.`,
      });
      await loadVoices();
    } catch (err) {
      setNotice({
        tone: "err",
        text: err instanceof Error ? err.message : "Voice cloning failed.",
      });
    } finally {
      setCloning(false);
    }
  };

  const handleCopyId = async () => {
    if (!clonedVoiceId) return;
    try {
      await navigator.clipboard.writeText(clonedVoiceId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const badgeText = loading
    ? "CHECKING"
    : status?.available
      ? `${status.voices.length} VOICES`
      : status?.configured
        ? "KEY SET / OFFLINE"
        : "UNCONFIGURED";

  return (
    <HudFrame
      title="ELEVENLABS VOICE & CLONE STUDIO"
      subtitle="Server-side TTS synthesis & Instant Voice Cloning (API key stays in backend .env)"
      badge={badgeText}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="aether-mono text-[10px]" style={{ color: "var(--os-text-secondary)" }}>
            {status?.message ||
              (status?.available
                ? `Connected · Default Voice: ${status.default_voice_id || "premade fallback"}`
                : "Set ELEVENLABS_API_KEY in .env and connect an operator session.")}
          </div>
          <button
            type="button"
            onClick={() => void loadVoices()}
            disabled={loading}
            className="aether-mono aether-os-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px]"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            REFRESH VOICES
          </button>
        </div>

        {notice && (
          <div
            role="status"
            className={`aether-mono px-3 py-2 text-[11px] ${
              notice.tone === "ok"
                ? "aether-os-alert-ok"
                : notice.tone === "warn"
                  ? "aether-os-alert-warn"
                  : "aether-os-alert-crit"
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* TTS Tester */}
        <form onSubmit={(e) => void handleSynthesize(e)} className="aether-os-inset space-y-2.5 p-3">
          <div className="aether-mono flex items-center gap-1.5 text-[10px] font-semibold tracking-wider" style={{ color: "rgb(var(--os-accent-rgb))" }}>
            <Volume2 className="h-3.5 w-3.5" />
            <span>VOICE SYNTHESIS TEST</span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="aether-mono mb-1 block text-[9px]" style={{ color: "var(--os-text-muted)" }}>
                VOICE PROFILE
              </label>
              <select
                value={selectedVoiceId}
                onChange={(e) => setSelectedVoiceId(e.target.value)}
                className="aether-mono aether-os-input w-full px-2 py-1.5 text-xs"
              >
                <option value="">Default / ELEVENLABS_VOICE_ID</option>
                {(status?.voices ?? []).map((v) => (
                  <option key={v.voice_id} value={v.voice_id}>
                    {v.name} ({v.category})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={speaking || !status?.configured || !sampleText.trim()}
                className="aether-mono aether-os-btn-primary inline-flex w-full items-center justify-center gap-1.5 py-1.5 text-[10px] font-semibold disabled:opacity-45"
              >
                <AudioLines className="h-3.5 w-3.5" />
                {speaking ? "SYNTHESIZING..." : "SYNTHESIZE & PLAY"}
              </button>
            </div>
          </div>

          <textarea
            rows={2}
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
            placeholder="Enter text to synthesize with ElevenLabs..."
            className="aether-mono aether-os-input w-full p-2 text-xs"
          />

          <div className="grid grid-cols-2 gap-3">
            <label className="aether-mono text-[9px]" style={{ color: "var(--os-text-muted)" }}>
              STABILITY ({stability.toFixed(2)})
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={stability}
                onChange={(e) => setStability(Number(e.target.value))}
                className="mt-1 w-full"
                style={{ accentColor: "rgb(var(--os-accent-rgb))" }}
              />
            </label>
            <label className="aether-mono text-[9px]" style={{ color: "var(--os-text-muted)" }}>
              SIMILARITY BOOST ({similarityBoost.toFixed(2)})
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={similarityBoost}
                onChange={(e) => setSimilarityBoost(Number(e.target.value))}
                className="mt-1 w-full"
                style={{ accentColor: "rgb(var(--os-accent-rgb))" }}
              />
            </label>
          </div>
        </form>

        {/* Instant Voice Clone Studio */}
        <form onSubmit={(e) => void handleClone(e)} className="aether-os-inset space-y-2.5 p-3">
          <div className="aether-mono flex items-center gap-1.5 text-[10px] font-semibold tracking-wider" style={{ color: "rgb(var(--os-accent-rgb))" }}>
            <Upload className="h-3.5 w-3.5" />
            <span>INSTANT VOICE CLONE</span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              value={cloneName}
              onChange={(e) => setCloneName(e.target.value)}
              placeholder="Voice name (e.g., AETHER Operator)"
              minLength={2}
              maxLength={80}
              className="aether-mono aether-os-input px-2.5 py-1.5 text-xs"
            />
            <input
              value={cloneDescription}
              onChange={(e) => setCloneDescription(e.target.value)}
              placeholder="Optional description"
              maxLength={400}
              className="aether-mono aether-os-input px-2.5 py-1.5 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []).slice(0, 5);
                setCloneFiles(picked);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="aether-mono aether-os-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px]"
            >
              <Upload className="h-3.5 w-3.5" />
              {cloneFiles.length > 0 ? `${cloneFiles.length} SAMPLE(S) READY` : "SELECT AUDIO SAMPLES (1–5)"}
            </button>
            <button
              type="submit"
              disabled={cloning || !status?.configured || !cloneName.trim() || cloneFiles.length === 0}
              className="aether-mono aether-os-btn-solid inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[10px] font-bold disabled:opacity-45"
            >
              {cloning ? "CLONING..." : "CLONE VOICE"}
            </button>
            <span className="aether-mono text-[9px]" style={{ color: "var(--os-text-muted)" }}>
              MP3 / WAV / M4A · max 12 MB each
            </span>
          </div>

          {clonedVoiceId && (
            <div className="aether-mono flex items-center justify-between gap-2 border px-2.5 py-1.5 text-[10px]" style={{ borderColor: "rgb(var(--os-ok-rgb) / 0.45)", color: "rgb(var(--os-ok-rgb))" }}>
              <span className="truncate">ELEVENLABS_VOICE_ID={clonedVoiceId}</span>
              <button type="button" onClick={() => void handleCopyId()} className="inline-flex shrink-0 items-center gap-1 hover:opacity-80">
                {copiedId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedId ? "COPIED" : "COPY ID"}
              </button>
            </div>
          )}
        </form>
      </div>
    </HudFrame>
  );
}
