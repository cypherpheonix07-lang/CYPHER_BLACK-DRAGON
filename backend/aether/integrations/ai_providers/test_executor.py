"""Test execution engine with task cancellation tracking and redacted DB history logging."""

from __future__ import annotations

import asyncio
import uuid
from typing import Any, Dict, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from backend.aether.integrations.ai_providers.api_key_validator import sanitize_error_message
from backend.aether.integrations.ai_providers.base import ProviderTestResult
from backend.aether.integrations.ai_providers.gemini_provider import run_gemini_test
from backend.aether.integrations.ai_providers.openai_provider import run_openai_test
from services.aether_core.db.models import ProviderTestRun

_RUNNING_TESTS: Dict[str, asyncio.Task[Any]] = {}


def register_running_task(run_id: str, task: asyncio.Task[Any]) -> None:
    _RUNNING_TESTS[run_id] = task


def unregister_running_task(run_id: str) -> None:
    _RUNNING_TESTS.pop(run_id, None)


def cancel_running_task(run_id: str) -> bool:
    task = _RUNNING_TESTS.get(run_id)
    if task and not task.done():
        task.cancel()
        return True
    return False


async def persist_test_run(
    db: AsyncSession,
    *,
    user_id: Optional[str],
    provider_slug: str,
    model_identifier: Optional[str],
    test_kind: str,
    prompt_preview: str,
    status: str,
    provider_state: str,
    error_category: str,
    http_status: Optional[int],
    latency_ms: float,
    tokens_in: int = 0,
    tokens_out: int = 0,
    response_preview: str = "",
    error_message: Optional[str] = None,
    run_id: Optional[str] = None,
) -> ProviderTestRun:
    """Persist strictly redacted API test history (never storing API keys)."""
    row = ProviderTestRun(
        id=run_id or str(uuid.uuid4()),
        user_id=user_id,
        provider_slug=provider_slug,
        model_identifier=model_identifier,
        test_kind=test_kind,
        prompt_preview=sanitize_error_message(prompt_preview)[:230],
        status=status,
        provider_state=provider_state,
        error_category=error_category,
        http_status=http_status,
        latency_ms=latency_ms,
        tokens_in=tokens_in,
        tokens_out=tokens_out,
        response_preview=sanitize_error_message(response_preview)[:2000],
        error_message=sanitize_error_message(error_message) if error_message else None,
    )
    db.add(row)
    await db.commit()
    return row


async def execute_provider_test(
    *,
    provider_slug: str,
    api_key: str,
    model: str,
    prompt: str,
) -> ProviderTestResult:
    """Dispatch test execution cleanly for supported providers."""
    slug = provider_slug.lower().strip()
    if slug == "openai":
        return await run_openai_test(api_key, model, prompt)
    if slug == "gemini":
        return await run_gemini_test(api_key, model, prompt)
    return ProviderTestResult(
        test_id=str(uuid.uuid4()),
        provider_slug=slug,
        model_identifier=model,
        success=False,
        provider_state="unknown",  # type: ignore[arg-type]
        error_category="unsupported_model",  # type: ignore[arg-type]
        error_message=f"Direct test execution unsupported for provider '{slug}'.",
    )


async def execute_comparison_suite(
    targets: List[Dict[str, str]],
    prompt: str,
) -> List[ProviderTestResult]:
    """Run provider comparison tests concurrently and collect verified outcomes."""
    coros = [
        execute_provider_test(
            provider_slug=t["provider_slug"],
            api_key=t["api_key"],
            model=t["model"],
            prompt=prompt,
        )
        for t in targets
    ]
    return list(await asyncio.gather(*coros))
