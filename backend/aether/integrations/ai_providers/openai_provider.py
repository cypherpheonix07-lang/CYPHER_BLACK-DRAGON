"""OpenAI API adapter: key validation, model discovery, and real completion tests."""

from __future__ import annotations

import time
import uuid
from typing import List, Optional, Tuple

from openai import AsyncOpenAI

from backend.aether.integrations.ai_providers.api_key_validator import (
    check_key_format,
    mask_secret,
    sanitize_error_message,
)
from backend.aether.integrations.ai_providers.base import (
    ErrorCategory,
    ProviderModelInfo,
    ProviderState,
    ProviderTestResult,
    ValidationResult,
)
from backend.aether.integrations.ai_providers.error_classifier import classify_provider_error

_CHAT_PREFIXES = ("gpt-", "o1", "o3", "o4", "chatgpt-")
_NON_CHAT_TOKENS = ("embedding", "whisper", "tts", "dall-e", "moderation", "audio", "realtime", "transcribe", "sora", "babbage", "davinci")
_VALIDATION_PREFERENCE = ("gpt-4o-mini", "gpt-4.1-mini", "gpt-5-mini", "gpt-5-nano", "gpt-4o", "gpt-5.2", "gpt-4.1")


def _is_chat_model(model_id: str) -> bool:
    low = model_id.lower()
    if any(tok in low for tok in _NON_CHAT_TOKENS):
        return False
    return low.startswith(_CHAT_PREFIXES)


def _rank_openai_model(model_id: str) -> Tuple[int, str]:
    if model_id in _VALIDATION_PREFERENCE:
        return (_VALIDATION_PREFERENCE.index(model_id), model_id)
    return (99, model_id)


async def discover_openai_models(api_key: str) -> Tuple[List[ProviderModelInfo], int, float]:
    """Query OpenAI GET /v1/models and return chat-capable discovered models."""
    t0 = time.perf_counter()
    client = AsyncOpenAI(api_key=api_key, timeout=15.0, max_retries=0)
    page = await client.models.list()
    latency_ms = round((time.perf_counter() - t0) * 1000, 1)

    chat_models: List[ProviderModelInfo] = []
    for item in getattr(page, "data", []) or []:
        mid = str(getattr(item, "id", "") or "").strip()
        if not mid or not _is_chat_model(mid):
            continue
        chat_models.append(
            ProviderModelInfo(
                provider_slug="openai",
                model_identifier=mid,
                display_name=mid,
                supports_chat=True,
                capabilities=["chat", "reasoning"] if mid.startswith(("o1", "o3", "o4", "gpt-5")) else ["chat"],
            )
        )
    chat_models.sort(key=lambda m: _rank_openai_model(m.model_identifier))
    return chat_models, 200, latency_ms


async def _run_openai_completion(api_key: str, model: str, prompt: str, max_tokens: int) -> Tuple[str, int, int]:
    client = AsyncOpenAI(api_key=api_key, timeout=22.0, max_retries=0)
    try:
        resp = await client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": prompt}],
            max_completion_tokens=max_tokens,
        )
    except Exception as exc:
        if "max_completion_tokens" in str(exc).lower() and "unsupported" in str(exc).lower():
            resp = await client.chat.completions.create(
                model=model,
                messages=[{"role": "user", "content": prompt}],
                max_tokens=max_tokens,
            )
        else:
            raise
    text = (resp.choices[0].message.content or "") if resp.choices else ""
    tin = int(getattr(resp.usage, "prompt_tokens", 0) or 0)
    tout = int(getattr(resp.usage, "completion_tokens", 0) or 0)
    return text.strip(), tin, tout


async def validate_openai_key(api_key: str, preferred_model: Optional[str] = None) -> ValidationResult:
    """Perform syntax check followed by real OpenAI model discovery + minimal authenticated request."""
    cleaned = (api_key or "").strip()
    if not cleaned:
        return ValidationResult(
            valid=False,
            provider_slug="openai",
            provider_state=ProviderState.NOT_CONFIGURED,
            error_category=ErrorCategory.NOT_CONFIGURED,
            masked_key="(none)",
            message="No OpenAI API key configured or provided.",
        )

    fmt_ok, fmt_msg = check_key_format("openai", cleaned)
    masked = mask_secret(cleaned)
    if not fmt_ok:
        return ValidationResult(
            valid=False,
            provider_slug="openai",
            provider_state=ProviderState.AUTHENTICATION_FAILED,
            error_category=ErrorCategory.INVALID_FORMAT,
            format_valid=False,
            masked_key=masked,
            message=fmt_msg,
        )

    t0 = time.perf_counter()
    try:
        models, http_status, _ = await discover_openai_models(cleaned)
        model_ids = [m.model_identifier for m in models]
        target_model = preferred_model if (preferred_model and preferred_model in model_ids) else None
        if not target_model:
            for candidate in _VALIDATION_PREFERENCE:
                if candidate in model_ids:
                    target_model = candidate
                    break
        if not target_model:
            target_model = model_ids[0] if model_ids else (preferred_model or "gpt-4o-mini")

        preview, tin, tout = await _run_openai_completion(cleaned, target_model, "Reply with OK.", max_tokens=16)
        lat = round((time.perf_counter() - t0) * 1000, 1)
        return ValidationResult(
            valid=True,
            provider_slug="openai",
            provider_state=ProviderState.CONNECTED,
            error_category=ErrorCategory.NONE,
            http_status=http_status,
            latency_ms=lat,
            format_valid=True,
            masked_key=masked,
            discovered_models_count=len(models),
            tested_model=target_model,
            response_preview=sanitize_error_message(preview[:200], cleaned),
            tokens_in=tin,
            tokens_out=tout,
            message=f"Authenticated with OpenAI ({len(models)} chat models available; verified {target_model}).",
        )
    except Exception as exc:
        lat = round((time.perf_counter() - t0) * 1000, 1)
        state, cat, status_code, msg = classify_provider_error(exc, "OpenAI", explicit_secret=cleaned)
        return ValidationResult(
            valid=False,
            provider_slug="openai",
            provider_state=state,
            error_category=cat,
            http_status=status_code,
            latency_ms=lat,
            format_valid=fmt_ok,
            masked_key=masked,
            message=msg,
        )


async def run_openai_test(api_key: str, model: str, prompt: str) -> ProviderTestResult:
    """Execute a live single-turn OpenAI test prompt and return measured telemetry."""
    test_id = str(uuid.uuid4())
    cleaned = (api_key or "").strip()
    if not cleaned:
        return ProviderTestResult(
            test_id=test_id,
            provider_slug="openai",
            model_identifier=model,
            success=False,
            provider_state=ProviderState.NOT_CONFIGURED,
            error_category=ErrorCategory.NOT_CONFIGURED,
            error_message="OpenAI API key is not configured.",
        )

    t0 = time.perf_counter()
    try:
        text, tin, tout = await _run_openai_completion(cleaned, model, prompt, max_tokens=512)
        lat = round((time.perf_counter() - t0) * 1000, 1)
        return ProviderTestResult(
            test_id=test_id,
            provider_slug="openai",
            model_identifier=model,
            success=True,
            provider_state=ProviderState.CONNECTED,
            error_category=ErrorCategory.NONE,
            http_status=200,
            latency_ms=lat,
            tokens_in=tin,
            tokens_out=tout,
            response_text=sanitize_error_message(text, cleaned),
        )
    except Exception as exc:
        lat = round((time.perf_counter() - t0) * 1000, 1)
        state, cat, status_code, msg = classify_provider_error(exc, "OpenAI", explicit_secret=cleaned)
        return ProviderTestResult(
            test_id=test_id,
            provider_slug="openai",
            model_identifier=model,
            success=False,
            provider_state=state,
            error_category=cat,
            http_status=status_code,
            latency_ms=lat,
            error_message=msg,
        )
