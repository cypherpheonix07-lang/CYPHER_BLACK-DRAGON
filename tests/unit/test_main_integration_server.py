"""Unit tests for the standalone backend/integration_server.py API integration test server."""

from __future__ import annotations

import json
import httpx
import pytest
from fastapi.testclient import TestClient

import backend.integration_server as integration_main


def test_health_and_config_status_never_leak_secrets(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_openai = "sk-test-secret-openai-99999"
    fake_gemini = "AIzaSySecretGeminiValue99999"
    fake_github = "ghp_" + "SecretGitHubToken99999"

    monkeypatch.setattr(integration_main, "OPENAI_API_KEY", fake_openai)
    monkeypatch.setattr(integration_main, "GEMINI_API_KEY", fake_gemini)
    monkeypatch.setattr(integration_main, "GITHUB_TOKEN", fake_github)

    client = TestClient(integration_main.app)
    health_resp = client.get("/health")
    assert health_resp.status_code == 200
    assert health_resp.json()["status"] == "ok"

    cfg_resp = client.get("/config/status")
    assert cfg_resp.status_code == 200
    body = cfg_resp.json()
    assert body["openai_configured"] is True
    assert body["gemini_configured"] is True
    assert body["github_configured"] is True
    raw = json.dumps(body)
    assert fake_openai not in raw
    assert fake_gemini not in raw
    assert fake_github not in raw


def test_not_configured_classification_when_keys_missing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(integration_main, "OPENAI_API_KEY", "")
    monkeypatch.setattr(integration_main, "GEMINI_API_KEY", "replace_with_your_gemini_key")
    monkeypatch.setattr(integration_main, "GITHUB_TOKEN", "")

    client = TestClient(integration_main.app)
    res = client.get("/test/all")
    assert res.status_code == 200
    data = res.json()
    assert data["results"]["openai"]["result"] == "NOT_CONFIGURED"
    assert data["results"]["gemini"]["result"] == "NOT_CONFIGURED"
    assert data["results"]["github"]["result"] == "NOT_CONFIGURED"
    assert data["summary"]["authenticated"] == 0


def test_authenticated_and_error_classifications_with_mock_transport(monkeypatch: pytest.MonkeyPatch) -> None:
    secret_oa = "sk-mock-secret-openai-123456"
    secret_gm = "AIzaSyMockGeminiSecret123456"
    secret_gh = "ghp_" + "MockGitHubSecret123456"
    monkeypatch.setattr(integration_main, "OPENAI_API_KEY", secret_oa)
    monkeypatch.setattr(integration_main, "GEMINI_API_KEY", secret_gm)
    monkeypatch.setattr(integration_main, "GITHUB_TOKEN", secret_gh)
    monkeypatch.setattr(integration_main, "OPENAI_TEST_MODEL", "gpt-5.5")
    monkeypatch.setattr(integration_main, "GEMINI_TEST_MODEL", "gemini-2.5-flash")

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url.startswith("https://api.openai.com/v1/models"):
            return httpx.Response(200, json={"data": [{"id": "gpt-4o-mini"}, {"id": "gpt-5.5"}]})
        if url.startswith("https://generativelanguage.googleapis.com/v1beta/models") and request.method == "GET":
            return httpx.Response(200, json={"models": [{"name": "models/gemini-2.5-flash"}]})
        if url == "https://api.github.com/user":
            return httpx.Response(200, headers={"X-RateLimit-Remaining": "4999"}, json={"login": "octocat"})
        if url == "https://api.openai.com/v1/chat/completions":
            return httpx.Response(
                200,
                json={
                    "choices": [{"message": {"content": "FastAPI is fast."}}],
                    "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15},
                },
            )
        if url.endswith(":generateContent"):
            return httpx.Response(429, json={"error": {"message": f"Quota exceeded for {secret_gm}"}})
        return httpx.Response(404, json={"error": {"message": "Not found"}})

    mock_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    monkeypatch.setattr(integration_main, "_get_client", lambda: mock_client)

    client = TestClient(integration_main.app)
    all_res = client.get("/test/all").json()
    assert all_res["summary"]["authenticated"] == 3
    assert all_res["results"]["openai"]["configured_model_available"] is True
    assert all_res["results"]["gemini"]["configured_model_available"] is True
    assert all_res["results"]["github"]["username"] == "octocat"

    gen_oa = client.post("/test/openai/generate", json={"prompt": "hi"}).json()
    assert gen_oa["result"] == "AUTHENTICATED"
    assert gen_oa["output_text"] == "FastAPI is fast."

    gen_gm = client.post("/test/gemini/generate", json={"prompt": "hi"}).json()
    assert gen_gm["result"] == "RATE_LIMIT_OR_QUOTA_EXCEEDED"
    assert secret_gm not in gen_gm["message"]
    assert "[REDACTED]" in gen_gm["message"]


def test_http_status_and_network_error_classifications() -> None:
    assert integration_main._classify_http_status(401, "Invalid token") == "INVALID_OR_REVOKED_CREDENTIAL"
    assert integration_main._classify_http_status(403, "Forbidden scope") == "PERMISSION_DENIED"
    assert integration_main._classify_http_status(404, "Model not found") == "ENDPOINT_OR_MODEL_NOT_FOUND"
    assert integration_main._classify_http_status(429, "Too many requests") == "RATE_LIMIT_OR_QUOTA_EXCEEDED"
