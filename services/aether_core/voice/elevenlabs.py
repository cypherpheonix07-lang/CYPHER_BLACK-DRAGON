"""Server-side ElevenLabs TTS & Instant Voice Clone client (never exposes API keys)."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

import httpx

from services.aether_core.config import Settings

# Public ElevenLabs stock fallback IDs used only if a user enables TTS without setting ELEVENLABS_VOICE_ID.
DEFAULT_FALLBACK_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb"  # George (premade)


class ElevenLabsError(RuntimeError):
    """Structured error raised for ElevenLabs API or configuration failures."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


def is_elevenlabs_configured(settings: Settings) -> bool:
    """Return True when a non-empty, non-placeholder ELEVENLABS_API_KEY is present."""
    key = (settings.elevenlabs_api_key or "").strip()
    if not key:
        return False
    lowered = key.lower()
    if lowered.startswith("replace_with_") or lowered.startswith("your_"):
        return False
    return True


def get_elevenlabs_status(settings: Settings) -> Dict[str, Any]:
    """Return safe, redacted ElevenLabs configuration metadata for UI diagnostics."""
    configured = is_elevenlabs_configured(settings)
    agent_key = (settings.elevenlabs_agent_api_key or "").strip()
    agent_key_ok = bool(agent_key) and not agent_key.lower().startswith(("replace_with_", "your_"))
    agent_id = (settings.elevenlabs_agent_id or "").strip()
    agent_id_ok = bool(agent_id) and not agent_id.lower().startswith(("replace_with_", "your_"))
    voice_id = (settings.elevenlabs_voice_id or "").strip()
    return {
        "configured": configured,
        "agent_configured": bool(configured or agent_key_ok),
        "has_agent_id": agent_id_ok,
        "has_default_voice_id": bool(voice_id),
        "default_voice_id": voice_id or None,
        "model_id": (settings.elevenlabs_model_id or "eleven_multilingual_v2").strip(),
        "voice_clone_supported": configured,
    }


def _headers(settings: Settings, include_json: bool = True) -> Dict[str, str]:
    headers = {"xi-api-key": settings.elevenlabs_api_key.strip()}
    if include_json:
        headers["Content-Type"] = "application/json"
    return headers


def _base_url(settings: Settings) -> str:
    return (settings.elevenlabs_base_url or "https://api.elevenlabs.io").rstrip("/")


async def list_elevenlabs_voices(settings: Settings) -> Dict[str, Any]:
    """List voices available on the operator's ElevenLabs account (including cloned voices)."""
    if not is_elevenlabs_configured(settings):
        return {
            "configured": False,
            "available": False,
            "voices": [],
            "message": "ELEVENLABS_API_KEY is not configured in the backend environment.",
        }

    url = f"{_base_url(settings)}/v1/voices"
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(url, headers=_headers(settings, include_json=False))
    except httpx.HTTPError as exc:
        return {
            "configured": True,
            "available": False,
            "voices": [],
            "message": f"ElevenLabs network error: {exc}",
        }

    if resp.status_code == 401:
        return {
            "configured": True,
            "available": False,
            "voices": [],
            "message": "ElevenLabs authentication failed (check ELEVENLABS_API_KEY).",
        }
    if resp.status_code >= 400:
        return {
            "configured": True,
            "available": False,
            "voices": [],
            "message": f"ElevenLabs API returned HTTP {resp.status_code}.",
        }

    payload = resp.json()
    raw_voices = payload.get("voices", []) if isinstance(payload, dict) else []
    voices = [
        {
            "voice_id": str(v.get("voice_id", "")),
            "name": str(v.get("name", "")),
            "category": str(v.get("category", "unknown")),
            "labels": v.get("labels", {}) if isinstance(v.get("labels"), dict) else {},
        }
        for v in raw_voices
        if isinstance(v, dict) and v.get("voice_id")
    ]
    return {
        "configured": True,
        "available": True,
        "default_voice_id": (settings.elevenlabs_voice_id or "").strip() or None,
        "voices": voices,
    }


async def synthesize_elevenlabs_speech(
    text: str,
    settings: Settings,
    voice_id: Optional[str] = None,
    model_id: Optional[str] = None,
    stability: float = 0.5,
    similarity_boost: float = 0.75,
) -> Tuple[bytes, str]:
    """Synthesize speech via ElevenLabs and return `(audio_bytes, media_type)`."""
    if not is_elevenlabs_configured(settings):
        raise ElevenLabsError("ELEVENLABS_API_KEY is not configured.", status_code=503)

    target_voice = (voice_id or settings.elevenlabs_voice_id or DEFAULT_FALLBACK_VOICE_ID).strip()
    target_model = (model_id or settings.elevenlabs_model_id or "eleven_multilingual_v2").strip()
    url = f"{_base_url(settings)}/v1/text-to-speech/{target_voice}"

    body = {
        "text": text,
        "model_id": target_model,
        "voice_settings": {
            "stability": max(0.0, min(1.0, stability)),
            "similarity_boost": max(0.0, min(1.0, similarity_boost)),
        },
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                url,
                headers={**_headers(settings), "Accept": "audio/mpeg"},
                json=body,
            )
    except httpx.HTTPError as exc:
        raise ElevenLabsError(f"ElevenLabs network error: {exc}", status_code=502) from exc

    if resp.status_code == 401:
        raise ElevenLabsError("ElevenLabs authentication failed.", status_code=401)
    if resp.status_code >= 400:
        raise ElevenLabsError(
            f"ElevenLabs TTS failed (HTTP {resp.status_code}).", status_code=resp.status_code
        )

    return resp.content, resp.headers.get("content-type", "audio/mpeg")


async def clone_elevenlabs_voice(
    name: str,
    files: List[Tuple[str, bytes, str]],
    settings: Settings,
    description: str = "",
) -> Dict[str, Any]:
    """Create an Instant Voice Clone on ElevenLabs via multipart upload."""
    if not is_elevenlabs_configured(settings):
        raise ElevenLabsError("ELEVENLABS_API_KEY is not configured.", status_code=503)
    if not files:
        raise ElevenLabsError("At least one audio sample file is required.", status_code=400)

    url = f"{_base_url(settings)}/v1/voices/add"
    multipart_files = [("files", (fname, data, ctype)) for fname, data, ctype in files]
    data_fields = {"name": name.strip()}
    if description.strip():
        data_fields["description"] = description.strip()

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                url,
                headers=_headers(settings, include_json=False),
                data=data_fields,
                files=multipart_files,
            )
    except httpx.HTTPError as exc:
        raise ElevenLabsError(f"ElevenLabs voice clone network error: {exc}", status_code=502) from exc

    if resp.status_code == 401:
        raise ElevenLabsError("ElevenLabs authentication failed.", status_code=401)
    if resp.status_code >= 400:
        raise ElevenLabsError(
            f"ElevenLabs voice clone failed (HTTP {resp.status_code}).", status_code=resp.status_code
        )

    payload = resp.json()
    return {
        "voice_id": str(payload.get("voice_id", "")),
        "requires_verification": bool(payload.get("requires_verification", False)),
        "name": name.strip(),
    }
