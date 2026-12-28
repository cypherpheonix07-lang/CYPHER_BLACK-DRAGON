-- AETHER Private Supabase Storage Buckets (Manual SQL Editor or privileged CLI apply)
-- Idempotent creation: safe to re-run without overwriting existing bucket settings.
--
-- Security model:
--   - All buckets are PRIVATE (public = false).
--   - Zero storage.objects policies are created for anon or authenticated roles,
--     so unauthenticated/browser clients cannot list, read, write, or delete objects.
--   - Future note: if AETHER ever migrates uploads from backend-only secret/service
--     access to end-user Supabase Auth clients, upsert operations require ALL THREE
--     storage.objects policies (INSERT + SELECT + UPDATE) scoped with TO authenticated
--     and ownership checks using (select auth.uid()) — never raw_user_meta_data.

BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    (
        'aether-voice-clones',
        'aether-voice-clones',
        false,
        26214400,
        ARRAY[
            'audio/mpeg',
            'audio/wav',
            'audio/x-wav',
            'audio/mp4',
            'audio/m4a',
            'audio/ogg',
            'audio/webm',
            'audio/flac'
        ]
    ),
    (
        'aether-exports',
        'aether-exports',
        false,
        52428800,
        ARRAY[
            'application/json',
            'text/csv',
            'text/markdown',
            'text/plain',
            'application/pdf',
            'application/zip'
        ]
    ),
    (
        'aether-media',
        'aether-media',
        false,
        20971520,
        ARRAY[
            'image/png',
            'image/jpeg',
            'image/webp',
            'image/gif',
            'application/pdf'
        ]
    )
ON CONFLICT (id) DO NOTHING;

COMMIT;
