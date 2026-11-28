"""Central registry resolving server-side env/encrypted keys & adapter dispatch."""

from __future__ import annotations

from typing import Optional, Tuple

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.aether.integrations.ai_providers.api_key_validator import mask_secret
from services.aether_core.config import Settings
from services.aether_core.crypto import FieldCipher
from services.aether_core.db.models import AIProvider, OAuthCredential


async def resolve_provider_credential(
    db: AsyncSession,
    *,
    slug: str,
    settings: Settings,
    explicit_key: Optional[str] = None,
    user_id: Optional[str] = None,
) -> Tuple[str, str, str]:
    """Resolve effective credential returning `(raw_secret, source_label, masked)`.

    Order:
    1. Request-supplied transient credential (`source = "transient_request"`)
    2. Encrypted DB credential (`source = "encrypted_db"`)
    3. Environment variable (`source = "env"`)
    """
    if explicit_key and explicit_key.strip():
        raw = explicit_key.strip()
        return raw, "transient_request", mask_secret(raw)

    if slug == "github":
        if user_id:
            cred = (
                await db.execute(
                    select(OAuthCredential).where(OAuthCredential.user_id == user_id, OAuthCredential.provider == "github")
                )
            ).scalar_one_or_none()
            if cred and cred.encrypted_access_token:
                raw = FieldCipher(settings.master_key_b64).decrypt_str(
                    cred.encrypted_access_token, aad=f"oauth:github:{user_id}"
                )
                if raw:
                    return raw, "encrypted_db", mask_secret(raw)
        if settings.github_token:
            return settings.github_token, "env", mask_secret(settings.github_token)
        return "", "none", "(none)"

    prov = (await db.execute(select(AIProvider).where(AIProvider.slug == slug))).scalar_one_or_none()
    if prov and prov.encrypted_api_key:
        raw = FieldCipher(settings.master_key_b64).decrypt_str(prov.encrypted_api_key, aad=f"provider:{slug}")
        if raw:
            return raw, "encrypted_db", mask_secret(raw)

    env_map = {
        "openai": settings.openai_api_key,
        "gemini": settings.gemini_api_key,
        "anthropic": settings.anthropic_api_key,
    }
    env_val = (env_map.get(slug) or "").strip()
    if env_val:
        return env_val, "env", mask_secret(env_val)
    return "", "none", "(none)"
