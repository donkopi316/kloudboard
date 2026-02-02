-- ============================================================================
-- ASSIGNEES FEATURE: video_assignees
-- ============================================================================
-- Run this entire file in Supabase Dashboard → SQL Editor → New query.
-- Fixes: 503 on POST /api/projects/.../videos/.../assignees and "Assignees
-- feature requires video_assignees table. Run migrations."
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.video_assignees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(video_id, user_id)
);

-- Add created_at column if table exists but column is missing
DO $$ 
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'video_assignees') THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'video_assignees' AND column_name = 'created_at') THEN
      ALTER TABLE public.video_assignees ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
    END IF;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_video_assignees_video_id ON public.video_assignees (video_id);
CREATE INDEX IF NOT EXISTS idx_video_assignees_user_id ON public.video_assignees (user_id);

COMMENT ON TABLE public.video_assignees IS 'Users assigned to a video (members).';

ALTER TABLE public.video_assignees ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Project members can select video_assignees" ON public.video_assignees;
CREATE POLICY "Project members can select video_assignees"
  ON public.video_assignees FOR SELECT TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.videos v JOIN public.projects p ON p.id = v.project_id WHERE v.id = video_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.videos v JOIN public.project_members pm ON pm.project_id = v.project_id WHERE v.id = video_id AND pm.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Project members can insert video_assignees" ON public.video_assignees;
CREATE POLICY "Project members can insert video_assignees"
  ON public.video_assignees FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.videos v JOIN public.projects p ON p.id = v.project_id WHERE v.id = video_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.videos v JOIN public.project_members pm ON pm.project_id = v.project_id WHERE v.id = video_id AND pm.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Project members can delete video_assignees" ON public.video_assignees;
CREATE POLICY "Project members can delete video_assignees"
  ON public.video_assignees FOR DELETE TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.videos v JOIN public.projects p ON p.id = v.project_id WHERE v.id = video_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.videos v JOIN public.project_members pm ON pm.project_id = v.project_id WHERE v.id = video_id AND pm.user_id = auth.uid())
    )
  );
