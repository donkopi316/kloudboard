-- ============================================================================
-- LABELS FEATURE: project_labels + video_labels
-- ============================================================================
-- Run this entire file in Supabase Dashboard → SQL Editor → New query.
-- Fixes: "Feature not available / Labels feature requires database migration"
-- and 503 when creating or assigning labels.
-- ============================================================================

-- 1) PROJECT_LABELS table + RLS
CREATE TABLE IF NOT EXISTS public.project_labels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#6b7280',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_labels_project_id
  ON public.project_labels (project_id);

COMMENT ON TABLE public.project_labels IS 'Labels that can be assigned to videos within a project.';

ALTER TABLE IF EXISTS public.project_labels ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Project members can select project_labels" ON public.project_labels;
CREATE POLICY "Project members can select project_labels"
  ON public.project_labels FOR SELECT TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_labels.project_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = project_labels.project_id AND pm.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Project members can insert project_labels" ON public.project_labels;
CREATE POLICY "Project members can insert project_labels"
  ON public.project_labels FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_labels.project_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = project_labels.project_id AND pm.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Project members can update project_labels" ON public.project_labels;
CREATE POLICY "Project members can update project_labels"
  ON public.project_labels FOR UPDATE TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_labels.project_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = project_labels.project_id AND pm.user_id = auth.uid())
    )
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_labels.project_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = project_labels.project_id AND pm.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Project members can delete project_labels" ON public.project_labels;
CREATE POLICY "Project members can delete project_labels"
  ON public.project_labels FOR DELETE TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_labels.project_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = project_labels.project_id AND pm.user_id = auth.uid())
    )
  );

-- 2) VIDEO_LABELS table (join table: videos ↔ labels)
DROP TABLE IF EXISTS public.video_labels CASCADE;

CREATE TABLE public.video_labels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.videos(id) ON DELETE CASCADE,
  label_id uuid NOT NULL REFERENCES public.project_labels(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(video_id, label_id)
);

CREATE INDEX IF NOT EXISTS idx_video_labels_video_id ON public.video_labels (video_id);
CREATE INDEX IF NOT EXISTS idx_video_labels_label_id ON public.video_labels (label_id);

COMMENT ON TABLE public.video_labels IS 'Labels assigned to videos (many-to-many).';

ALTER TABLE public.video_labels ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Project members can select video_labels" ON public.video_labels;
CREATE POLICY "Project members can select video_labels"
  ON public.video_labels FOR SELECT TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.videos v JOIN public.projects p ON p.id = v.project_id WHERE v.id = video_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.videos v JOIN public.project_members pm ON pm.project_id = v.project_id WHERE v.id = video_id AND pm.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Project members can insert video_labels" ON public.video_labels;
CREATE POLICY "Project members can insert video_labels"
  ON public.video_labels FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.videos v JOIN public.projects p ON p.id = v.project_id WHERE v.id = video_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.videos v JOIN public.project_members pm ON pm.project_id = v.project_id WHERE v.id = video_id AND pm.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Project members can delete video_labels" ON public.video_labels;
CREATE POLICY "Project members can delete video_labels"
  ON public.video_labels FOR DELETE TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.videos v JOIN public.projects p ON p.id = v.project_id WHERE v.id = video_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.videos v JOIN public.project_members pm ON pm.project_id = v.project_id WHERE v.id = video_id AND pm.user_id = auth.uid())
    )
  );
