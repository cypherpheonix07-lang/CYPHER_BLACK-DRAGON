"""Local Windows TTS (pyttsx3 / SAPI5) and audio hardware capability inspection."""

from __future__ import annotations

import asyncio
from typing import Any, Dict


def probe_audio_capabilities() -> Dict[str, Any]:
    """Check whether microphone input devices and local TTS engine exist."""
    mic_available = False
    input_devices = []
    try:
        import sounddevice as sd

        devices = sd.query_devices()
        for idx, dev in enumerate(devices):
            if int(dev.get("max_input_channels", 0)) > 0:
                input_devices.append({"id": idx, "name": dev.get("name", f"Input {idx}")})
        mic_available = len(input_devices) > 0
    except Exception:
        mic_available = False

    tts_available = False
    voices: list[dict[str, str]] = []
    try:
        import pyttsx3

        engine = pyttsx3.init()
        for v in engine.getProperty("voices") or []:
            voices.append({"id": str(v.id), "name": str(v.name)})
        tts_available = True
        engine.stop()
    except Exception:
        tts_available = False

    from services.aether_core.config import get_settings
    from services.aether_core.voice.elevenlabs import get_elevenlabs_status

    return {
        "python_mic_available": mic_available,
        "input_devices": input_devices[:8],
        "local_tts_available": tts_available,
        "local_tts_voices": voices[:8],
        "elevenlabs": get_elevenlabs_status(get_settings()),
        "browser_web_speech_supported": "capability_dependent",
        "offline_stt_note": "Browser Web Speech API requires browser support; optional local whisper.cpp can be paired.",
    }


def _speak_sync(text: str, rate_factor: float = 1.0) -> bool:
    try:
        import pyttsx3

        engine = pyttsx3.init()
        base_rate = int(engine.getProperty("rate") or 185)
        engine.setProperty("rate", max(110, min(300, int(base_rate * rate_factor))))
        engine.say(text)
        engine.runAndWait()
        engine.stop()
        return True
    except Exception:
        return False


async def speak_local(text: str, rate_factor: float = 1.0) -> bool:
    """Synthesize speech asynchronously on the local host when pyttsx3/SAPI5 is available."""
    return await asyncio.to_thread(_speak_sync, text, rate_factor)
