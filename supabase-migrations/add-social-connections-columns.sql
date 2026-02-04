-- Add missing columns to social_connections if they don't exist.
-- Run in Supabase Dashboard → SQL Editor. Fixes PGRST204 "Could not find column" errors.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'social_connections' AND column_name = 'refresh_token') THEN
    ALTER TABLE public.social_connections ADD COLUMN refresh_token text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'social_connections' AND column_name = 'access_token') THEN
    ALTER TABLE public.social_connections ADD COLUMN access_token text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'social_connections' AND column_name = 'token_expires_at') THEN
    ALTER TABLE public.social_connections ADD COLUMN token_expires_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'social_connections' AND column_name = 'platform_user_id') THEN
    ALTER TABLE public.social_connections ADD COLUMN platform_user_id text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'social_connections' AND column_name = 'platform_username') THEN
    ALTER TABLE public.social_connections ADD COLUMN platform_username text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'social_connections' AND column_name = 'platform_display_name') THEN
    ALTER TABLE public.social_connections ADD COLUMN platform_display_name text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'social_connections' AND column_name = 'platform_avatar_url') THEN
    ALTER TABLE public.social_connections ADD COLUMN platform_avatar_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'social_connections' AND column_name = 'channel_url') THEN
    ALTER TABLE public.social_connections ADD COLUMN channel_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'social_connections' AND column_name = 'connection_error') THEN
    ALTER TABLE public.social_connections ADD COLUMN connection_error text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'social_connections' AND column_name = 'last_sync_at') THEN
    ALTER TABLE public.social_connections ADD COLUMN last_sync_at timestamptz;
  END IF;
END $$;
