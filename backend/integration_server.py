"""AETHER / AI COMMAND CENTRE — PYTHON API INTEGRATION TEST SERVER

Tests:
    - OpenAI API authentication and model discovery
    - Google Gemini API authentication and model discovery
    - GitHub token authentication
    - Optional OpenAI and Gemini text-generation requests
    - Backend health and configuration status

SECURITY:
    - API keys are loaded from environment variables / .env.
    - API keys are never returned by an endpoint.
    - API keys are never printed to the console.
    - Bind to 127.0.0.1 for local development.
"""

from __future__ import annotations

import asyncio
import os
import time
from contextlib import asynccontextmanager
from typing import Any

import httpx
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Load local environment variables without overriding explicit process env vars.
load_dotenv(override=False)

# ---------------------------------------------------------
# CONFIGURATION
# ---------------------------------------------------------
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN", "").strip()

OPENAI_TEST_MODEL = os.getenv("OPENAI_TEST_MODEL", "gpt-5.5").strip() or "gpt-5.5"
GEMINI_TEST_MODEL = os.getenv("GEMINI_TEST_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
APP_ENV = os.getenv("APP_ENV", "development").strip() or "development"

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,"
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:8420,http://127.0.0.1:8420",
    ).split(",")
    if origin.strip()
]

REQUEST_TIMEOUT = httpx.Timeout(20.0, connect=10.0)
OPENAI_BASE_URL = "https://api.openai.com/v1"
GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta"
GITHUB_BASE_URL = "https://api.github.com"

_PLACEHOLDER_PREFIXES = ("YOUR_", "replace_with_your_")


class GenerateRequest(BaseModel):
    prompt: str = Field(
        default="Explain Python FastAPI in three short sentences.",
        min_length=1,
        max_length=4000,
    )
    model: str | None = Field(default=None, max_length=120)


def _is_configured(secret: str) -> bool:
    if not secret:
        return False
    return not secret.startswith(_PLACEHOLDER_PREFIXES)


def _sanitize_text(text: str, *secrets: str) -> str:
    cleaned = text
    for secret in secrets:
        if secret and len(secret) >= 6:
            cleaned = cleaned.replace(secret, "[REDACTED]")
    return cleaned


def _classify_http_status(status_code: int, body_text: str = "") -> str:
    lower = body_text.lower()
    if status_code == 200:
        return "AUTHENTICATED"
    if status_code == 401:
        return "INVALID_OR_REVOKED_CREDENTIAL"
    if status_code == 400 and ("api_key_invalid" in lower or "api key not valid" in lower):
        return "INVALID_OR_REVOKED_CREDENTIAL"
    if status_code == 403:
        if "api_key_invalid" in lower or "invalid" in lower:
            return "INVALID_OR_REVOKED_CREDENTIAL"
        if "rate limit" in lower or "quota" in lower:
            return "RATE_LIMIT_OR_QUOTA_EXCEEDED"
        return "PERMISSION_DENIED"
    if status_code == 404:
        return "ENDPOINT_OR_MODEL_NOT_FOUND"
    if status_code == 429:
        return "RATE_LIMIT_OR_QUOTA_EXCEEDED"
    if "quota" in lower or "insufficient_quota" in lower or "rate limit" in lower:
        return "RATE_LIMIT_OR_QUOTA_EXCEEDED"
    if "model" in lower and ("not found" in lower or "does not exist" in lower):
        return "ENDPOINT_OR_MODEL_NOT_FOUND"
    return "UPSTREAM_ERROR"


def _extract_error_detail(resp: httpx.Response, *secrets: str) -> str:
    try:
        data = resp.json()
        if isinstance(data, dict):
            err = data.get("error")
            if isinstance(err, dict) and err.get("message"):
                return _sanitize_text(str(err["message"]), *secrets)[:240]
            if data.get("message"):
                return _sanitize_text(str(data["message"]), *secrets)[:240]
    except Exception:
        pass
    return _sanitize_text((resp.text or f"HTTP {resp.status_code}").strip(), *secrets)[:240]


@asynccontextmanager
async def lifespan(application: FastAPI):
    application.state.http = httpx.AsyncClient(timeout=REQUEST_TIMEOUT)
    try:
        yield
    finally:
        await application.state.http.aclose()


app = FastAPI(
    title="AETHER API Integration Test Server",
    description="Local-first authentication, model discovery, latency, and generation checks for OpenAI, Gemini, and GitHub.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


def _get_client() -> httpx.AsyncClient:
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None
    client = getattr(app.state, "http", None)
    client_loop = getattr(app.state, "http_loop", None)
    if client is None or getattr(client, "is_closed", False) or (loop is not None and client_loop is not loop):
        client = httpx.AsyncClient(timeout=REQUEST_TIMEOUT)
        app.state.http = client
        app.state.http_loop = loop
    return client


def _probe_result(
    provider: str,
    result: str,
    *,
    configured: bool,
    http_status: int | None,
    latency_ms: float,
    message: str,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "provider": provider,
        "result": result,
        "configured": configured,
        "http_status": http_status,
        "latency_ms": latency_ms,
        "message": message,
    }
    if extra:
        payload.update(extra)
    return payload


def _generate_result(
    provider: str,
    model: str,
    result: str,
    *,
    http_status: int | None,
    latency_ms: float,
    message: str,
    output_text: str = "",
    usage: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "provider": provider,
        "model": model,
        "result": result,
        "http_status": http_status,
        "latency_ms": latency_ms,
        "output_text": output_text,
        "usage": usage or {},
        "message": message,
    }


async def _probe_openai() -> dict[str, Any]:
    base_extra = {
        "configured_model": OPENAI_TEST_MODEL,
        "configured_model_available": False,
        "models_count": 0,
        "sample_models": [],
    }
    if not _is_configured(OPENAI_API_KEY):
        return _probe_result(
            "openai",
            "NOT_CONFIGURED",
            configured=False,
            http_status=None,
            latency_ms=0.0,
            message="OPENAI_API_KEY is not configured in the server environment.",
            extra=base_extra,
        )

    client = _get_client()
    t0 = time.perf_counter()
    try:
        resp = await client.get(
            f"{OPENAI_BASE_URL}/models",
            headers={"Authorization": f"Bearer {OPENAI_API_KEY}"},
        )
        latency_ms = round((time.perf_counter() - t0) * 1000, 1)

        if resp.status_code == 200:
            payload = resp.json()
            ids = sorted(
                {
                    str(item.get("id", "")).strip()
                    for item in (payload.get("data") or [])
                    if isinstance(item, dict) and item.get("id")
                }
            )
            return _probe_result(
                "openai",
                "AUTHENTICATED",
                configured=True,
                http_status=200,
                latency_ms=latency_ms,
                message=f"Authenticated with OpenAI ({len(ids)} models discovered).",
                extra={
                    "configured_model": OPENAI_TEST_MODEL,
                    "configured_model_available": OPENAI_TEST_MODEL in ids,
                    "models_count": len(ids),
                    "sample_models": ids[:25],
                },
            )

        detail = _extract_error_detail(resp, OPENAI_API_KEY)
        return _probe_result(
            "openai",
            _classify_http_status(resp.status_code, detail),
            configured=True,
            http_status=resp.status_code,
            latency_ms=latency_ms,
            message=detail,
            extra=base_extra,
        )
    except httpx.TimeoutException:
        return _probe_result(
            "openai",
            "TIMEOUT",
            configured=True,
            http_status=None,
            latency_ms=round((time.perf_counter() - t0) * 1000, 1),
            message="OpenAI request timed out.",
            extra=base_extra,
        )
    except httpx.RequestError as exc:
        return _probe_result(
            "openai",
            "NETWORK_ERROR",
            configured=True,
            http_status=None,
            latency_ms=round((time.perf_counter() - t0) * 1000, 1),
            message=_sanitize_text(f"Network error contacting OpenAI: {exc}", OPENAI_API_KEY)[:220],
            extra=base_extra,
        )


async def _probe_gemini() -> dict[str, Any]:
    target = GEMINI_TEST_MODEL.removeprefix("models/").strip()
    base_extra = {
        "configured_model": target,
        "configured_model_available": False,
        "models_count": 0,
        "sample_models": [],
    }
    if not _is_configured(GEMINI_API_KEY):
        return _probe_result(
            "gemini",
            "NOT_CONFIGURED",
            configured=False,
            http_status=None,
            latency_ms=0.0,
            message="GEMINI_API_KEY is not configured in the server environment.",
            extra=base_extra,
        )

    client = _get_client()
    t0 = time.perf_counter()
    try:
        resp = await client.get(
            f"{GEMINI_BASE_URL}/models",
            headers={"x-goog-api-key": GEMINI_API_KEY},
        )
        latency_ms = round((time.perf_counter() - t0) * 1000, 1)

        if resp.status_code == 200:
            payload = resp.json()
            ids = sorted(
                {
                    str(item.get("name", "")).removeprefix("models/").strip()
                    for item in (payload.get("models") or [])
                    if isinstance(item, dict) and item.get("name")
                }
            )
            return _probe_result(
                "gemini",
                "AUTHENTICATED",
                configured=True,
                http_status=200,
                latency_ms=latency_ms,
                message=f"Authenticated with Google Gemini ({len(ids)} models discovered).",
                extra={
                    "configured_model": target,
                    "configured_model_available": target in ids,
                    "models_count": len(ids),
                    "sample_models": ids[:25],
                },
            )

        detail = _extract_error_detail(resp, GEMINI_API_KEY)
        return _probe_result(
            "gemini",
            _classify_http_status(resp.status_code, detail),
            configured=True,
            http_status=resp.status_code,
            latency_ms=latency_ms,
            message=detail,
            extra=base_extra,
        )
    except httpx.TimeoutException:
        return _probe_result(
            "gemini",
            "TIMEOUT",
            configured=True,
            http_status=None,
            latency_ms=round((time.perf_counter() - t0) * 1000, 1),
            message="Google Gemini request timed out.",
            extra=base_extra,
        )
    except httpx.RequestError as exc:
        return _probe_result(
            "gemini",
            "NETWORK_ERROR",
            configured=True,
            http_status=None,
            latency_ms=round((time.perf_counter() - t0) * 1000, 1),
            message=_sanitize_text(f"Network error contacting Gemini: {exc}", GEMINI_API_KEY)[:220],
            extra=base_extra,
        )


async def _probe_github() -> dict[str, Any]:
    base_extra = {"username": None, "rate_limit_remaining": None}
    if not _is_configured(GITHUB_TOKEN):
        return _probe_result(
            "github",
            "NOT_CONFIGURED",
            configured=False,
            http_status=None,
            latency_ms=0.0,
            message="GITHUB_TOKEN is not configured in the server environment.",
            extra=base_extra,
        )

    client = _get_client()
    t0 = time.perf_counter()
    try:
        resp = await client.get(
            f"{GITHUB_BASE_URL}/user",
            headers={
                "Authorization": f"Bearer {GITHUB_TOKEN}",
                "Accept": "application/vnd.github+json",
                "User-Agent": "AETHER-API-Integration-Server/1.0",
                "X-GitHub-Api-Version": "2022-11-28",
            },
        )
        latency_ms = round((time.perf_counter() - t0) * 1000, 1)
        remaining_raw = resp.headers.get("X-RateLimit-Remaining")
        remaining = int(remaining_raw) if remaining_raw and remaining_raw.isdigit() else None

        if resp.status_code == 200:
            data = resp.json()
            login = str(data.get("login") or "").strip() or None
            return _probe_result(
                "github",
                "AUTHENTICATED",
                configured=True,
                http_status=200,
                latency_ms=latency_ms,
                message=f"Authenticated with GitHub as {login or 'verified user'}.",
                extra={"username": login, "rate_limit_remaining": remaining},
            )

        detail = _extract_error_detail(resp, GITHUB_TOKEN)
        return _probe_result(
            "github",
            _classify_http_status(resp.status_code, detail),
            configured=True,
            http_status=resp.status_code,
            latency_ms=latency_ms,
            message=detail,
            extra={"username": None, "rate_limit_remaining": remaining},
        )
    except httpx.TimeoutException:
        return _probe_result(
            "github",
            "TIMEOUT",
            configured=True,
            http_status=None,
            latency_ms=round((time.perf_counter() - t0) * 1000, 1),
            message="GitHub API request timed out.",
            extra=base_extra,
        )
    except httpx.RequestError as exc:
        return _probe_result(
            "github",
            "NETWORK_ERROR",
            configured=True,
            http_status=None,
            latency_ms=round((time.perf_counter() - t0) * 1000, 1),
            message=_sanitize_text(f"Network error contacting GitHub: {exc}", GITHUB_TOKEN)[:220],
            extra=base_extra,
        )


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "aether-api-integration-test-server",
        "app_env": APP_ENV,
        "timestamp": int(time.time()),
    }


@app.get("/config/status")
async def config_status() -> dict[str, Any]:
    """Return boolean configuration readiness only; never return secrets."""
    return {
        "app_env": APP_ENV,
        "openai_configured": _is_configured(OPENAI_API_KEY),
        "gemini_configured": _is_configured(GEMINI_API_KEY),
        "github_configured": _is_configured(GITHUB_TOKEN),
        "openai_test_model": OPENAI_TEST_MODEL,
        "gemini_test_model": GEMINI_TEST_MODEL,
    }


@app.get("/test/openai")
async def test_openai() -> dict[str, Any]:
    return await _probe_openai()


@app.get("/test/gemini")
async def test_gemini() -> dict[str, Any]:
    return await _probe_gemini()


@app.get("/test/github")
async def test_github() -> dict[str, Any]:
    return await _probe_github()


@app.get("/test/all")
async def test_all() -> dict[str, Any]:
    openai_res, gemini_res, github_res = await asyncio.gather(
        _probe_openai(),
        _probe_gemini(),
        _probe_github(),
    )
    results = {"openai": openai_res, "gemini": gemini_res, "github": github_res}
    authenticated_count = sum(1 for item in results.values() if item["result"] == "AUTHENTICATED")
    return {
        "results": results,
        "summary": {
            "total": 3,
            "authenticated": authenticated_count,
            "timestamp": int(time.time()),
        },
    }


@app.post("/test/openai/generate")
async def test_openai_generate(body: GenerateRequest) -> dict[str, Any]:
    target_model = (body.model or OPENAI_TEST_MODEL).strip() or OPENAI_TEST_MODEL
    if not _is_configured(OPENAI_API_KEY):
        return _generate_result(
            "openai",
            target_model,
            "NOT_CONFIGURED",
            http_status=None,
            latency_ms=0.0,
            message="OPENAI_API_KEY is not configured in the server environment.",
        )

    client = _get_client()
    t0 = time.perf_counter()
    try:
        resp = await client.post(
            f"{OPENAI_BASE_URL}/chat/completions",
            headers={
                "Authorization": f"Bearer {OPENAI_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": target_model,
                "messages": [{"role": "user", "content": body.prompt}],
                "max_completion_tokens": 256,
            },
        )
        if resp.status_code == 400 and "max_completion_tokens" in resp.text:
            resp = await client.post(
                f"{OPENAI_BASE_URL}/chat/completions",
                headers={
                    "Authorization": f"Bearer {OPENAI_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": target_model,
                    "messages": [{"role": "user", "content": body.prompt}],
                    "max_tokens": 256,
                },
            )
        latency_ms = round((time.perf_counter() - t0) * 1000, 1)

        if resp.status_code == 200:
            data = resp.json()
            choices = data.get("choices") or []
            text = ""
            if choices and isinstance(choices[0], dict):
                msg = choices[0].get("message") or {}
                text = str(msg.get("content") or "").strip()
            usage = data.get("usage") or {}
            return _generate_result(
                "openai",
                target_model,
                "AUTHENTICATED",
                http_status=200,
                latency_ms=latency_ms,
                output_text=_sanitize_text(text, OPENAI_API_KEY),
                usage={
                    "prompt_tokens": usage.get("prompt_tokens", 0),
                    "completion_tokens": usage.get("completion_tokens", 0),
                    "total_tokens": usage.get("total_tokens", 0),
                },
                message=f"Generation succeeded with {target_model}.",
            )

        detail = _extract_error_detail(resp, OPENAI_API_KEY)
        return _generate_result(
            "openai",
            target_model,
            _classify_http_status(resp.status_code, detail),
            http_status=resp.status_code,
            latency_ms=latency_ms,
            message=detail,
        )
    except httpx.TimeoutException:
        return _generate_result(
            "openai",
            target_model,
            "TIMEOUT",
            http_status=None,
            latency_ms=round((time.perf_counter() - t0) * 1000, 1),
            message="OpenAI generation request timed out.",
        )
    except httpx.RequestError as exc:
        return _generate_result(
            "openai",
            target_model,
            "NETWORK_ERROR",
            http_status=None,
            latency_ms=round((time.perf_counter() - t0) * 1000, 1),
            message=_sanitize_text(f"Network error contacting OpenAI: {exc}", OPENAI_API_KEY)[:220],
        )


@app.post("/test/gemini/generate")
async def test_gemini_generate(body: GenerateRequest) -> dict[str, Any]:
    target_model = (body.model or GEMINI_TEST_MODEL).removeprefix("models/").strip() or GEMINI_TEST_MODEL
    if not _is_configured(GEMINI_API_KEY):
        return _generate_result(
            "gemini",
            target_model,
            "NOT_CONFIGURED",
            http_status=None,
            latency_ms=0.0,
            message="GEMINI_API_KEY is not configured in the server environment.",
        )

    client = _get_client()
    t0 = time.perf_counter()
    try:
        resp = await client.post(
            f"{GEMINI_BASE_URL}/models/{target_model}:generateContent",
            headers={
                "x-goog-api-key": GEMINI_API_KEY,
                "Content-Type": "application/json",
            },
            json={
                "contents": [{"parts": [{"text": body.prompt}]}],
                "generationConfig": {"maxOutputTokens": 256, "temperature": 0.2},
            },
        )
        latency_ms = round((time.perf_counter() - t0) * 1000, 1)

        if resp.status_code == 200:
            data = resp.json()
            text = ""
            candidates = data.get("candidates") or []
            if candidates and isinstance(candidates[0], dict):
                parts = (candidates[0].get("content") or {}).get("parts") or []
                text = "".join(str(p.get("text") or "") for p in parts if isinstance(p, dict)).strip()
            usage = data.get("usageMetadata") or {}
            return _generate_result(
                "gemini",
                target_model,
                "AUTHENTICATED",
                http_status=200,
                latency_ms=latency_ms,
                output_text=_sanitize_text(text, GEMINI_API_KEY),
                usage={
                    "prompt_tokens": usage.get("promptTokenCount", 0),
                    "completion_tokens": usage.get("candidatesTokenCount", 0),
                    "total_tokens": usage.get("totalTokenCount", 0),
                },
                message=f"Generation succeeded with {target_model}.",
            )

        detail = _extract_error_detail(resp, GEMINI_API_KEY)
        return _generate_result(
            "gemini",
            target_model,
            _classify_http_status(resp.status_code, detail),
            http_status=resp.status_code,
            latency_ms=latency_ms,
            message=detail,
        )
    except httpx.TimeoutException:
        return _generate_result(
            "gemini",
            target_model,
            "TIMEOUT",
            http_status=None,
            latency_ms=round((time.perf_counter() - t0) * 1000, 1),
            message="Google Gemini generation request timed out.",
        )
    except httpx.RequestError as exc:
        return _generate_result(
            "gemini",
            target_model,
            "NETWORK_ERROR",
            http_status=None,
            latency_ms=round((time.perf_counter() - t0) * 1000, 1),
            message=_sanitize_text(f"Network error contacting Gemini: {exc}", GEMINI_API_KEY)[:220],
        )


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)
