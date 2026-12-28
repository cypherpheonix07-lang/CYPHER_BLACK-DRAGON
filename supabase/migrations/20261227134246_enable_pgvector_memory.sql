-- Enable pgvector in the dedicated `extensions` schema and add a 128-D vector
-- column + HNSW cosine index to `public.memory_entries`.
-- Idempotent: safe to re-run in Supabase SQL Editor or via Supabase CLI.
--
-- Prerequisites:
--   - Apply `20261227134107_init_aether_schema_rls.sql` first.
--   - Existing `public.memory_entries.embedding` (JSON) remains intact for SQLite
--     parity and automatic fallback when pgvector is absent or embedding_vec is NULL.

BEGIN;

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

ALTER TABLE public.memory_entries
    ADD COLUMN IF NOT EXISTS embedding_vec extensions.vector(128);

CREATE INDEX IF NOT EXISTS ix_memory_entries_embedding_vec_hnsw
    ON public.memory_entries
    USING hnsw (embedding_vec extensions.vector_cosine_ops);

-- Optional manual backfill for pre-existing rows migrated from SQLite JSON embeddings
-- (only run when rows contain valid 128-element numeric JSON arrays):
--
-- UPDATE public.memory_entries
-- SET embedding_vec = (embedding::text)::extensions.vector(128)
-- WHERE embedding_vec IS NULL
--   AND json_typeof(embedding) = 'array'
--   AND json_array_length(embedding) = 128;

COMMIT;
