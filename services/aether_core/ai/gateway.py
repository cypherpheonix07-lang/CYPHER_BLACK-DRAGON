"""Unified AI Model Gateway with capability routing, policy-safe fallback, and measured metrics."""

from __future__ import annotations

import threading
from dataclasses import dataclass
from typing import Any, Awaitable, Callable, Dict, List, Optional, Tuple

from services.aether_core.ai.providers import (
    ProviderResponse,
    build_local_offline_response,
    call_anthropic,
    call_gemini,
    call_ollama,
    call_openai,
    probe_ollama,
)
from services.aether_core.config import Settings


@dataclass
class ProviderStats:
    requests: int = 0
    successes: int = 0
    failures: int = 0
    auth_errors: int = 0
    total_latency_ms: float = 0.0
    tokens_in: int = 0
    tokens_out: int = 0
    estimated_cost_usd: float = 0.0


class GatewayMetricsTracker:
    """Thread-safe in-process collector of real gateway request/latency/token measurements."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._by_provider: Dict[str, ProviderStats] = {}

    def record_success(self, resp: ProviderResponse) -> None:
        with self._lock:
            st = self._by_provider.setdefault(resp.provider_slug, ProviderStats())
            st.requests += 1
            st.successes += 1
            st.total_latency_ms += float(resp.latency_ms or 0.0)
            st.tokens_in += int(resp.tokens_in or 0)
            st.tokens_out += int(resp.tokens_out or 0)
            st.estimated_cost_usd += float(resp.estimated_cost_usd or 0.0)

    def record_failure(self, provider: str, is_auth: bool = False) -> None:
        with self._lock:
            st = self._by_provider.setdefault(provider, ProviderStats())
            st.requests += 1
            st.failures += 1
            if is_auth:
                st.auth_errors += 1

    def snapshot(self) -> Dict[str, Any]:
        with self._lock:
            providers = {}
            tot_req = 0
            tot_ok = 0
            tot_fail = 0
            tot_tokens = 0
            tot_cost = 0.0
            for slug, st in self._by_provider.items():
                avg_lat = round(st.total_latency_ms / st.successes, 2) if st.successes else 0.0
                providers[slug] = {
                    "requests": st.requests,
                    "successes": st.successes,
                    "failures": st.failures,
                    "auth_errors": st.auth_errors,
                    "avg_latency_ms": avg_lat,
                    "tokens_in": st.tokens_in,
                    "tokens_out": st.tokens_out,
                    "estimated_cost_usd": round(st.estimated_cost_usd, 6),
                }
                tot_req += st.requests
                tot_ok += st.successes
                tot_fail += st.failures
                tot_tokens += st.tokens_in + st.tokens_out
                tot_cost += st.estimated_cost_usd
            return {
                "measured": True,
                "totals": {
                    "requests": tot_req,
                    "successes": tot_ok,
                    "failures": tot_fail,
                    "total_tokens": tot_tokens,
                    "estimated_cost_usd": round(tot_cost, 6),
                },
                "providers": providers,
            }


gateway_metrics = GatewayMetricsTracker()


def classify_gateway_error(message: str) -> str:
    low = message.lower()
    if any(k in low for k in ("401", "403", "invalid_api_key", "unauthorized", "api key not valid", "authentication")):
        return "AUTHENTICATION FAILED"
    if any(k in low for k in ("429", "rate limit", "quota", "resource_exhausted")):
        return "RATE LIMITED"
    if "timeout" in low or "timed out" in low:
        return "TIMEOUT"
    if "not found" in low or "model" in low and "unavailable" in low:
        return "MODEL UNAVAILABLE"
    return "DISCONNECTED"


async def dispatch_with_gateway(
    *,
    candidates: List[Tuple[str, str]],
    resolve_key: Callable[[str], Awaitable[str]],
    settings: Settings,
    system_prompt: str,
    history_msgs: List[Dict[str, str]],
    fallback_enabled: bool,
    requested_model: Optional[str],
    sensitive_project_data: bool,
    allow_cross_provider_sensitive_fallback: bool,
    offline_context: Dict[str, Any],
    provider_callers: Optional[Dict[str, Callable[..., Awaitable[ProviderResponse]]]] = None,
) -> Tuple[ProviderResponse, List[str]]:
    """Execute model inference via unified gateway with deduplication and policy-safe fallback."""
    attempt_errors: List[str] = []
    seen_pairs: set[Tuple[str, str]] = set()
    primary_cloud: Optional[str] = None
    callers = provider_callers or {}

    for idx, (prov_slug, mod_id) in enumerate(candidates):
        if (prov_slug, mod_id) in seen_pairs:
            continue
        seen_pairs.add((prov_slug, mod_id))

        if idx > 0 and not fallback_enabled and requested_model and requested_model != "auto":
            break

        # Never silently leak sensitive project context to a second external cloud provider without permission
        if (
            sensitive_project_data
            and not allow_cross_provider_sensitive_fallback
            and primary_cloud is not None
            and prov_slug not in ("ollama", "local_offline")
            and prov_slug != primary_cloud
        ):
            attempt_errors.append(f"{prov_slug}: skipped cross-provider fallback for sensitive project data")
            continue

        if prov_slug == "local_offline":
            offline_resp = build_local_offline_response(
                prompt=offline_context["prompt"],
                agent_name=offline_context["agent_name"],
                telemetry=offline_context["telemetry"],
                memory_snippets=offline_context["memory_snippets"],
                intent_summary=offline_context["intent_summary"],
                online_devices_count=offline_context["online_devices_count"],
                security_status=offline_context["security_status"],
            )
            offline_resp.fallback_used = idx > 0 and len(attempt_errors) > 0
            gateway_metrics.record_success(offline_resp)
            return offline_resp, attempt_errors

        if prov_slug == "ollama":
            probe = await probe_ollama(settings.ollama_base_url)
            if not probe.get("available"):
                err_msg = f"ollama: unavailable ({probe.get('error', 'not running')})"
                attempt_errors.append(err_msg)
                gateway_metrics.record_failure("ollama", is_auth=False)
                continue
            try:
                ollama_fn = callers.get("ollama", call_ollama)
                ollama_resp = await ollama_fn(
                    base_url=settings.ollama_base_url,
                    model=mod_id,
                    system_prompt=system_prompt,
                    messages=history_msgs,
                )
                ollama_resp.fallback_used = idx > 0
                gateway_metrics.record_success(ollama_resp)
                return ollama_resp, attempt_errors
            except Exception as exc:
                attempt_errors.append(f"ollama: {exc}")
                gateway_metrics.record_failure("ollama", is_auth=False)
                continue

        if primary_cloud is None:
            primary_cloud = prov_slug

        api_key = await resolve_key(prov_slug)
        if not api_key:
            attempt_errors.append(f"{prov_slug}: API key not configured")
            continue

        try:
            cloud_resp: Optional[ProviderResponse] = None
            if prov_slug == "openai":
                fn = callers.get("openai", call_openai)
                cloud_resp = await fn(api_key=api_key, model=mod_id, system_prompt=system_prompt, messages=history_msgs)
            elif prov_slug == "gemini":
                fn = callers.get("gemini", call_gemini)
                cloud_resp = await fn(api_key=api_key, model=mod_id, system_prompt=system_prompt, messages=history_msgs)
            elif prov_slug == "anthropic":
                fn = callers.get("anthropic", call_anthropic)
                cloud_resp = await fn(api_key=api_key, model=mod_id, system_prompt=system_prompt, messages=history_msgs)
            if cloud_resp is not None:
                cloud_resp.fallback_used = idx > 0
                gateway_metrics.record_success(cloud_resp)
                return cloud_resp, attempt_errors
        except Exception as exc:
            cls = classify_gateway_error(str(exc))
            attempt_errors.append(f"{prov_slug} ({cls}): {exc}")
            gateway_metrics.record_failure(prov_slug, is_auth=(cls == "AUTHENTICATION FAILED"))

    fallback_resp = build_local_offline_response(
        prompt=offline_context["prompt"],
        agent_name=offline_context["agent_name"],
        telemetry=offline_context["telemetry"],
        memory_snippets=offline_context["memory_snippets"],
        intent_summary=offline_context["intent_summary"],
        online_devices_count=offline_context["online_devices_count"],
        security_status=offline_context["security_status"],
    )
    fallback_resp.fallback_used = True
    gateway_metrics.record_success(fallback_resp)
    return fallback_resp, attempt_errors
