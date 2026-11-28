"""Structured HTTP/SDK exception classification for OpenAI, Gemini, and GitHub adapters."""

from __future__ import annotations

import asyncio
import json
from typing import Optional, Tuple

import httpx

from backend.aether.integrations.ai_providers.api_key_validator import sanitize_error_message
from backend.aether.integrations.ai_providers.base import ErrorCategory, ProviderState


def classify_provider_error(
    exc: Exception,
    provider_slug: str,
    explicit_secret: Optional[str] = None,
) -> Tuple[ProviderState, ErrorCategory, Optional[int], str]:
    """Classify any provider SDK or HTTP error into canonical state, category, status, and safe message."""
    if isinstance(exc, asyncio.CancelledError):
        return ProviderState.UNKNOWN, ErrorCategory.CANCELLED, None, "Test execution cancelled by operator."

    status_code: Optional[int] = getattr(exc, "status_code", None)
    if status_code is None:
        resp = getattr(exc, "response", None)
        status_code = getattr(resp, "status_code", None)
    if status_code is None:
        status_code = getattr(exc, "code", None)
        if not isinstance(status_code, int):
            status_code = None

    raw_msg = str(exc)
    low = raw_msg.lower()

    if isinstance(exc, (httpx.TimeoutException, TimeoutError)) or "timed out" in low or "timeout" in low:
        return (
            ProviderState.DISCONNECTED,
            ErrorCategory.NETWORK_TIMEOUT,
            status_code or 504,
            sanitize_error_message(f"{provider_slug} request timed out: {raw_msg}", explicit_secret),
        )

    if isinstance(exc, httpx.ConnectError) or "connection error" in low or "name resolution" in low:
        return (
            ProviderState.DISCONNECTED,
            ErrorCategory.NETWORK_TIMEOUT,
            status_code,
            sanitize_error_message(f"Network unreachable reaching {provider_slug}: {raw_msg}", explicit_secret),
        )

    if isinstance(exc, json.JSONDecodeError) or "malformed" in low:
        return (
            ProviderState.DISCONNECTED,
            ErrorCategory.MALFORMED_RESPONSE,
            status_code,
            sanitize_error_message(f"{provider_slug} returned a malformed payload.", explicit_secret),
        )

    if status_code == 401 or "invalid_api_key" in low or "incorrect api key" in low or "api key not valid" in low or "unauthorized" in low:
        return (
            ProviderState.AUTHENTICATION_FAILED,
            ErrorCategory.AUTHENTICATION_FAILED,
            status_code or 401,
            sanitize_error_message(f"{provider_slug} rejected credential (authentication failed).", explicit_secret),
        )

    if status_code == 403 or "permission" in low or "forbidden" in low:
        return (
            ProviderState.AUTHENTICATION_FAILED,
            ErrorCategory.PERMISSION_DENIED,
            status_code or 403,
            sanitize_error_message(f"{provider_slug} denied permission for requested resource or model.", explicit_secret),
        )

    if status_code == 404 or "not found" in low or "not supported for generatecontent" in low or "model_not_found" in low:
        return (
            ProviderState.CONNECTED,
            ErrorCategory.UNSUPPORTED_MODEL,
            status_code or 404,
            sanitize_error_message(f"Requested model is unavailable or unsupported on {provider_slug}: {raw_msg}", explicit_secret),
        )

    if status_code == 429 or "429" in low or "rate limit" in low or "resource_exhausted" in low or "insufficient_quota" in low:
        if any(k in low for k in ("insufficient_quota", "quota", "billing", "exceeded your current quota")):
            return (
                ProviderState.QUOTA_EXHAUSTED,
                ErrorCategory.QUOTA_EXHAUSTED,
                429,
                sanitize_error_message(f"{provider_slug} quota or billing limit exhausted.", explicit_secret),
            )
        return (
            ProviderState.RATE_LIMITED,
            ErrorCategory.RATE_LIMITED,
            429,
            sanitize_error_message(f"{provider_slug} rate limit reached. Retry after backoff.", explicit_secret),
        )

    if status_code and status_code >= 500:
        return (
            ProviderState.DISCONNECTED,
            ErrorCategory.UPSTREAM_ERROR,
            status_code,
            sanitize_error_message(f"{provider_slug} upstream server error (HTTP {status_code}).", explicit_secret),
        )

    return (
        ProviderState.UNKNOWN,
        ErrorCategory.UPSTREAM_ERROR,
        status_code,
        sanitize_error_message(f"{provider_slug} error: {raw_msg}", explicit_secret),
    )
