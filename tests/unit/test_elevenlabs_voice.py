"""Unit tests for server-side ElevenLabs voice status, TTS, and Instant Voice Clone helpers."""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from services.aether_core.config import Settings
from services.aether_core.voice.elevenlabs import (
    ElevenLabsError,
    clone_elevenlabs_voice,
    get_elevenlabs_status,
    is_elevenlabs_configured,
    list_elevenlabs_voices,
    synthesize_elevenlabs_speech,
)


def _settings(**overrides: object) -> Settings:
    return Settings(
        _env_file=None,
        ELEVENLABS_API_KEY=str(overrides.get("key", "")),
        ELEVENLABS_VOICE_ID=str(overrides.get("voice_id", "")),
        ELEVENLABS_MODEL_ID=str(overrides.get("model_id", "eleven_multilingual_v2")),
    )


def test_elevenlabs_placeholder_and_redaction() -> None:
    assert not is_elevenlabs_configured(_settings(key=""))
    assert not is_elevenlabs_configured(_settings(key="replace_with_your_elevenlabs_api_key"))

    configured = _settings(key="sk_test_secret_value_123456", voice_id="voice_abc")
    assert is_elevenlabs_configured(configured)
    status = get_elevenlabs_status(configured)
    assert status["configured"] is True
    assert status["has_default_voice_id"] is True
    assert status["default_voice_id"] == "voice_abc"
    assert "sk_test_secret_value_123456" not in str(status)


@pytest.mark.asyncio
async def test_list_voices_unconfigured_returns_honest_state() -> None:
    res = await list_elevenlabs_voices(_settings(key=""))
    assert res["configured"] is False
    assert res["available"] is False
    assert res["voices"] == []


@pytest.mark.asyncio
async def test_tts_and_clone_reject_when_unconfigured() -> None:
    with pytest.raises(ElevenLabsError) as exc_info:
        await synthesize_elevenlabs_speech("hello", _settings(key=""))
    assert exc_info.value.status_code == 503

    with pytest.raises(ElevenLabsError) as clone_exc:
        await clone_elevenlabs_voice("MyVoice", [("s.mp3", b"abc", "audio/mpeg")], _settings(key=""))
    assert clone_exc.value.status_code == 503


@pytest.mark.asyncio
async def test_synthesize_elevenlabs_speech_mocked_success() -> None:
    fake_resp = MagicMock()
    fake_resp.status_code = 200
    fake_resp.content = b"ID3-fake-mp3"
    fake_resp.headers = {"content-type": "audio/mpeg"}

    mock_client = AsyncMock()
    mock_client.__aenter__.return_value = mock_client
    mock_client.__aexit__.return_value = False
    mock_client.post.return_value = fake_resp

    with patch("services.aether_core.voice.elevenlabs.httpx.AsyncClient", return_value=mock_client):
        audio, media_type = await synthesize_elevenlabs_speech(
            "Welcome home, Commander.",
            _settings(key="sk_valid_mock_key", voice_id="my_clone_id"),
        )
    assert audio == b"ID3-fake-mp3"
    assert media_type == "audio/mpeg"
    mock_client.post.assert_awaited_once()
