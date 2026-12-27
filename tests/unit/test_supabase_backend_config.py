"""Offline unit tests for Supabase backend config, DB pool/fallback, capabilities, and memory search."""

from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.pool import NullPool

from services.aether_core.ai import memory as memory_mod
from services.aether_core.app import create_app
from services.aether_core.config import Settings, normalize_database_url, sanitize_db_url
from services.aether_core.db import base as db_base
from services.aether_core.db.models import MemoryEntry, User


def test_url_normalization_and_sanitization() -> None:
    assert normalize_database_url("postgres://u:p@host:5432/db") == "postgresql+psycopg://u:p@host:5432/db"
    assert normalize_database_url("postgresql://u:p@host:5432/db") == "postgresql+psycopg://u:p@host:5432/db"
    assert (
        normalize_database_url("postgresql+psycopg://u:p@host:6543/db")
        == "postgresql+psycopg://u:p@host:6543/db"
    )
    assert normalize_database_url("sqlite+aiosqlite:///./data/aether.db") == "sqlite+aiosqlite:///./data/aether.db"

    masked = sanitize_db_url(
        "postgresql+psycopg://postgres.ref:UltraSecretPw!@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?password=leak"
    )
    assert "UltraSecretPw!" not in masked
    assert "leak" not in masked
    assert "postgres.ref:***@" in masked
    assert "password=***" in masked


def test_supabase_publishable_key_rejects_secret_prefix(caplog: pytest.LogCaptureFixture) -> None:
    fake_secret = "sb_secret_" + "unit_test_dummy_value"
    with caplog.at_level("WARNING", logger="aether.config"):
        cfg = Settings(
            AETHER_ENV="test",
            SUPABASE_URL="https://example.supabase.co",
            SUPABASE_PUBLISHABLE_KEY=fake_secret,
        )
    assert cfg.supabase_publishable_key_misconfigured is True
    assert cfg.effective_supabase_publishable_key == ""
    assert cfg.supabase_configured is False
    assert cfg.supabase_project_host == "example.supabase.co"
    assert fake_secret not in caplog.text


def test_supavisor_6543_uses_nullpool_and_disables_prepared_statements() -> None:
    url, kwargs, backend, pool_mode = db_base._build_engine_spec(
        "postgres://postgres.proj:secret@aws-0-us-east-1.pooler.supabase.com:6543/postgres"
    )
    assert url.startswith("postgresql+psycopg://")
    assert backend == "supabase_postgres"
    assert pool_mode == "transaction_pooler"
    assert kwargs["poolclass"] is NullPool
    assert kwargs["connect_args"]["prepare_threshold"] is None
    assert kwargs["connect_args"]["sslmode"] == "require"

    _, direct_kwargs, direct_backend, direct_mode = db_base._build_engine_spec(
        "postgresql://postgres:secret@db.proj.supabase.co:5432/postgres"
    )
    assert direct_backend == "supabase_postgres"
    assert direct_mode == "direct_pooled"
    assert direct_kwargs["pool_pre_ping"] is True
    assert direct_kwargs["pool_recycle"] == 300
    assert direct_kwargs["connect_args"]["sslmode"] == "require"


@pytest.mark.asyncio
async def test_init_db_postgres_fail_fast_sanitizes_password(monkeypatch: pytest.MonkeyPatch) -> None:
    await db_base.close_db()
    secret_pw = "TopSecretPgPass_98765"
    pg_url = f"postgresql+psycopg://postgres.proj:{secret_pw}@aws-0-us-east-1.pooler.supabase.com:6543/postgres"

    class BrokenConnectCtx:
        async def __aenter__(self):
            raise OSError(f"connection failed for {pg_url} (password={secret_pw})")

        async def __aexit__(self, *args):
            return False

    fake_engine = MagicMock()
    fake_engine.connect = MagicMock(return_value=BrokenConnectCtx())
    fake_engine.dispose = AsyncMock()
    monkeypatch.setattr(db_base, "create_async_engine", lambda *a, **kw: fake_engine)

    cfg = Settings(
        AETHER_ENV="test",
        DATABASE_URL=pg_url,
        AETHER_DB_FALLBACK_SQLITE=False,
    )
    with pytest.raises(RuntimeError) as exc_info:
        await db_base.init_db(pg_url, settings=cfg)

    msg = str(exc_info.value)
    assert secret_pw not in msg
    assert "***" in msg
    assert db_base.get_db_status()["backend"] == "uninitialized"
    await db_base.close_db()


@pytest.mark.asyncio
async def test_init_db_postgres_opt_in_sqlite_fallback(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    await db_base.close_db()
    secret_pw = "FallbackSecret_4321"
    pg_url = f"postgresql+psycopg://postgres:{secret_pw}@db.proj.supabase.co:5432/postgres"
    fallback_db = tmp_path / "fallback_aether.db"
    fallback_url = f"sqlite+aiosqlite:///{fallback_db.as_posix()}"

    real_create = db_base.create_async_engine

    class BrokenConnectCtx:
        async def __aenter__(self):
            raise OSError(f"unreachable {secret_pw}")

        async def __aexit__(self, *args):
            return False

    def fake_create(url: str, *args, **kwargs):
        if url.startswith("postgresql"):
            eng = MagicMock()
            eng.connect = MagicMock(return_value=BrokenConnectCtx())
            eng.dispose = AsyncMock()
            return eng
        return real_create(url, *args, **kwargs)

    monkeypatch.setattr(db_base, "create_async_engine", fake_create)

    cfg = Settings(
        AETHER_ENV="test",
        DATABASE_URL=pg_url,
        AETHER_DB_FALLBACK_SQLITE=True,
    )
    await db_base.init_db(pg_url, settings=cfg, fallback_sqlite_url=fallback_url)

    status = db_base.get_db_status()
    assert status["backend"] == "sqlite"
    assert status["fallback_active"] is True
    assert status["fallback_reason"] is not None
    assert secret_pw not in status["fallback_reason"]
    assert fallback_db.exists()
    await db_base.close_db()


@pytest.mark.asyncio
async def test_ready_and_capabilities_expose_safe_database_status(tmp_path: Path) -> None:
    await db_base.close_db()
    db_file = tmp_path / "caps_test.db"
    secret_key = "sb_secret_" + "must_never_appear_in_response"
    pub_key = "sb_publishable_" + "unit_test_public_key"
    cfg = Settings(
        AETHER_ENV="test",
        DATABASE_URL=f"sqlite+aiosqlite:///{db_file.as_posix()}",
        SUPABASE_URL="https://demo-proj.supabase.co",
        SUPABASE_PUBLISHABLE_KEY=pub_key,
        SUPABASE_SECRET_KEY=secret_key,
        SUPABASE_STORAGE_ENABLED=True,
    )
    app = create_app(cfg)
    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            ready = await client.get("/ready")
            assert ready.status_code == 200
            rbody = ready.json()
            assert rbody["database_backend"] == "sqlite"
            assert rbody["database_fallback_active"] is False
            assert rbody["supabase_configured"] is True

            caps = await client.get("/api/v1/system/capabilities")
            assert caps.status_code == 200
            cbody = caps.json()
            assert cbody["providers"]["supabase_configured"] is True
            db_info = cbody["database"]
            assert db_info["backend"] == "sqlite"
            assert db_info["pool_mode"] == "sqlite_wal"
            assert db_info["fallback_active"] is False
            assert db_info["supabase_configured"] is True
            assert db_info["supabase_storage_enabled"] is True
            assert db_info["supabase_secret_set"] is True
            assert db_info["supabase_url_reachable"] is None
            assert db_info["supabase_project_host"] == "demo-proj.supabase.co"

            raw = ready.text + caps.text
            assert secret_key not in raw
            assert pub_key not in raw
    await db_base.close_db()


@pytest.mark.asyncio
async def test_memory_search_sqlite_and_pgvector_fallback(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    await db_base.close_db()
    db_file = tmp_path / "memory_test.db"
    await db_base.init_db(f"sqlite+aiosqlite:///{db_file.as_posix()}")
    factory = db_base.get_session_factory()
    async with factory() as session:
        user = User(email="mem@aether.local", username="memop")
        session.add(user)
        await session.flush()
        emb = memory_mod.compute_local_embedding("obsidian holographic command centre")
        entry = MemoryEntry(
            user_id=user.id,
            title="HUD Theme",
            content="Operator prefers obsidian holographic command centre palette",
            embedding=emb,
            user_approved=True,
        )
        session.add(entry)
        await session.commit()

        hits = await memory_mod.search_memories(session, user_id=user.id, query="obsidian command centre")
        assert len(hits) == 1
        assert hits[0][0].title == "HUD Theme"
        assert hits[0][1] > 0.2

        # Simulate PostgreSQL dialect where pgvector query fails -> seamless NumPy fallback
        monkeypatch.setattr(memory_mod, "_is_postgres_session", lambda _db: True)
        monkeypatch.setattr(
            memory_mod,
            "_search_memories_pgvector",
            AsyncMock(return_value=None),
        )
        pg_fallback_hits = await memory_mod.search_memories(session, user_id=user.id, query="obsidian command centre")
        assert len(pg_fallback_hits) == 1
        assert pg_fallback_hits[0][0].id == entry.id

    await db_base.close_db()


@pytest.mark.asyncio
async def test_memory_pgvector_query_uses_parameterized_cosine() -> None:
    captured: dict = {}

    class NestedCtx:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

    fake_entry = SimpleNamespace(
        id="mem-1",
        title="Vector Entry",
        content="Stored inside pgvector HNSW index",
    )

    class FakeSession:
        def get_bind(self):
            return SimpleNamespace(dialect=SimpleNamespace(name="postgresql"))

        def begin_nested(self):
            return NestedCtx()

        async def execute(self, stmt, params=None):
            if params is not None:
                captured["sql"] = str(stmt)
                captured["params"] = params
                return SimpleNamespace(all=lambda: [("mem-1", 0.91)])
            return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: [fake_entry]))

    q_vec = memory_mod.compute_local_embedding("pgvector HNSW index")
    res = await memory_mod._search_memories_pgvector(
        FakeSession(),  # type: ignore[arg-type]
        user_id="user-1",
        q_vec=q_vec,
        q_terms={"pgvector", "hnsw", "index"},
        top_k=3,
        only_approved=True,
    )
    assert res is not None and len(res) == 1
    assert ":qvec" in captured["sql"]
    assert ":user_id" in captured["sql"]
    assert "user_approved IS TRUE" in captured["sql"]
    assert "extensions.vector" in captured["sql"]
    assert captured["params"]["user_id"] == "user-1"
    assert res[0][1] == round(0.7 * 0.91 + 0.3 * 1.0, 4)
