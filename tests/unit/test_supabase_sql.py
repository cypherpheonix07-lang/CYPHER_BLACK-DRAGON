"""Offline unit tests for Supabase SQL migrations, RLS lockout, Storage buckets, and Alembic env.py."""

from __future__ import annotations

import importlib.util
import re
from pathlib import Path
from types import SimpleNamespace

from scripts.generate_supabase_sql import ALEMBIC_HEAD_REVISION, generate_supabase_init_sql
from services.aether_core.db.base import Base
import services.aether_core.db.models  # noqa: F401

ROOT = Path(__file__).resolve().parents[2]
SUPABASE_MIGRATIONS = ROOT / "supabase" / "migrations"
BUCKETS_SQL = ROOT / "supabase" / "storage" / "buckets.sql"
ALEMBIC_ENV_PY = ROOT / "services" / "aether_core" / "db" / "migrations" / "env.py"


def _strip_sql_comments(sql: str) -> str:
    return "\n".join(
        line for line in sql.lstrip("\ufeff").splitlines() if not line.lstrip().startswith("--")
    )


def _load_alembic_env_module():
    spec = importlib.util.spec_from_file_location("aether_alembic_env_test", ALEMBIC_ENV_PY)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_generated_init_sql_covers_all_orm_tables_and_locks_down_rls() -> None:
    sql = generate_supabase_init_sql()
    init_files = sorted(SUPABASE_MIGRATIONS.glob("*_init_aether_schema_rls.sql"))
    assert len(init_files) == 1, f"Expected exactly 1 init migration file, found: {init_files}"
    disk_sql = init_files[0].read_text(encoding="utf-8").replace("\r\n", "\n")
    assert disk_sql == sql

    body = _strip_sql_comments(sql)
    orm_tables = sorted(Base.metadata.tables.keys())
    assert len(orm_tables) == 33

    for tbl in orm_tables:
        assert f"CREATE TABLE IF NOT EXISTS public.{tbl} (" in body
    assert "CREATE TABLE IF NOT EXISTS public.alembic_version (" in body
    assert f"SELECT '{ALEMBIC_HEAD_REVISION}'" in body

    for tbl in [*orm_tables, "alembic_version"]:
        assert f"ALTER TABLE public.{tbl} ENABLE ROW LEVEL SECURITY;" in body
        assert f"REVOKE ALL ON TABLE public.{tbl} FROM PUBLIC, anon, authenticated;" in body

    assert re.search(r"\bGRANT\b", body, flags=re.IGNORECASE) is None
    assert re.search(r"\bCREATE\s+POLICY\b", body, flags=re.IGNORECASE) is None


def test_enable_pgvector_memory_migration() -> None:
    pgvec_files = sorted(SUPABASE_MIGRATIONS.glob("*_enable_pgvector_memory.sql"))
    assert len(pgvec_files) == 1, f"Expected exactly 1 pgvector migration file, found: {pgvec_files}"
    raw = pgvec_files[0].read_text(encoding="utf-8")
    assert not raw.startswith("\ufeff"), "Migration SQL must not contain a UTF-8 BOM"
    body = _strip_sql_comments(raw)

    assert "CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;" in body
    assert "ALTER TABLE public.memory_entries" in body
    assert "ADD COLUMN IF NOT EXISTS embedding_vec extensions.vector(128);" in body
    assert re.search(r"CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS\s+\S+\s+ON\s+public\.memory_entries", body)
    assert "using hnsw" in body.lower()
    assert "extensions.vector_cosine_ops" in body
    assert re.search(r"\bGRANT\b", body, flags=re.IGNORECASE) is None


def test_storage_buckets_are_private_with_zero_anon_or_auth_policies() -> None:
    assert BUCKETS_SQL.exists()
    body = _strip_sql_comments(BUCKETS_SQL.read_text(encoding="utf-8"))

    for bucket in ("aether-voice-clones", "aether-exports", "aether-media"):
        assert f"'{bucket}'" in body
    assert body.count("false") >= 3
    assert "ON CONFLICT (id) DO NOTHING;" in body
    assert re.search(r"\bCREATE\s+POLICY\b", body, flags=re.IGNORECASE) is None
    assert re.search(r"\bstorage\.objects\b", body, flags=re.IGNORECASE) is None
    assert re.search(r"\bGRANT\b", body, flags=re.IGNORECASE) is None


def test_alembic_env_url_preference_normalization_and_pooler_args() -> None:
    env_mod = _load_alembic_env_module()

    cfg_direct = SimpleNamespace(
        database_direct_url="postgresql://user:pass@db.proj.supabase.co:5432/postgres",
        database_url="postgres://user:pass@aws-0.pooler.supabase.com:6543/postgres",
    )
    assert (
        env_mod._sync_url(cfg_direct)
        == "postgresql+psycopg://user:pass@db.proj.supabase.co:5432/postgres"
    )

    cfg_fallback = SimpleNamespace(
        database_direct_url="",
        database_url="sqlite+aiosqlite:///./data/aether.db",
    )
    assert env_mod._sync_url(cfg_fallback) == "sqlite:///./data/aether.db"

    assert (
        env_mod.normalize_sync_db_url("postgres://u:p@host:5432/db")
        == "postgresql+psycopg://u:p@host:5432/db"
    )
    assert (
        env_mod.normalize_sync_db_url("postgresql://u:p@host:5432/db")
        == "postgresql+psycopg://u:p@host:5432/db"
    )
    assert (
        env_mod.normalize_sync_db_url("postgresql+asyncpg://u:p@host:5432/db")
        == "postgresql+psycopg://u:p@host:5432/db"
    )
    assert (
        env_mod.normalize_sync_db_url("postgresql+psycopg://u:p@host:6543/db")
        == "postgresql+psycopg://u:p@host:6543/db"
    )

    pooler_port = "postgresql+psycopg://u:p@host:6543/postgres"
    pooler_host = "postgresql+psycopg://u:p@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"
    direct_url = "postgresql+psycopg://u:p@db.proj.supabase.co:5432/postgres"
    assert env_mod.is_supavisor_pooler_url(pooler_port) is True
    assert env_mod.is_supavisor_pooler_url(pooler_host) is True
    assert env_mod.is_supavisor_pooler_url(direct_url) is False
    assert env_mod.get_migration_connect_args(pooler_port) == {"prepare_threshold": None}
    assert env_mod.get_migration_connect_args(pooler_host) == {"prepare_threshold": None}
    assert env_mod.get_migration_connect_args(direct_url) == {}
    assert env_mod.get_migration_connect_args("sqlite:///./data/aether.db") == {}
