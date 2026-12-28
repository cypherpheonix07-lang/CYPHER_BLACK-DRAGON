"""Async SQLAlchemy engine, session management, Supabase/Postgres support, and lifecycle helpers."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from typing import Any, Optional
from urllib.parse import parse_qs, urlsplit

from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool

from services.aether_core.config import (
    DATA_DIR,
    Settings,
    get_settings,
    normalize_database_url,
    sanitize_db_url,
)

logger = logging.getLogger("aether.db")


class Base(DeclarativeBase):
    """Declarative base for all AETHER ORM entities."""


_engine: Optional[AsyncEngine] = None
_session_factory: Optional[async_sessionmaker[AsyncSession]] = None
_db_status: dict[str, Any] = {
    "backend": "uninitialized",
    "pool_mode": "none",
    "fallback_active": False,
    "fallback_reason": None,
}


def get_db_status() -> dict[str, Any]:
    """Return a copy of the active database backend status (never contains credentials)."""
    return dict(_db_status)


def _is_supabase_host(url: str) -> bool:
    try:
        host = (urlsplit(url).hostname or "").lower()
    except Exception:
        return False
    return host.endswith(".supabase.co") or host.endswith(".supabase.com")


def _is_supabase_pooler(url: str) -> bool:
    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
        return parts.port == 6543 or host.endswith("pooler.supabase.com")
    except Exception:
        return False


def _build_engine_spec(raw_url: str) -> tuple[str, dict[str, Any], str, str]:
    """Return (normalized_url, create_async_engine kwargs, backend_label, pool_mode)."""
    url = normalize_database_url(raw_url)
    if url.startswith("sqlite"):
        return url, {"connect_args": {"check_same_thread": False}}, "sqlite", "sqlite_wal"

    connect_args: dict[str, Any] = {}
    kwargs: dict[str, Any] = {}
    is_supa = _is_supabase_host(url)
    backend = "supabase_postgres" if is_supa else "postgres"

    if is_supa:
        query_params = parse_qs(urlsplit(url).query)
        if "sslmode" not in query_params:
            connect_args["sslmode"] = "require"

    if _is_supabase_pooler(url):
        connect_args["prepare_threshold"] = None
        kwargs["poolclass"] = NullPool
        pool_mode = "transaction_pooler"
    else:
        kwargs["pool_pre_ping"] = True
        kwargs["pool_recycle"] = 300
        pool_mode = "direct_pooled"

    if connect_args:
        kwargs["connect_args"] = connect_args
    return url, kwargs, backend, pool_mode


def _redact_exception_message(exc: Exception, raw_url: str) -> str:
    msg = str(exc)
    safe_url = sanitize_db_url(raw_url)
    try:
        pw = urlsplit(raw_url).password
        if pw:
            msg = msg.replace(pw, "***")
    except Exception:
        pass
    msg = msg.replace(raw_url, safe_url)
    return msg[:300]


def _create_and_register_engine(raw_url: str, *, fallback_active: bool = False, fallback_reason: Optional[str] = None) -> AsyncEngine:
    global _engine, _session_factory
    url, kwargs, backend, pool_mode = _build_engine_spec(raw_url)
    engine = create_async_engine(url, echo=False, future=True, **kwargs)
    if backend == "sqlite":

        @event.listens_for(engine.sync_engine, "connect")
        def _enable_sqlite_fk(dbapi_conn, _conn_record):  # type: ignore[no-untyped-def]
            cursor = dbapi_conn.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.close()

    _engine = engine
    _session_factory = async_sessionmaker(_engine, expire_on_commit=False, class_=AsyncSession)
    _db_status["backend"] = backend
    _db_status["pool_mode"] = pool_mode
    _db_status["fallback_active"] = fallback_active
    _db_status["fallback_reason"] = fallback_reason
    return _engine


def get_engine(database_url: Optional[str] = None) -> AsyncEngine:
    global _engine
    if _engine is None:
        url = database_url or get_settings().database_url
        _engine = _create_and_register_engine(url)
    return _engine


def get_session_factory() -> async_sessionmaker[AsyncSession]:
    if _session_factory is None:
        get_engine()
    assert _session_factory is not None
    return _session_factory


async def get_db_session() -> AsyncIterator[AsyncSession]:
    factory = get_session_factory()
    async with factory() as session:
        yield session


async def init_db(
    database_url: Optional[str] = None,
    *,
    settings: Optional[Settings] = None,
    fallback_sqlite_url: Optional[str] = None,
) -> None:
    """Initialize DB engine; probe Postgres with optional SQLite fallback and controlled DDL."""
    import services.aether_core.db.models  # noqa: F401

    cfg = settings or get_settings()
    raw_url = database_url or cfg.database_url
    norm_url = normalize_database_url(raw_url)
    is_postgres = norm_url.startswith("postgresql")

    engine = get_engine(raw_url)
    if is_postgres:
        try:
            async with engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
        except Exception as exc:
            safe_url = sanitize_db_url(norm_url)
            safe_err = _redact_exception_message(exc, raw_url)
            reason = f"Postgres unreachable ({safe_url}): {safe_err}"
            await close_db()
            if not cfg.db_fallback_sqlite:
                raise RuntimeError(reason) from None
            logger.warning("%s — falling back to local SQLite because AETHER_DB_FALLBACK_SQLITE=true", reason)
            sqlite_url = fallback_sqlite_url or f"sqlite+aiosqlite:///{(DATA_DIR / 'aether.db').as_posix()}"
            sqlite_engine = _create_and_register_engine(
                sqlite_url,
                fallback_active=True,
                fallback_reason=reason,
            )
            async with sqlite_engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
            return

        if cfg.db_auto_create_tables:
            async with engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
        return

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def close_db() -> None:
    global _engine, _session_factory
    if _engine is not None:
        await _engine.dispose()
        _engine = None
        _session_factory = None
    _db_status["backend"] = "uninitialized"
    _db_status["pool_mode"] = "none"
    _db_status["fallback_active"] = False
    _db_status["fallback_reason"] = None
