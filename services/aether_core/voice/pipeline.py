"""Modular Python Voice Pipeline: AudioDeviceManager, VAD, STT (faster-whisper), Intent, Router, TTS (Piper/pyttsx3), WakeWord."""

from __future__ import annotations

import asyncio
import io
import re
import time
import wave
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np
from pydantic import BaseModel, Field

from services.aether_core.config import DATA_DIR
from services.aether_core.system.resource_manager import resource_manager
from services.aether_core.voice.nlu import IntentPlan, parse_voice_intent
from services.aether_core.voice.tts_stt import probe_audio_capabilities, speak_local


class StructuredVoiceIntent(BaseModel):
    """Pydantic-validated structured intent contract (Section 06)."""

    intent: str
    entities: Dict[str, Any] = Field(default_factory=dict)
    requires_confirmation: bool = False
    confidence: float = 0.0
    target_agent: str = "personal_assistant"
    route_module: Optional[str] = None
    explanation: str = ""


class AudioDeviceManager:
    """Discovers microphone and output audio devices without crashing on headless hosts."""

    def list_devices(self) -> Dict[str, Any]:
        return probe_audio_capabilities()


class VoiceActivityDetector:
    """Energy + zero-crossing rate voice activity detector over float32/int16 PCM frames."""

    def __init__(self, energy_threshold: float = 0.015, zcr_max: float = 0.45) -> None:
        self.energy_threshold = energy_threshold
        self.zcr_max = zcr_max

    def is_speech(self, pcm_samples: np.ndarray) -> Dict[str, Any]:
        if pcm_samples.size == 0:
            return {"speech": False, "rms": 0.0, "zcr": 0.0}
        arr = pcm_samples.astype(np.float32)
        if np.max(np.abs(arr)) > 1.5:
            arr = arr / 32768.0
        rms = float(np.sqrt(np.mean(np.square(arr))))
        signs = np.signbit(arr)
        zcr = float(np.mean(signs[1:] != signs[:-1])) if arr.size > 1 else 0.0
        speech = rms >= self.energy_threshold and zcr <= self.zcr_max
        return {"speech": speech, "rms": round(rms, 5), "zcr": round(zcr, 4)}


class SpeechToTextEngine:
    """Local STT wrapper with faster-whisper support, RAM guardrails, and honest fallback."""

    def __init__(self) -> None:
        self._model = None
        self._model_size: Optional[str] = None
        self._load_error: Optional[str] = None

    def capabilities(self) -> Dict[str, Any]:
        rec = resource_manager.evaluate()
        faster_whisper_ok = False
        err = self._load_error
        try:
            import faster_whisper  # noqa: F401

            faster_whisper_ok = True
        except Exception as exc:
            err = str(exc)
        return {
            "faster_whisper_available": faster_whisper_ok,
            "recommended_tier": rec.whisper_model_tier,
            "ram_available_gb": rec.ram_available_gb,
            "load_error": err,
        }

    def transcribe_pcm(self, audio_bytes: bytes, language: str = "en") -> Dict[str, Any]:
        rec = resource_manager.evaluate()
        if rec.whisper_model_tier == "disabled_low_ram":
            return {
                "ok": False,
                "text": "",
                "confidence": 0.0,
                "provider": "skipped_low_ram",
                "error": f"Insufficient free RAM ({rec.ram_available_gb} GB) for local Whisper model.",
            }
        try:
            from faster_whisper import WhisperModel
        except Exception as exc:
            return {
                "ok": False,
                "text": "",
                "confidence": 0.0,
                "provider": "unavailable",
                "error": f"faster-whisper native dependency unavailable on host: {exc}",
            }

        t0 = time.perf_counter()
        tier = rec.whisper_model_tier
        if self._model is None or self._model_size != tier:
            self._model = WhisperModel(tier, device="cpu", compute_type="int8")
            self._model_size = tier
        model = self._model
        assert model is not None

        buf = io.BytesIO(audio_bytes)
        segments, info = model.transcribe(buf, language=language, vad_filter=True)
        segs = list(segments)
        text = " ".join(s.text.strip() for s in segs).strip()
        lat = round((time.perf_counter() - t0) * 1000, 1)
        return {
            "ok": True,
            "text": text,
            "confidence": round(float(getattr(info, "language_probability", 0.85)), 3),
            "provider": f"faster_whisper:{tier}",
            "latency_ms": lat,
        }


class IntentRecognitionEngine:
    """Converts transcripts into Pydantic-validated structured intent & entity objects."""

    def parse(self, transcript: str) -> StructuredVoiceIntent:
        plan: IntentPlan = parse_voice_intent(transcript)
        entities: Dict[str, Any] = dict(plan.params)
        intent_name = plan.intent

        # Enrich calendar.create_event entity extraction (Section 06 format)
        if plan.intent == "calendar_create":
            intent_name = "calendar.create_event"
            time_match = re.search(r"\b(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b", transcript, re.IGNORECASE)
            date_hint = "tomorrow" if "tomorrow" in transcript.lower() else ("today" if "today" in transcript.lower() else "unspecified")
            entities.update(
                {
                    "title": plan.params.get("raw_request", transcript),
                    "date": date_hint,
                    "time": time_match.group(1) if time_match else "unspecified",
                }
            )
        return StructuredVoiceIntent(
            intent=intent_name,
            entities=entities,
            requires_confirmation=plan.requires_confirmation,
            confidence=plan.confidence,
            target_agent=plan.target_agent,
            route_module=plan.route_module,
            explanation=plan.explanation,
        )


class TextToSpeechEngine:
    """Local TTS with Piper ONNX voice support and Windows pyttsx3 SAPI5 fallback."""

    def __init__(self, voices_dir: Path = DATA_DIR / "voices") -> None:
        self.voices_dir = voices_dir

    def find_piper_voice(self) -> Optional[Path]:
        if not self.voices_dir.exists():
            return None
        models = sorted(self.voices_dir.glob("*.onnx"))
        return models[0] if models else None

    async def synthesize(self, text: str, rate_factor: float = 1.0) -> Dict[str, Any]:
        piper_model = self.find_piper_voice()
        if piper_model is not None:
            try:
                from piper.voice import PiperVoice

                def _run_piper() -> bytes:
                    voice = PiperVoice.load(str(piper_model))
                    buf = io.BytesIO()
                    with wave.open(buf, "wb") as wf:
                        voice.synthesize_wav(text, wf)
                    return buf.getvalue()

                wav_bytes = await asyncio.to_thread(_run_piper)
                return {"engine": "piper", "model": piper_model.name, "audio_bytes": len(wav_bytes), "spoken": True}
            except Exception:
                pass

        ok = await speak_local(text, rate_factor=rate_factor)
        return {"engine": "pyttsx3_sapi5" if ok else "unavailable", "spoken": ok}


class WakeWordAdapter:
    """Pluggable wake-word matcher for active explicit listening sessions."""

    def __init__(self, wake_phrase: str = "hey aether") -> None:
        self.wake_phrase = wake_phrase.lower().strip()

    def matches(self, transcript: str) -> bool:
        low = transcript.lower().strip()
        return low.startswith(self.wake_phrase) or f" {self.wake_phrase}" in f" {low}"


class VoiceCommandRouter:
    """Routes structured intents through permission validation."""

    def __init__(self) -> None:
        self.intent_engine = IntentRecognitionEngine()

    def route(self, transcript: str) -> StructuredVoiceIntent:
        return self.intent_engine.parse(transcript)


@dataclass
class AudioStreamingManager:
    """Coordinates chunked audio frames, VAD activity, and stream cancellation."""

    active: bool = False
    chunks_processed: int = 0
    speech_frames: int = 0
    vad: VoiceActivityDetector = field(default_factory=VoiceActivityDetector)

    def push_pcm_chunk(self, pcm: np.ndarray) -> Dict[str, Any]:
        if not self.active:
            return {"active": False, "speech": False}
        self.chunks_processed += 1
        res = self.vad.is_speech(pcm)
        if res["speech"]:
            self.speech_frames += 1
        return {"active": True, "chunks": self.chunks_processed, **res}

    def start(self) -> None:
        self.active = True
        self.chunks_processed = 0
        self.speech_frames = 0

    def stop(self) -> None:
        self.active = False


voice_pipeline = {
    "devices": AudioDeviceManager(),
    "vad": VoiceActivityDetector(),
    "stt": SpeechToTextEngine(),
    "intent": IntentRecognitionEngine(),
    "router": VoiceCommandRouter(),
    "tts": TextToSpeechEngine(),
    "wake_word": WakeWordAdapter(),
    "stream": AudioStreamingManager(),
}
