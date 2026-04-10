-- Mirror of backend migration: unified social analytics (platform_metrics + social_tiktok_videos).
-- See kloudboard-backend/supabase/migrations/20260403_unified_social_analytics.sql

ALTER TABLE public.social_channel_stats
  ADD COLUMN IF NOT EXISTS platform_metrics jsonb DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_social_channel_stats_platform_metrics
  ON public.social_channel_stats USING gin (platform_metrics)
  WHERE platform_metrics IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.social_tiktok_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES public.social_connections(id) ON DELETE CASCADE,
  video_id text NOT NULL,
  title text,
  cover_url text,
  share_url text,
  video_created_at timestamptz,
  duration_sec integer,
  view_count bigint NOT NULL DEFAULT 0,
  like_count bigint NOT NULL DEFAULT 0,
  comment_count bigint NOT NULL DEFAULT 0,
  share_count bigint NOT NULL DEFAULT 0,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  CONSTRAINT uq_social_tiktok_videos_connection_video UNIQUE (connection_id, video_id)
);

CREATE INDEX IF NOT EXISTS idx_social_tiktok_videos_connection
  ON public.social_tiktok_videos (connection_id, fetched_at DESC);

ALTER TABLE public.social_tiktok_videos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own social_tiktok_videos" ON public.social_tiktok_videos;
CREATE POLICY "Users can read own social_tiktok_videos"
  ON public.social_tiktok_videos FOR SELECT
  USING (
    connection_id IN (
      SELECT id FROM public.social_connections WHERE user_id = auth.uid()
    )
  );
