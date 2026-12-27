"""Deterministic generator for Supabase PostgreSQL DDL + fail-closed RLS lockout SQL.

Compiles all ORM tables from ``services.aether_core.db.models`` (``Base.metadata``) using
SQLAlchemy's PostgreSQL dialect, seeds ``public.alembic_version`` to the current Alembic
revision, enables Row Level Security on every table, and revokes all privileges from
``PUBLIC``, ``anon``, and ``authenticated`` so the Supabase Data API remains locked down.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateIndex, CreateTable

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from services.aether_core.db.base import Base  # noqa: E402
import services.aether_core.db.models  # noqa: E402, F401

ALEMBIC_HEAD_REVISION = "7c3e9a1f4b28"


def _qualify_public_ddl(ddl: str, table_names: set[str]) -> str:
    """Explicitly qualify unqualified table references in compiled DDL with ``public.``."""
    out = ddl.strip()
    out = re.sub(
        r"^(CREATE TABLE IF NOT EXISTS )([\"']?)([a-z_][a-z0-9_]*)\2",
        lambda m: f"{m.group(1)}public.{m.group(2)}{m.group(3)}{m.group(2)}",
        out,
        count=1,
    )
    out = re.sub(
        r"(REFERENCES )([\"']?)([a-z_][a-z0-9_]*)\2(\s*\()",
        lambda m: (
            f"{m.group(1)}public.{m.group(2)}{m.group(3)}{m.group(2)}{m.group(4)}"
            if m.group(3) in table_names
            else m.group(0)
        ),
        out,
    )
    out = re.sub(
        r"(CREATE (?:UNIQUE )?INDEX IF NOT EXISTS (?:\"[^\"]+\"|[a-z_][a-z0-9_]*) ON )([\"']?)([a-z_][a-z0-9_]*)\2",
        lambda m: f"{m.group(1)}public.{m.group(2)}{m.group(3)}{m.group(2)}",
        out,
        count=1,
    )
    return out


def generate_supabase_init_sql() -> str:
    """Render deterministic, idempotent Supabase PostgreSQL schema + RLS lockout SQL."""
    dialect = postgresql.dialect()
    sorted_tables = list(Base.metadata.sorted_tables)
    table_name_set = {t.name for t in sorted_tables}
    all_names_sorted = sorted(table_name_set)

    lines: list[str] = [
        "-- Generated deterministically by scripts/generate_supabase_sql.py",
        f"-- Source: services/aether_core/db/models.py ({len(sorted_tables)} ORM tables)",
        f"-- Alembic revision parity: {ALEMBIC_HEAD_REVISION}",
        "-- Security model: AETHER uses local Argon2id/JWT auth and connects directly as",
        "-- Postgres. Every public table has RLS enabled with ZERO policies and explicit",
        "-- REVOKE ALL from PUBLIC, anon, and authenticated (fail-closed Data API lockout).",
        "",
        "BEGIN;",
        "",
        "-- ============================================================================",
        f"-- 1. Core AETHER Tables ({len(sorted_tables)} tables in FK dependency order)",
        "-- ============================================================================",
        "",
    ]

    for table in sorted_tables:
        ddl = str(CreateTable(table, if_not_exists=True).compile(dialect=dialect))
        lines.append(_qualify_public_ddl(ddl, table_name_set) + ";")
        for idx in sorted(table.indexes, key=lambda i: i.name or ""):
            idx_ddl = str(CreateIndex(idx, if_not_exists=True).compile(dialect=dialect))
            lines.append(_qualify_public_ddl(idx_ddl, table_name_set) + ";")
        lines.append("")

    lines.extend(
        [
            "-- ============================================================================",
            f"-- 2. Alembic Version Tracking (seeded idempotently to {ALEMBIC_HEAD_REVISION})",
            "-- ============================================================================",
            "",
            "CREATE TABLE IF NOT EXISTS public.alembic_version (",
            "\tversion_num VARCHAR(32) NOT NULL,",
            "\tCONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)",
            ");",
            "",
            "INSERT INTO public.alembic_version (version_num)",
            f"SELECT '{ALEMBIC_HEAD_REVISION}'",
            "WHERE NOT EXISTS (SELECT 1 FROM public.alembic_version);",
            "",
            "-- ============================================================================",
            "-- 3. Fail-Closed Row Level Security & Data API Role Lockout",
            f"--    ({len(all_names_sorted)} ORM tables + alembic_version)",
            "-- ============================================================================",
            "",
        ]
    )

    for name in [*all_names_sorted, "alembic_version"]:
        lines.append(f"ALTER TABLE public.{name} ENABLE ROW LEVEL SECURITY;")
        lines.append(f"REVOKE ALL ON TABLE public.{name} FROM PUBLIC, anon, authenticated;")

    lines.extend(["", "COMMIT;", ""])
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate or verify Supabase PostgreSQL schema + fail-closed RLS SQL."
    )
    parser.add_argument("--out", type=Path, help="Write generated SQL to the specified file path.")
    parser.add_argument(
        "--check",
        type=Path,
        help="Verify that the specified file matches generated SQL byte-for-byte.",
    )
    args = parser.parse_args()

    sql = generate_supabase_init_sql()

    if args.check is not None:
        if not args.check.exists():
            print(f"[FAIL] Missing SQL file: {args.check}", file=sys.stderr)
            return 1
        existing = args.check.read_text(encoding="utf-8").replace("\r\n", "\n")
        if existing != sql:
            print(
                f"[FAIL] {args.check} is out of date with services/aether_core/db/models.py. "
                f"Re-run: python scripts/generate_supabase_sql.py --out {args.check}",
                file=sys.stderr,
            )
            return 1
        print(f"[OK] {args.check} matches generated SQL ({len(Base.metadata.tables)} tables).")
        return 0

    if args.out is not None:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(sql, encoding="utf-8", newline="\n")
        print(f"[OK] Wrote {args.out} ({len(Base.metadata.tables)} tables + alembic_version).")
        return 0

    sys.stdout.write(sql)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
