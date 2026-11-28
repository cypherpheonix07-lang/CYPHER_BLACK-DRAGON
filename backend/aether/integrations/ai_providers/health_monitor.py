"""Cached non-polling provider health tracker and status synthesizer."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from backend.aether.integrations.ai_providers.base import (
    ErrorCategory,
    ProviderHealthSnapshot,
    ProviderState,
)


class ProviderHealthMonitor:
    """Tracks verified upstream states without triggering paid calls on UI polls."""

    def __init__(self) -> None:
        self._cache: Dict[str, ProviderHealthSnapshot] = {}

    def record(
        self,
        *,
        slug: str,
        display_name: str,
        state: ProviderState,
        configured: bool,
        key_source: str,
        masked_key: Optional[str],
        latency_ms: Optional[float] = None,
        http_status: Optional[int] = None,
        error_category: ErrorCategory = ErrorCategory.NONE,
        message: str = "",
        discovered_models_count: int = 0,
        extra: Optional[Dict[str, Any]] = None,
    ) -> ProviderHealthSnapshot:
        snap = ProviderHealthSnapshot(
            slug=slug,
            display_name=display_name,
            state=state,
            configured=configured,
            key_source=key_source,
            masked_key=masked_key,
            last_verified_at=datetime.now(timezone.utc),
            last_latency_ms=latency_ms,
            last_http_status=http_status,
            last_error_category=error_category,
            last_message=message or state.value,
            discovered_models_count=discovered_models_count,
            extra=extra or {},
        )
        self._cache[slug] = snap
        return snap

    def get(
        self,
        *,
        slug: str,
        display_name: str,
        configured: bool,
        key_source: str,
        masked_key: Optional[str],
    ) -> ProviderHealthSnapshot:
        cached = self._cache.get(slug)
        if not configured:
            # Never keep stale green status if credentials were removed
            return ProviderHealthSnapshot(
                slug=slug,
                display_name=display_name,
                state=ProviderState.NOT_CONFIGURED,
                configured=False,
                key_source="none",
                masked_key=None,
                last_verified_at=cached.last_verified_at if cached else None,
                last_message="API credential not configured.",
            )
        if cached is not None:
            return ProviderHealthSnapshot(
                **{
                    **cached.model_dump(),
                    "configured": configured,
                    "key_source": key_source,
                    "masked_key": masked_key,
                }
            )
        # Crucial honesty rule: key exists, NOT verified yet -> state is UNKNOWN (never connected!)
        return ProviderHealthSnapshot(
            slug=slug,
            display_name=display_name,
            state=ProviderState.UNKNOWN,
            configured=configured,
            key_source=key_source,
            masked_key=masked_key,
            last_verified_at=None,
            last_message="Credential present; click Validate to verify with upstream API.",
        )

    def clear(self, slug: str) -> None:
        self._cache.pop(slug, None)


health_monitor = ProviderHealthMonitor()
