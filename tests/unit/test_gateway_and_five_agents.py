"""Unit tests for unified ModelGateway, sensitive fallback policy, and 5-agent routing."""

from __future__ import annotations

from pathlib import Path

import pytest

from services.aether_core.ai.gateway import (
    classify_gateway_error,
    dispatch_with_gateway,
    gateway_metrics,
)
from services.aether_core.ai.orchestrator import select_agent_for_prompt
from services.aether_core.config import Settings, get_settings
from services.aether_core.db.base import close_db


def test_five_specialist_agent_routing() -> None:
    assert select_agent_for_prompt("Summarize my research report on AI", None) == "research_agent"
    assert select_agent_for_prompt("Inspect python bug in repo", None) == "coding_agent"
    assert select_agent_for_prompt("Check cpu and system status health", None) == "system_agent"
    assert select_agent_for_prompt("Check security sentinel audit logs", None) == "security_agent"
    assert select_agent_for_prompt("Good morning, what can you do?", None) == "personal_assistant"


def test_gateway_error_classification() -> None:
    assert classify_gateway_error("401 Unauthorized invalid_api_key") == "AUTHENTICATION FAILED"
    assert classify_gateway_error("429 RESOURCE_EXHAUSTED quota") == "RATE LIMITED"
    assert classify_gateway_error("Request timed out after 10s") == "TIMEOUT"
    assert classify_gateway_error("Connection refused") == "DISCONNECTED"


@pytest.mark.asyncio
async def test_gateway_blocks_cross_provider_fallback_for_sensitive_data(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fail_openai(**kwargs):  # type: ignore[no-untyped-def]
        raise RuntimeError("429 rate limit")

    gemini_called = False

    async def spy_gemini(**kwargs):  # type: ignore[no-untyped-def]
        nonlocal gemini_called
        gemini_called = True
        raise RuntimeError("Should not be called")

    monkeypatch.setattr("services.aether_core.ai.gateway.call_openai", fail_openai)
    monkeypatch.setattr("services.aether_core.ai.gateway.call_gemini", spy_gemini)

    async def fake_key(_slug: str) -> str:
        return "configured-in-test"

    resp, errors = await dispatch_with_gateway(
        candidates=[("openai", "gpt-5.2"), ("gemini", "gemini-3-flash-preview"), ("local_offline", "aether-offline-v1")],
        resolve_key=fake_key,
        settings=get_settings(),
        system_prompt="test",
        history_msgs=[{"role": "user", "content": "Inspect .env secret policy"}],
        fallback_enabled=True,
        requested_model="auto",
        sensitive_project_data=True,
        allow_cross_provider_sensitive_fallback=False,
        offline_context={
            "prompt": "Inspect .env secret policy",
            "agent_name": "Security Agent",
            "telemetry": {"cpu": {"percent": 12.0}, "memory": {"percent": 40.0}},
            "memory_snippets": [],
            "intent_summary": "security_check",
            "online_devices_count": 0,
            "security_status": "SECURE",
        },
    )
    assert gemini_called is False
    assert resp.provider_slug == "local_offline"
    assert any("skipped cross-provider fallback" in e for e in errors)
    snap = gateway_metrics.snapshot()
    assert snap["measured"] is True
    assert snap["totals"]["requests"] >= 1


@pytest.mark.asyncio
async def test_cognitive_os_rollup_endpoints(tmp_path: Path) -> None:
    from httpx import ASGITransport, AsyncClient
    from services.aether_core.app import create_app

    cfg = Settings(
        AETHER_ENV="test",
        AETHER_JWT_SECRET="os-rollup-test-jwt-secret-key-32b",
        AETHER_MASTER_KEY="dGVzdC1tYXN0ZXIta2V5LTMyLWJ5dGVzLWxvbmctYWFh",
        AETHER_COMPANION_SECRET="os-rollup-companion-secret-32b",
        DATABASE_URL=f"sqlite+aiosqlite:///{(tmp_path / 'os.db').as_posix()}",
    )
    await close_db()
    app = create_app(cfg)
    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            reg = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": "os_rollup@aether.local",
                    "username": "osrollup",
                    "password": "StrongPass!99Operator",
                    "display_name": "OS Tester",
                },
            )
            assert reg.status_code == 200
            headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

            ov = await client.get("/api/v1/ai/overview", headers=headers)
            assert ov.status_code == 200
            assert "fleet" in ov.json() and "spend" in ov.json()

            usage = await client.get("/api/v1/ai/usage/summary", headers=headers)
            assert usage.status_code == 200
            u_data = usage.json()
            assert len(u_data["daily_14d"]) == 14
            assert u_data["external_quota_limits"]["status"] == "unavailable"

            b_res = await client.put(
                "/api/v1/settings/budget",
                json={"monthly_limit_usd": 200.0, "alert_threshold_pct": 85},
                headers=headers,
            )
            assert b_res.status_code == 200 and b_res.json()["monthly_limit_usd"] == 200.0

            app_sum = await client.get("/api/v1/ai/approvals/summary", headers=headers)
            assert app_sum.status_code == 200
            assert len(app_sum.json()["decisions_by_hour"]) == 24

            rules_res = await client.put(
                "/api/v1/ai/approvals/rules",
                json={"rules": [{"id": "r1", "label": "Read only browse", "scope": "read_only", "enabled": True}]},
                headers=headers,
            )
            assert rules_res.status_code == 200 and len(rules_res.json()["rules"]) == 1
    await close_db()
