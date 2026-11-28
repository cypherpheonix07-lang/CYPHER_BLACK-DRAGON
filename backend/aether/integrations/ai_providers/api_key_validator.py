"""API key format pre-checks, masking, and exception secret scrubbing."""

from __future__ import annotations

import re
from typing import Optional, Tuple

_SECRET_SUB_PATTERNS = [
    re.compile(r"sk-proj-[A-Za-z0-9_\-]{12,}"),
    re.compile(r"sk-ant-api[0-9]{2}-[A-Za-z0-9_\-]{12,}"),
    re.compile(r"sk-[A-Za-z0-9_\-]{16,}"),
    re.compile(r"AIza[0-9A-Za-z_\-]{20,}"),
    re.compile(r"(?:ghp|gho|github_pat)_[0-9A-Za-z_]{16,}"),
    re.compile(r"(Bearer\s+)[A-Za-z0-9._\-]{12,}", re.IGNORECASE),
    re.compile(r"([?&](?:key|token|api_key)=)[^&\s'\"]+", re.IGNORECASE),
]


def mask_secret(secret: Optional[str]) -> str:
    """Return a non-reversible masked representation safe for UI/logging."""
    if not secret or not secret.strip():
        return "(none)"
    cleaned = secret.strip()
    if len(cleaned) <= 8:
        return "***"
    return f"{cleaned[:4]}...{cleaned[-4:]}"


def sanitize_error_message(message: str, explicit_secret: Optional[str] = None) -> str:
    """Scrub any API tokens, Bearer headers, or query credentials from error text."""
    text = message or "Unknown provider error"
    if explicit_secret and explicit_secret.strip():
        text = text.replace(explicit_secret.strip(), "[REDACTED_SECRET]")
    for pat in _SECRET_SUB_PATTERNS:
        if pat.groups >= 1:
            text = pat.sub(r"\1[REDACTED_SECRET]", text)
        else:
            text = pat.sub("[REDACTED_SECRET]", text)
    return text[:600]


def check_key_format(provider_slug: str, raw_key: str) -> Tuple[bool, str]:
    """Perform syntax-only pre-check. Never suffices as authentication proof."""
    key = (raw_key or "").strip()
    if not key:
        return False, "No credential supplied."
    if any(ch.isspace() for ch in key):
        return False, "Credential contains invalid whitespace."

    slug = provider_slug.lower()
    if slug == "openai":
        if not key.startswith("sk-") or len(key) < 20:
            return False, "OpenAI keys normally start with 'sk-' and contain at least 20 characters (syntax check only)."
        return True, "Syntax matches OpenAI key pattern (upstream authentication still required)."
    if slug == "gemini":
        if not key.startswith("AIza") or len(key) < 30:
            return False, "Google Gemini API keys normally start with 'AIza' (syntax check only)."
        return True, "Syntax matches Google AI key pattern (upstream authentication still required)."
    if slug == "github":
        if not key.startswith(("ghp_", "gho_", "github_pat_")) or len(key) < 20:
            return False, "GitHub personal tokens normally start with ghp_, gho_, or github_pat_."
        return True, "Syntax matches GitHub PAT pattern (upstream authentication still required)."
    return len(key) >= 8, "Basic length check passed (upstream authentication still required)."
