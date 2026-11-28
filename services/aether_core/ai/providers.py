"""Provider-independent AI adapters: OpenAI, Google Gemini, Anthropic Claude, Ollama, and Local Offline."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

import httpx


@dataclass
class ProviderResponse:
    content: str
    provider_slug: str
    model_identifier: str
    tokens_in: int = 0
    tokens_out: int = 0
    estimated_cost_usd: float = 0.0
    latency_ms: float = 0.0
    mode: str = "cloud"  # cloud | local_llm | local_offline
    fallback_used: bool = False
    error: Optional[str] = None


def estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4)


def estimate_cost(tokens_in: int, tokens_out: int, in_per_1m: float, out_per_1m: float) -> float:
    return round((tokens_in / 1_000_000) * in_per_1m + (tokens_out / 1_000_000) * out_per_1m, 6)


async def probe_ollama(base_url: str) -> Dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=2.5) as client:
            t0 = time.perf_counter()
            resp = await client.get(f"{base_url.rstrip('/')}/api/tags")
            lat = round((time.perf_counter() - t0) * 1000, 1)
            if resp.status_code == 200:
                models = [m.get("name") for m in resp.json().get("models", []) if m.get("name")]
                return {"available": True, "latency_ms": lat, "models": models}
            return {"available": False, "latency_ms": lat, "error": f"HTTP {resp.status_code}"}
    except Exception as exc:
        return {"available": False, "latency_ms": None, "error": str(exc)}


async def _run_with_retry(fn: Any) -> Any:
    """Execute async provider request with bounded single transient retry."""
    last_exc: Optional[Exception] = None
    for attempt in range(2):
        try:
            return await fn()
        except Exception as exc:
            last_exc = exc
            msg = str(exc).lower()
            transient = any(tok in msg for tok in ("429", "503", "timeout", "temporarily", "rate limit"))
            if attempt == 0 and transient:
                await asyncio.sleep(0.35)
                continue
            raise
    if last_exc is not None:
        raise last_exc


async def call_openai(
    *,
    api_key: str,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
) -> ProviderResponse:
    from openai import AsyncOpenAI

    t0 = time.perf_counter()
    client = AsyncOpenAI(api_key=api_key, timeout=25.0, max_retries=1)
    payload_msgs = [{"role": "system", "content": system_prompt}] + messages
    resp = await _run_with_retry(
        lambda: client.chat.completions.create(
            model=model,
            messages=payload_msgs,  # type: ignore[arg-type]
            temperature=0.3,
        )
    )
    lat = round((time.perf_counter() - t0) * 1000, 1)
    text = resp.choices[0].message.content or ""
    tin = getattr(resp.usage, "prompt_tokens", estimate_tokens(system_prompt))
    tout = getattr(resp.usage, "completion_tokens", estimate_tokens(text))
    return ProviderResponse(
        content=text,
        provider_slug="openai",
        model_identifier=model,
        tokens_in=tin,
        tokens_out=tout,
        estimated_cost_usd=estimate_cost(tin, tout, 2.5, 10.0),
        latency_ms=lat,
        mode="cloud",
    )


async def call_anthropic(
    *,
    api_key: str,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
) -> ProviderResponse:
    from anthropic import AsyncAnthropic

    t0 = time.perf_counter()
    client = AsyncAnthropic(api_key=api_key, timeout=25.0, max_retries=1)
    anth_msgs = [
        {"role": "assistant" if m["role"] == "assistant" else "user", "content": m["content"]}
        for m in messages
        if m["role"] in ("user", "assistant")
    ]
    resp = await _run_with_retry(
        lambda: client.messages.create(
            model=model,
            max_tokens=1024,
            system=system_prompt,
            messages=anth_msgs,  # type: ignore[arg-type]
        )
    )
    lat = round((time.perf_counter() - t0) * 1000, 1)
    blocks = [getattr(b, "text", "") for b in resp.content]
    text = "\n".join(b for b in blocks if b)
    tin = getattr(resp.usage, "input_tokens", estimate_tokens(system_prompt))
    tout = getattr(resp.usage, "output_tokens", estimate_tokens(text))
    return ProviderResponse(
        content=text,
        provider_slug="anthropic",
        model_identifier=model,
        tokens_in=tin,
        tokens_out=tout,
        estimated_cost_usd=estimate_cost(tin, tout, 3.0, 15.0),
        latency_ms=lat,
        mode="cloud",
    )


async def call_gemini(
    *,
    api_key: str,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
) -> ProviderResponse:
    from google import genai
    from google.genai import types

    def _run() -> ProviderResponse:
        t0 = time.perf_counter()
        client = genai.Client(api_key=api_key)
        prompt_text = "\n".join(f"{m['role'].upper()}: {m['content']}" for m in messages)
        resp = client.models.generate_content(
            model=model,
            contents=prompt_text,
            config=types.GenerateContentConfig(system_instruction=system_prompt, temperature=0.3),
        )
        lat = round((time.perf_counter() - t0) * 1000, 1)
        text = resp.text or ""
        usage = getattr(resp, "usage_metadata", None)
        tin = int(getattr(usage, "prompt_token_count", 0) or 0) if usage else estimate_tokens(system_prompt + prompt_text)
        tout = int(getattr(usage, "candidates_token_count", 0) or 0) if usage else estimate_tokens(text)
        return ProviderResponse(
            content=text,
            provider_slug="gemini",
            model_identifier=model,
            tokens_in=tin,
            tokens_out=tout,
            estimated_cost_usd=estimate_cost(tin, tout, 0.35, 1.4),
            latency_ms=lat,
            mode="cloud",
        )

    return await asyncio.to_thread(_run)


async def call_ollama(
    *,
    base_url: str,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
) -> ProviderResponse:
    t0 = time.perf_counter()
    payload = {
        "model": model,
        "messages": [{"role": "system", "content": system_prompt}] + messages,
        "stream": False,
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(f"{base_url.rstrip('/')}/api/chat", json=payload)
        resp.raise_for_status()
        data = resp.json()
    lat = round((time.perf_counter() - t0) * 1000, 1)
    text = (data.get("message") or {}).get("content", "")
    return ProviderResponse(
        content=text,
        provider_slug="ollama",
        model_identifier=model,
        tokens_in=int(data.get("prompt_eval_count") or estimate_tokens(system_prompt)),
        tokens_out=int(data.get("eval_count") or estimate_tokens(text)),
        estimated_cost_usd=0.0,
        latency_ms=lat,
        mode="local_llm",
    )


def build_local_offline_response(
    *,
    prompt: str,
    agent_name: str,
    telemetry: Dict[str, Any],
    memory_snippets: List[str],
    intent_summary: str,
    online_devices_count: int,
    security_status: str,
) -> ProviderResponse:
    """Deterministic local-first response engine (never claims cloud neural synthesis)."""
    t0 = time.perf_counter()
    cpu_pct = telemetry.get("cpu", {}).get("percent", "?")
    ram = telemetry.get("memory", {})
    ram_pct = ram.get("percent", "?")
    mem_ctx = (
        "\n- Retrieved Personal Memory: " + " | ".join(memory_snippets[:3])
        if memory_snippets
        else "\n- Personal Memory: No matching user-approved entries."
    )
    text = (
        f"[{agent_name} | Mode: LOCAL_OFFLINE — No external LLM key or Ollama runtime active]\n"
        f"Intent Assessment: {intent_summary}\n"
        f"- Host Telemetry: CPU {cpu_pct}% | RAM {ram_pct}% ({ram.get('used_gb', '?')}/{ram.get('total_gb', '?')} GB)\n"
        f"- Security Sentinel: {security_status}\n"
        f"- Registered Devices Online: {online_devices_count}"
        f"{mem_ctx}\n\n"
        f"Actionable Guidance for \"{prompt}\": Configure an OpenAI, Gemini, Anthropic API key in AI Model Control "
        f"or start local Ollama for full generative reasoning; local voice commands, telemetry, Sentinel security, "
        f"gesture controls, and device workflows remain 100% operational offline."
    )
    lat = round((time.perf_counter() - t0) * 1000, 2)
    return ProviderResponse(
        content=text,
        provider_slug="local_offline",
        model_identifier="aether-offline-v1",
        tokens_in=estimate_tokens(prompt),
        tokens_out=estimate_tokens(text),
        estimated_cost_usd=0.0,
        latency_ms=lat,
        mode="local_offline",
    )
