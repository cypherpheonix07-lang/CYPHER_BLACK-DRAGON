"""Alembic migration environment configured for sync/async SQLAlchemy and Supabase URLs."""

from __future__ import annotations

import logging
from logging.config import fileConfig
from typing import Any, Optional
from urllib.parse import urlsplit

from alembic import context
from sqlalchemy import engine_from_config, pool

from services.aether_core.config import get_settings
from services.aether_core.db.base import Base
import services.aether_core.db.models  # noqa: F401

logger = logging.getLogger("alembic.env")
target_metadata = Base.metadata


def normalize_sync_db_url(raw_url: str) -> str:
    """Normalize SQLAlchemy/Postgres URLs to a synchronous driver URL for Alembic."""
    url = raw_url.strip()
    if "://" not in url:
        return url
    scheme, rest = url.split("://", 1)
    low = scheme.lower()
    if low == "sqlite+aiosqlite":
        return f"sqlite://{rest}"
    if low in ("postgres", "postgresql", "postgres+asyncpg", "postgresql+asyncpg", "postgres+psycopg"):
        return f"postgresql+psycopg://{rest}"
    return url


def is_supavisor_pooler_url(url: str) -> bool:
    """Return True when a URL targets the Supabase Supavisor transaction pooler."""
    try:
        parsed = urlsplit(url)
        hostname = (parsed.hostname or "").lower()
        port = parsed.port
    except ValueError:
        return False
    return port == 6543 or "pooler.supabase.com" in hostname


def get_migration_connect_args(url: str) -> dict[str, Any]:
    """Return safe driver connect_args for Alembic online migrations."""
    if is_supavisor_pooler_url(url):
        return {"prepare_threshold": None}
    return {}


def _sync_url(settings: Optional[Any] = None) -> str:
    """Prefer DATABASE_DIRECT_URL when set, otherwise fall back to DATABASE_URL."""
    cfg = settings if settings is not None else get_settings()
    direct = (getattr(cfg, "database_direct_url", "") or "").strip()
    raw = direct or (getattr(cfg, "database_url", "") or "").strip()
    return normalize_sync_db_url(raw)


def _run_migrations_offline(alembic_context: Any) -> None:
    alembic_context.configure(
        url=_sync_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with alembic_context.begin_transaction():
        alembic_context.run_migrations()


def _run_migrations_online(alembic_context: Any, config: Any) -> None:
    url = _sync_url()
    connect_args = get_migration_connect_args(url)
    if is_supavisor_pooler_url(url):
        logger.warning(
            "Alembic URL targets Supabase transaction pooler (:6543 / pooler.supabase.com); "
            "prefer direct :5432 DATABASE_DIRECT_URL for DDL migrations."
        )
    section = config.get_section(config.config_ini_section, {})
    section["sqlalchemy.url"] = url
    connectable = engine_from_config(
        section,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args=connect_args,
    )
    with connectable.connect() as connection:
        alembic_context.configure(connection=connection, target_metadata=target_metadata)
        with alembic_context.begin_transaction():
            alembic_context.run_migrations()


_config: Optional[Any]
try:
    _config = context.config
except (AttributeError, NameError):
    _config = None

if _config is not None:
    if _config.config_file_name is not None:
        fileConfig(_config.config_file_name)
    if context.is_offline_mode():
        _run_migrations_offline(context)
    else:
        _run_migrations_online(context, _config)
