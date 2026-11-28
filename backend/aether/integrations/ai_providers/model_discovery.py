"""Model discovery coordinator across OpenAI, Gemini, Ollama, and offline engines."""

from __future__ import annotations

from typing import Any, Dict, List

from backend.aether.integrations.ai_providers.error_classifier import classify_provider_error
from backend.aether.integrations.ai_providers.gemini_provider import discover_gemini_models
from backend.aether.integrations.ai_providers.openai_provider import discover_openai_models
from services.aether_core.ai.providers import probe_ollama


async def discover_models_for_provider(
    *,
    provider_slug: str,
    api_key: str = "",
    ollama_base_url: str = "http://127.0.0.1:11434",
) -> Dict[str, Any]:
    """Query live model catalog for supported providers with sanitized errors."""
    slug = provider_slug.lower().strip()
    try:
        if slug == "openai":
            if not api_key.strip():
                return {"provider": slug, "models": [], "discovered": False, "message": "OpenAI key not configured."}
            models, status_code, lat = await discover_openai_models(api_key.strip())
            return {
                "provider": slug,
                "models": [m.model_dump() for m in models],
                "http_status": status_code,
                "latency_ms": lat,
                "discovered": True,
            }
        if slug == "gemini":
            if not api_key.strip():
                return {"provider": slug, "models": [], "discovered": False, "message": "Gemini key not configured."}
            models, status_code, lat = await discover_gemini_models(api_key.strip())
            return {
                "provider": slug,
                "models": [m.model_dump() for m in models],
                "http_status": status_code,
                "latency_ms": lat,
                "discovered": True,
            }
        if slug == "ollama":
            res = await probe_ollama(ollama_base_url)
            mods: List[Dict[str, Any]] = [
                {
                    "provider_slug": "ollama",
                    "model_identifier": name,
                    "display_name": name,
                    "supports_chat": True,
                    "capabilities": ["local_llm"],
                }
                for name in res.get("models", [])
            ]
            return {
                "provider": slug,
                "models": mods,
                "latency_ms": res.get("latency_ms"),
                "discovered": bool(res.get("available")),
                "message": res.get("error", "Local Ollama scanned"),
            }
        return {"provider": slug, "models": [], "discovered": False, "message": f"Discovery not required for {slug}."}
    except Exception as exc:
        state, cat, code, msg = classify_provider_error(exc, slug, explicit_secret=api_key)
        return {
            "provider": slug,
            "models": [],
            "discovered": False,
            "provider_state": state.value,
            "error_category": cat.value,
            "http_status": code,
            "message": msg,
        }
