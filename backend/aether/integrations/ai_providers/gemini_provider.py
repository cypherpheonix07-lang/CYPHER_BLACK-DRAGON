"""Google Gemini adapter via official google-genai SDK: validation, discovery, and generation tests."""

from __future__ import annotations

import asyncio
import time
import uuid
from typing import List, Optional, Tuple

from google import genai
from google.genai import types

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

_VALIDATION_PREFERENCE = (
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash",
    "gemini-3-flash-preview",
    "gemini-2.5-pro",
    "gemini-1.5-flash",
)


def _strip_models_prefix(name: str) -> str:
    return name.removeprefix("models/").strip()


def _supports_generate_content(model_obj: object) -> bool:
    actions = getattr(model_obj, "supported_actions", None) or getattr(
        model_obj, "supported_generation_methods", None
    )
    if actions:
        return any("generateContent" in str(a) or "generate_content" in str(a) for a in actions)
    mid = _strip_models_prefix(str(getattr(model_obj, "name", "")))
    return mid.startswith("gemini") and "embedding" not in mid and "imagen" not in mid


def _rank_gemini_model(model_id: str) -> Tuple[int, str]:
    if model_id in _VALIDATION_PREFERENCE:
        return (_VALIDATION_PREFERENCE.index(model_id), model_id)
    if "flash" in model_id:
        return (50, model_id)
    return (99, model_id)


def _sync_list_models(api_key: str) -> List[ProviderModelInfo]:
    client = genai.Client(api_key=api_key)
    out: List[ProviderModelInfo] = []
    for m in client.models.list():
        raw_name = str(getattr(m, "name", "") or "")
        mid = _strip_models_prefix(raw_name)
        if not mid or not _supports_generate_content(m):
            continue
        disp = str(getattr(m, "display_name", None) or mid)
        ctx = getattr(m, "input_token_limit", None)
        out.append(
            ProviderModelInfo(
                provider_slug="gemini",
                model_identifier=mid,
                display_name=disp,
                supports_chat=True,
                context_window=int(ctx) if isinstance(ctx, int) else None,
                capabilities=["generateContent"],
            )
        )
    out.sort(key=lambda item: _rank_gemini_model(item.model_identifier))
    return out


async def discover_gemini_models(api_key: str) -> Tuple[List[ProviderModelInfo], int, float]:
    """Query Google Gemini Models API cleanly via google-genai SDK."""
    t0 = time.perf_counter()
    models = await asyncio.to_thread(_sync_list_models, api_key)
    lat = round((time.perf_counter() - t0) * 1000, 1)
    return models, 200, lat


def _sync_generate(api_key: str, model: str, prompt: str, max_output_tokens: int) -> Tuple[str, int, int]:
    client = genai.Client(api_key=api_key)
    resp = client.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(max_output_tokens=max_output_tokens, temperature=0.2),
    )
    text = (getattr(resp, "text", None) or "").strip()
    usage = getattr(resp, "usage_metadata", None)
    tin = int(getattr(usage, "prompt_token_count", 0) or 0) if usage else 0
    tout = int(getattr(usage, "candidates_token_count", 0) or 0) if usage else 0
    return text, tin, tout


async def validate_gemini_key(api_key: str, preferred_model: Optional[str] = None) -> ValidationResult:
    """Validate Gemini API key with model discovery + live generate_content probe."""
    cleaned = (api_key or "").strip()
    if not cleaned:
        return ValidationResult(
            valid=False,
            provider_slug="gemini",
            provider_state=ProviderState.NOT_CONFIGURED,
            error_category=ErrorCategory.NOT_CONFIGURED,
            masked_key="(none)",
            message="No Google Gemini API key configured or provided.",
        )

    fmt_ok, fmt_msg = check_key_format("gemini", cleaned)
    masked = mask_secret(cleaned)
    if not fmt_ok:
        return ValidationResult(
            valid=False,
            provider_slug="gemini",
            provider_state=ProviderState.AUTHENTICATION_FAILED,
            error_category=ErrorCategory.INVALID_FORMAT,
            format_valid=False,
            masked_key=masked,
            message=fmt_msg,
        )

    t0 = time.perf_counter()
    try:
        models, http_status, _ = await discover_gemini_models(cleaned)
        model_ids = [m.model_identifier for m in models]
        target = preferred_model if (preferred_model and preferred_model in model_ids) else None
        if not target:
            for candidate in _VALIDATION_PREFERENCE:
                if candidate in model_ids:
                    target = candidate
                    break
        if not target:
            target = model_ids[0] if model_ids else (preferred_model or "gemini-3.5-flash-lite")

        preview, tin, tout = await asyncio.to_thread(_sync_generate, cleaned, target, "Reply with OK.", 24)
        lat = round((time.perf_counter() - t0) * 1000, 1)
        return ValidationResult(
            valid=True,
            provider_slug="gemini",
            provider_state=ProviderState.CONNECTED,
            error_category=ErrorCategory.NONE,
            http_status=http_status,
            latency_ms=lat,
            format_valid=True,
            masked_key=masked,
            discovered_models_count=len(models),
            tested_model=target,
            response_preview=sanitize_error_message(preview[:200], cleaned),
            tokens_in=tin,
            tokens_out=tout,
            message=f"Authenticated with Google Gemini ({len(models)} generative models discovered; verified {target}).",
        )
    except Exception as exc:
        lat = round((time.perf_counter() - t0) * 1000, 1)
        state, cat, status_code, msg = classify_provider_error(exc, "Gemini", explicit_secret=cleaned)
        return ValidationResult(
            valid=False,
            provider_slug="gemini",
            provider_state=state,
            error_category=cat,
            http_status=status_code,
            latency_ms=lat,
            format_valid=fmt_ok,
            masked_key=masked,
            message=msg,
        )


async def run_gemini_test(api_key: str, model: str, prompt: str) -> ProviderTestResult:
    """Execute a live Gemini generation test and capture actual latency & token metadata."""
    test_id = str(uuid.uuid4())
    cleaned = (api_key or "").strip()
    if not cleaned:
        return ProviderTestResult(
            test_id=test_id,
            provider_slug="gemini",
            model_identifier=model,
            success=False,
            provider_state=ProviderState.NOT_CONFIGURED,
            error_category=ErrorCategory.NOT_CONFIGURED,
            error_message="Gemini API key is not configured.",
        )

    t0 = time.perf_counter()
    try:
        text, tin, tout = await asyncio.to_thread(_sync_generate, cleaned, model, prompt, 512)
        lat = round((time.perf_counter() - t0) * 1000, 1)
        return ProviderTestResult(
            test_id=test_id,
            provider_slug="gemini",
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
        state, cat, status_code, msg = classify_provider_error(exc, "Gemini", explicit_secret=cleaned)
        return ProviderTestResult(
            test_id=test_id,
            provider_slug="gemini",
            model_identifier=model,
            success=False,
            provider_state=state,
            error_category=cat,
            http_status=status_code,
            latency_ms=lat,
            error_message=msg,
        )
