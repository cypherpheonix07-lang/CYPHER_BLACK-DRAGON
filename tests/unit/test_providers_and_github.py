"""Unit, security, failure-mode & FastAPI integration tests for OpenAI, Gemini, GitHub & Projects APIs."""

from __future__ import annotations

import base64
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from httpx import ASGITransport, AsyncClient

from backend.aether.integrations.ai_providers.api_key_validator import (
    check_key_format,
    mask_secret,
    sanitize_error_message,
)
from backend.aether.integrations.ai_providers.base import ErrorCategory, ProviderState
from backend.aether.integrations.ai_providers.error_classifier import classify_provider_error
from backend.aether.integrations.ai_providers.gemini_provider import (
    run_gemini_test,
    validate_gemini_key,
)
from backend.aether.integrations.ai_providers.github_provider import inspect_github_repository
from backend.aether.integrations.ai_providers.health_monitor import ProviderHealthMonitor
from backend.aether.integrations.ai_providers.openai_provider import (
    run_openai_test,
    validate_openai_key,
)
from services.aether_core.app import create_app
from services.aether_core.config import Settings
from services.aether_core.db.base import close_db


def test_secret_masking_and_sanitization() -> None:
    fake_oai = "sk-" + "proj-" + "abcdefgh1234567890"
    fake_gem = "AIza" + "SyTestFakeKey123456789012345678901"
    fake_gh = "ghp_" + "ABCDEFGHIJKLMNOPQRSTUVWXYZ1234"
    assert mask_secret("") == "(none)"
    assert mask_secret("short") == "***"
    assert mask_secret(fake_oai) == "sk-p...7890"

    dirty = (
        "Failed request Authorization: Bearer secret_token_12345 "
        f"with key={fake_gem} "
        f"and openai {'sk-' + 'proj-' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234'} and {fake_gh}"
    )
    clean = sanitize_error_message(dirty)
    assert "secret_token_12345" not in clean
    assert "TestFakeKey" not in clean
    assert "ABCDEFGHIJKLMNOPQRSTUVWXYZ1234" not in clean
    assert "[REDACTED_SECRET]" in clean


def test_key_format_disclaimer_and_error_classification() -> None:
    ok_oai, msg_oai = check_key_format("openai", "sk-" + "proj-" + "mockformatcheck1234567890")
    assert ok_oai is True
    assert "still required" in msg_oai.lower()

    bad_gem, _ = check_key_format("gemini", "not-a-google-key")
    assert bad_gem is False

    class FakeHttpError(Exception):
        def __init__(self, status_code: int, message: str):
            super().__init__(message)
            self.status_code = status_code

    s, c, code, _ = classify_provider_error(
        FakeHttpError(401, "Invalid API key " + "sk-" + "proj-" + "abcdefghijklm123456"), "OpenAI"
    )
    assert s == ProviderState.AUTHENTICATION_FAILED
    assert c == ErrorCategory.AUTHENTICATION_FAILED
    assert code == 401

    s, c, _, _ = classify_provider_error(FakeHttpError(403, "Forbidden resource"), "Gemini")
    assert s == ProviderState.AUTHENTICATION_FAILED
    assert c == ErrorCategory.PERMISSION_DENIED

    s, c, _, _ = classify_provider_error(FakeHttpError(404, "model_not_found: gpt-99"), "OpenAI")
    assert c == ErrorCategory.UNSUPPORTED_MODEL

    s, c, _, _ = classify_provider_error(FakeHttpError(429, "Rate limit reached"), "OpenAI")
    assert s == ProviderState.RATE_LIMITED
    assert c == ErrorCategory.RATE_LIMITED

    s, c, _, _ = classify_provider_error(FakeHttpError(429, "You exceeded your current quota / billing"), "OpenAI")
    assert s == ProviderState.QUOTA_EXHAUSTED
    assert c == ErrorCategory.QUOTA_EXHAUSTED

    s, c, _, _ = classify_provider_error(httpx.ReadTimeout("timeout"), "Gemini")
    assert s == ProviderState.DISCONNECTED
    assert c == ErrorCategory.NETWORK_TIMEOUT

    s, c, _, _ = classify_provider_error(json.JSONDecodeError("bad", "x", 0), "OpenAI")
    assert c == ErrorCategory.MALFORMED_RESPONSE


def test_health_monitor_honesty() -> None:
    mon = ProviderHealthMonitor()
    unconf = mon.get(slug="openai", display_name="OpenAI", configured=False, key_source="none", masked_key=None)
    assert unconf.state == ProviderState.NOT_CONFIGURED

    # Key configured without verification MUST report UNKNOWN, never CONNECTED
    unverified = mon.get(slug="openai", display_name="OpenAI", configured=True, key_source="env", masked_key="sk-p...1234")
    assert unverified.state == ProviderState.UNKNOWN

    mon.record(
        slug="openai",
        display_name="OpenAI",
        state=ProviderState.CONNECTED,
        configured=True,
        key_source="env",
        masked_key="sk-p...1234",
        latency_ms=112.4,
        http_status=200,
    )
    verified = mon.get(slug="openai", display_name="OpenAI", configured=True, key_source="env", masked_key="sk-p...1234")
    assert verified.state == ProviderState.CONNECTED
    assert verified.last_verified_at is not None


@pytest.mark.asyncio
async def test_openai_and_gemini_adapters_mocked() -> None:
    fake_models_page = SimpleNamespace(data=[SimpleNamespace(id="gpt-4o-mini"), SimpleNamespace(id="text-embedding-3-small")])
    fake_completion = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content="OK"))],
        usage=SimpleNamespace(prompt_tokens=6, completion_tokens=2),
    )

    fake_oai_key = "sk-" + "proj-" + "mockopenaivalidkey123456789"
    with patch("backend.aether.integrations.ai_providers.openai_provider.AsyncOpenAI") as mock_oai:
        inst = mock_oai.return_value
        inst.models.list = AsyncMock(return_value=fake_models_page)
        inst.chat.completions.create = AsyncMock(return_value=fake_completion)

        val = await validate_openai_key(fake_oai_key)
        assert val.valid is True
        assert val.provider_state == ProviderState.CONNECTED
        assert val.tested_model == "gpt-4o-mini"
        assert val.discovered_models_count == 1
        assert val.tokens_in == 6

        gen = await run_openai_test(fake_oai_key, "gpt-4o-mini", "Ping")
        assert gen.success is True
        assert gen.response_text == "OK"

    fake_gem_models = [SimpleNamespace(name="models/gemini-2.5-flash", display_name="Gemini 2.5 Flash", supported_actions=["generateContent"])]
    fake_gem_resp = SimpleNamespace(
        text="OK",
        usage_metadata=SimpleNamespace(prompt_token_count=4, candidates_token_count=3),
    )
    fake_gem_key = "AIza" + "SyFakeValidMockGeminiKey123456789012"
    with patch("backend.aether.integrations.ai_providers.gemini_provider.genai.Client") as mock_gem:
        g_inst = mock_gem.return_value
        g_inst.models.list = MagicMock(return_value=fake_gem_models)
        g_inst.models.generate_content = MagicMock(return_value=fake_gem_resp)

        gval = await validate_gemini_key(fake_gem_key)
        assert gval.valid is True
        assert gval.provider_state == ProviderState.CONNECTED
        assert gval.tested_model == "gemini-2.5-flash"
        assert gval.tokens_out == 3

        ggen = await run_gemini_test(fake_gem_key, "gemini-2.5-flash", "Ping")
        assert ggen.success is True
        assert ggen.tokens_in == 4


@pytest.mark.asyncio
async def test_github_inspector_and_validation_rejects_bad_slug() -> None:
    with pytest.raises(ValueError):
        await inspect_github_repository(owner="../etc", repo="passwd")

    readme_b64 = base64.b64encode(b"# Sample Repo\nFastAPI + OpenAI").decode("ascii")
    pkg_b64 = base64.b64encode(json.dumps({"dependencies": {"react": "^19.0.0"}}).encode("utf-8")).decode("ascii")

    def fake_handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == "/repos/acme/demo":
            return httpx.Response(
                200,
                json={
                    "full_name": "acme/demo",
                    "description": "Demo repo",
                    "html_url": "https://github.com/acme/demo",
                    "language": "TypeScript",
                    "stargazers_count": 42,
                    "forks_count": 5,
                    "open_issues_count": 1,
                    "default_branch": "main",
                    "topics": ["ai"],
                    "license": {"spdx_id": "MIT"},
                },
            )
        if path.endswith("/readme"):
            return httpx.Response(200, json={"content": readme_b64})
        if path.endswith("/contents"):
            return httpx.Response(
                200,
                json=[{"name": "package.json", "type": "file", "size": 50}, {"name": "tests", "type": "dir", "size": 0}],
            )
        if path.endswith("/contents/package.json"):
            return httpx.Response(200, json={"content": pkg_b64})
        if path.endswith("/contents/.github/workflows"):
            return httpx.Response(200, json=[{"name": "ci.yml"}])
        if path.endswith("/commits"):
            return httpx.Response(200, json=[{"sha": "abcdef1234", "commit": {"message": "init", "committer": {"date": "2026-11-01T00:00:00Z"}}}])
        return httpx.Response(404)

    transport = httpx.MockTransport(fake_handler)
    real_async_client = httpx.AsyncClient
    with patch("backend.aether.integrations.ai_providers.github_provider.httpx.AsyncClient", lambda **kw: real_async_client(transport=transport)):
        detail = await inspect_github_repository(owner="acme", repo="demo")
        assert detail["full_name"] == "acme/demo"
        assert detail["assessment"]["license_compatible"] is True
        assert "ci.yml" in detail["workflows"]
        assert "react" in detail["dependencies"]["package.json"]


@pytest.mark.asyncio
async def test_providers_github_and_projects_api_endpoints(tmp_path: Path) -> None:
    db_file = tmp_path / "providers_api.db"
    cfg = Settings(
        AETHER_ENV="test",
        AETHER_JWT_SECRET="provider-test-jwt-secret-key-32-bytes",
        AETHER_MASTER_KEY="dGVzdC1tYXN0ZXIta2V5LTMyLWJ5dGVzLWxvbmctYWFh",
        AETHER_COMPANION_SECRET="provider-companion-secret-32-bytes",
        DATABASE_URL=f"sqlite+aiosqlite:///{db_file.as_posix()}",
    )
    await close_db()
    app = create_app(cfg)

    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            # Must enforce authentication
            unauth = await client.get("/api/v1/providers/health")
            assert unauth.status_code == 401

            reg = await client.post(
                "/api/v1/auth/register",
                json={"email": "api@aether.local", "username": "apiop", "password": "ApiOperatorPassword99!"},
            )
            token = reg.json()["access_token"]
            hdr = {"Authorization": f"Bearer {token}"}

            with patch(
                "services.aether_core.api.providers_router.validate_openai_key",
                AsyncMock(
                    return_value=MagicMock(
                        valid=True,
                        provider_state=ProviderState.CONNECTED,
                        error_category=ErrorCategory.NONE,
                        http_status=200,
                        latency_ms=42.0,
                        tested_model="gpt-4o-mini",
                        discovered_models_count=5,
                        tokens_in=4,
                        tokens_out=2,
                        response_preview="OK",
                        message="Authenticated",
                        model_dump=lambda mode=None: {
                            "valid": True,
                            "provider_slug": "openai",
                            "provider_state": "connected",
                            "error_category": "none",
                            "http_status": 200,
                            "latency_ms": 42.0,
                            "tested_model": "gpt-4o-mini",
                            "discovered_models_count": 5,
                            "message": "Authenticated",
                        },
                    )
                ),
            ):
                val_res = await client.post(
                    "/api/v1/providers/openai/validate",
                    headers=hdr,
                    json={"api_key": "sk-" + "proj-" + "fakevalidated1234567890", "persist": True},
                )
                assert val_res.status_code == 200
                assert val_res.json()["valid"] is True

            hist = await client.get("/api/v1/providers/test-history", headers=hdr)
            assert hist.status_code == 200
            assert hist.json()["summary"]["total"] == 1
            assert "sk-proj-" not in json.dumps(hist.json())

            del_cred = await client.delete("/api/v1/providers/openai/credential", headers=hdr)
            assert del_cred.status_code == 200

            proj = await client.post(
                "/api/v1/projects",
                headers=hdr,
                json={"name": "HUD Telemetry Engine", "description": "Reactor UI", "status": "active", "progress_pct": 80},
            )
            assert proj.status_code == 200
            plist = await client.get("/api/v1/projects", headers=hdr)
            assert len(plist.json()["projects"]) == 1

    await close_db()
