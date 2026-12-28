# AETHER Supabase Setup & Verification Guide

AETHER uses a **fail-closed direct-Postgres model**:

- All 33 ORM tables live in `public` with **Row Level Security enabled**, **zero policies**, and **`REVOKE ALL ... FROM PUBLIC, anon, authenticated`** so the Supabase Data API (PostgREST) exposes nothing to unauthenticated or browser clients.
- AETHER's FastAPI backend performs local Argon2id/JWT authentication and connects directly via Postgres (`postgresql+psycopg://...`).
- Storage buckets are created as **private** (`public = false`) with zero `anon`/`authenticated` `storage.objects` policies.

## 1. Apply SQL in Order

Run these files sequentially in the **Supabase Dashboard → SQL Editor** (or via linked CLI):

1. `supabase/migrations/20261227134107_init_aether_schema_rls.sql`
   - Creates all 33 ORM tables in foreign-key dependency order, seeds `public.alembic_version` to `7c3e9a1f4b28`, enables RLS on all 33 tables + `alembic_version`, and revokes privileges from `PUBLIC`, `anon`, and `authenticated`.
2. `supabase/migrations/20261227134246_enable_pgvector_memory.sql`
   - Enables `vector` in the `extensions` schema, adds `public.memory_entries.embedding_vec extensions.vector(128)`, and builds an HNSW cosine index (`extensions.vector_cosine_ops`).
   - Includes a commented SQL backfill snippet for pre-existing 128-element JSON embeddings.
3. `supabase/storage/buckets.sql`
   - Creates private buckets `aether-voice-clones` (25 MiB), `aether-exports` (50 MiB), and `aether-media` (20 MiB) with `ON CONFLICT (id) DO NOTHING`.

## 2. Configure Root `.env` Connection Strings

Never commit real credentials or place database/secret keys in `VITE_*` variables.

- **Runtime (`DATABASE_URL`) — Supavisor Transaction Pooler (`:6543`):**
  ```env
  DATABASE_URL=postgresql+psycopg://postgres.<project-ref>:<db-password>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require
  ```
  AETHER automatically configures `NullPool` and `prepare_threshold=None` for `:6543` / `pooler.supabase.com` URLs.
- **DDL / Alembic Migrations (`DATABASE_DIRECT_URL`) — Direct Postgres (`:5432`):**
  ```env
  DATABASE_DIRECT_URL=postgresql+psycopg://postgres:<db-password>@db.<project-ref>.supabase.co:5432/postgres?sslmode=require
  ```
  `services/aether_core/db/migrations/env.py` prefers `DATABASE_DIRECT_URL` over `DATABASE_URL` when set, normalizes `postgres://` / `postgresql://` / `+asyncpg` to `postgresql+psycopg://`, strips `+aiosqlite`, and warns if pointed at `:6543` / `pooler.supabase.com`.

## 3. Verify Schema, Advisors, and Data API Lockout

1. **Alembic revision parity:**
   ```powershell
   .venv\Scripts\python.exe -m alembic current
   ```
   Expected output: `7c3e9a1f4b28 (head)`.

2. **Schema drift check (offline):**
   ```powershell
   .venv\Scripts\python.exe scripts/generate_supabase_sql.py --check supabase/migrations/20261227134107_init_aether_schema_rls.sql
   ```
   When `services/aether_core/db/models.py` changes, update `ALEMBIC_HEAD_REVISION` in `scripts/generate_supabase_sql.py` and re-run with `--out supabase/migrations/20261227134107_init_aether_schema_rls.sql` (or create a new CLI migration via `supabase migration new <name>`).

3. **Supabase Security & Performance Advisors:**
   - Open **Supabase Dashboard → Advisors → Security / Performance**, or run:
     ```powershell
     supabase db advisors
     ```
   - Confirm zero exposed un-RLS'd tables in `public` and note that zero-policy RLS lockout is intentional for AETHER's backend-only access model.

4. **Data API lockout check (confirm zero rows exposed to publishable/`anon` key):**
   ```powershell
   curl.exe -i "https://<project-ref>.supabase.co/rest/v1/users?select=id" -H "apikey: <publishable-key>"
   ```
   Expected: HTTP `401` / `403` / `404` or permission denied (`42501`), never returning user rows.

## Future Supabase Auth / Client Storage Note

If AETHER ever shifts from direct backend Postgres access to browser/Supabase Auth clients:
- Add explicit `GRANT`s and scoped RLS policies using `TO authenticated` and `(select auth.uid()) = user_id` (both `USING` and `WITH CHECK` on `UPDATE`; never trust `raw_user_meta_data`).
- For Storage upserts, grant **all three** `storage.objects` policies (`INSERT` + `SELECT` + `UPDATE`).
