"""Runtime configuration and local-first secret bootstrap for AETHER."""

from __future__ import annotations

import base64
import json
import logging
import os
import re
import secrets
from functools import lru_cache
from pathlib import Path
from typing import List
from urllib.parse import urlsplit, urlunsplit

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger("aether.config")

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
SECRETS_FILE = DATA_DIR / ".aether_secrets.json"


def normalize_database_url(url: str) -> str:
    """Normalize plain Postgres URLs to use the async-capable psycopg3 driver."""
    cleaned = (url or "").strip()
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg://" + cleaned[len("postgres://") :]
    if cleaned.startswith("postgresql://"):
        return "postgresql+psycopg://" + cleaned[len("postgresql://") :]
    return cleaned


def sanitize_db_url(url: str) -> str:
    """Mask passwords and secret query values in database URLs for safe logging."""
    cleaned = (url or "").strip()
    if not cleaned:
        return ""
    if cleaned.startswith("sqlite"):
        return cleaned
    try:
        parts = urlsplit(cleaned)
        netloc = parts.netloc
        if "@" in netloc:
            userinfo, hostpart = netloc.rsplit("@", 1)
            if ":" in userinfo:
                user, _pw = userinfo.split(":", 1)
                netloc = f"{user}:***@{hostpart}"
            else:
                netloc = f"***@{hostpart}"
        query = re.sub(r"(?i)(password|pass|pwd|token)=[^&]*", r"\1=***", parts.query)
        return urlunsplit((parts.scheme, netloc, parts.path, query, ""))
    except Exception:
        return re.sub(r"://([^:/?#]+):([^@/?#]+)@", r"://\1:***@", cleaned)


def _ensure_local_secret_bundle() -> dict[str, str]:
    """Generate and persist local cryptographic secrets if not supplied via env."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if SECRETS_FILE.exists():
        try:
            loaded = json.loads(SECRETS_FILE.read_text(encoding="utf-8"))
            if isinstance(loaded, dict) and loaded.get("jwt_secret") and loaded.get("master_key"):
                return loaded
        except (OSError, json.JSONDecodeError):
            pass

    bundle = {
        "jwt_secret": secrets.token_urlsafe(48),
        "master_key": base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii"),
        "companion_secret": secrets.token_urlsafe(32),
    }
    SECRETS_FILE.write_text(json.dumps(bundle, indent=2), encoding="utf-8")
    try:
        os.chmod(SECRETS_FILE, 0o600)
    except OSError:
        pass
    return bundle


class Settings(BaseSettings):
    """Application settings loaded from environment and local `.env`."""

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    aether_env: str = Field(default="development", alias="AETHER_ENV")
    aether_host: str = Field(default="127.0.0.1", alias="AETHER_HOST")
    aether_port: int = Field(default=8420, alias="AETHER_PORT")
    aether_web_origin: str = Field(default="http://127.0.0.1:5173", alias="AETHER_WEB_ORIGIN")
    aether_allowed_origins: str = Field(
        default="http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:8420,http://localhost:8420",
        alias="AETHER_ALLOWED_ORIGINS",
    )

    aether_jwt_secret: str = Field(default="", alias="AETHER_JWT_SECRET")
    aether_master_key: str = Field(default="", alias="AETHER_MASTER_KEY")
    aether_companion_secret: str = Field(default="", alias="AETHER_COMPANION_SECRET")

    webauthn_rp_id: str = Field(default="localhost", alias="AETHER_WEBAUTHN_RP_ID")
    webauthn_rp_name: str = Field(
        default="AETHER Personal Command Centre", alias="AETHER_WEBAUTHN_RP_NAME"
    )
    webauthn_origin: str = Field(default="http://localhost:5173", alias="AETHER_WEBAUTHN_ORIGIN")

    sentinel_grace_seconds: int = Field(default=8, ge=3, le=60, alias="AETHER_SENTINEL_GRACE_SECONDS")
    idle_lock_minutes: int = Field(default=15, ge=1, le=240, alias="AETHER_IDLE_LOCK_MINUTES")
    face_threshold: float = Field(default=0.68, ge=0.4, le=0.98, alias="AETHER_FACE_THRESHOLD")

    database_url: str = Field(
        default=f"sqlite+aiosqlite:///{(DATA_DIR / 'aether.db').as_posix()}",
        alias="DATABASE_URL",
    )
    database_direct_url: str = Field(default="", alias="DATABASE_DIRECT_URL")
    db_fallback_sqlite: bool = Field(default=False, alias="AETHER_DB_FALLBACK_SQLITE")
    db_auto_create_tables: bool = Field(default=False, alias="AETHER_DB_AUTO_CREATE_TABLES")
    supabase_url: str = Field(default="", alias="SUPABASE_URL")
    supabase_publishable_key: str = Field(default="", alias="SUPABASE_PUBLISHABLE_KEY")
    supabase_secret_key: str = Field(default="", alias="SUPABASE_SECRET_KEY")
    supabase_storage_enabled: bool = Field(default=False, alias="SUPABASE_STORAGE_ENABLED")
    redis_url: str = Field(default="", alias="REDIS_URL")

    openai_api_key: str = Field(default="", alias="OPENAI_API_KEY")
    openai_model: str = Field(default="gpt-5.2", alias="OPENAI_MODEL")
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-3.5-flash-lite", alias="GEMINI_MODEL")
    anthropic_api_key: str = Field(default="", alias="ANTHROPIC_API_KEY")
    anthropic_model: str = Field(default="claude-sonnet-4-5", alias="ANTHROPIC_MODEL")
    ollama_base_url: str = Field(default="http://127.0.0.1:11434", alias="OLLAMA_BASE_URL")
    ollama_model: str = Field(default="llama3.2", alias="OLLAMA_MODEL")
    github_token: str = Field(default="", alias="GITHUB_TOKEN")

    elevenlabs_api_key: str = Field(default="", alias="ELEVENLABS_API_KEY")
    elevenlabs_agent_api_key: str = Field(default="", alias="ELEVENLABS_AGENT_API_KEY")
    elevenlabs_agent_id: str = Field(default="", alias="ELEVENLABS_AGENT_ID")
    elevenlabs_voice_id: str = Field(default="", alias="ELEVENLABS_VOICE_ID")
    elevenlabs_model_id: str = Field(default="eleven_multilingual_v2", alias="ELEVENLABS_MODEL_ID")
    elevenlabs_base_url: str = Field(default="https://api.elevenlabs.io", alias="ELEVENLABS_BASE_URL")

    google_client_id: str = Field(default="", alias="GOOGLE_CLIENT_ID")
    google_client_secret: str = Field(default="", alias="GOOGLE_CLIENT_SECRET")
    google_redirect_uri: str = Field(
        default="http://127.0.0.1:8420/api/v1/integrations/google/callback",
        alias="GOOGLE_REDIRECT_URI",
    )

    home_assistant_url: str = Field(default="", alias="HOME_ASSISTANT_URL")
    home_assistant_token: str = Field(default="", alias="HOME_ASSISTANT_TOKEN")
    mqtt_broker_host: str = Field(default="", alias="MQTT_BROKER_HOST")
    mqtt_broker_port: int = Field(default=1883, alias="MQTT_BROKER_PORT")
    mqtt_username: str = Field(default="", alias="MQTT_USERNAME")
    mqtt_password: str = Field(default="", alias="MQTT_PASSWORD")
    simulated_devices_enabled: bool = Field(default=True, alias="AETHER_SIMULATED_DEVICES_ENABLED")

    companion_host: str = Field(default="127.0.0.1", alias="AETHER_COMPANION_HOST")
    companion_port: int = Field(default=8421, alias="AETHER_COMPANION_PORT")
    companion_allow_workstation_lock: bool = Field(
        default=False, alias="AETHER_COMPANION_ALLOW_WORKSTATION_LOCK"
    )
    companion_allowed_roots: str = Field(default="", alias="AETHER_COMPANION_ALLOWED_ROOTS")

    def model_post_init(self, __context: object) -> None:
        if self.supabase_publishable_key_misconfigured:
            logger.warning(
                "SUPABASE_PUBLISHABLE_KEY appears to hold a secret key (sb_secret_*); "
                "refusing to treat it as a publishable key."
            )

    @property
    def is_postgres_url(self) -> bool:
        norm = normalize_database_url(self.database_url)
        return norm.startswith(("postgresql+", "postgresql://"))

    @property
    def is_supabase_postgres(self) -> bool:
        if not self.is_postgres_url:
            return False
        try:
            host = (urlsplit(normalize_database_url(self.database_url)).hostname or "").lower()
        except Exception:
            return False
        return host.endswith(".supabase.co") or host.endswith(".supabase.com")

    @property
    def supabase_project_host(self) -> str:
        raw = self.supabase_url.strip()
        if not raw:
            return ""
        try:
            parsed = urlsplit(raw)
        except Exception:
            return ""
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return ""
        return parsed.hostname.lower()

    @property
    def supabase_publishable_key_misconfigured(self) -> bool:
        return self.supabase_publishable_key.strip().startswith("sb_secret_")

    @property
    def effective_supabase_publishable_key(self) -> str:
        val = self.supabase_publishable_key.strip()
        if not val or val.startswith("sb_secret_") or val.lower().startswith("replace_with_"):
            return ""
        return val

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_project_host and self.effective_supabase_publishable_key)

    @property
    def supabase_secret_configured(self) -> bool:
        val = self.supabase_secret_key.strip()
        return bool(val and not val.lower().startswith("replace_with_"))

    @property
    def allowed_origins(self) -> List[str]:
        return [o.strip() for o in self.aether_allowed_origins.split(",") if o.strip()]

    @property
    def jwt_secret(self) -> str:
        if self.aether_jwt_secret:
            return self.aether_jwt_secret
        return _ensure_local_secret_bundle()["jwt_secret"]

    @property
    def master_key_b64(self) -> str:
        if self.aether_master_key:
            return self.aether_master_key
        return _ensure_local_secret_bundle()["master_key"]

    @property
    def companion_secret(self) -> str:
        if self.aether_companion_secret:
            return self.aether_companion_secret
        return _ensure_local_secret_bundle()["companion_secret"]

    @property
    def allowed_workspace_roots(self) -> List[Path]:
        if self.companion_allowed_roots.strip():
            return [Path(p.strip()).resolve() for p in self.companion_allowed_roots.split(";") if p.strip()]
        return [BASE_DIR.resolve()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached runtime Settings instance."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    return Settings()
