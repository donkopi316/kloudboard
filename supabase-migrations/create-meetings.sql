-- ============================================================================
-- MEETINGS: meetings + meeting_attendees
-- ============================================================================
-- Run this in Supabase Dashboard → SQL Editor, or apply via your migration flow.
-- Fixes: "Could not find the 'organizer_id' column of 'meetings' in the schema cache"
-- ============================================================================

-- If meetings table already exists, add any missing columns the backend expects
-- (so later CREATE INDEX and policies don't fail with "column does not exist")
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'meetings') THEN
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'organizer_id') THEN
    ALTER TABLE public.meetings ADD COLUMN organizer_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'scheduled_for') THEN
    ALTER TABLE public.meetings ADD COLUMN scheduled_for timestamptz NOT NULL DEFAULT now();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'description') THEN
    ALTER TABLE public.meetings ADD COLUMN description text;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'google_meet_url') THEN
    ALTER TABLE public.meetings ADD COLUMN google_meet_url text;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'meet_link') THEN
    ALTER TABLE public.meetings ADD COLUMN meet_link text NOT NULL DEFAULT '';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'created_at') THEN
    ALTER TABLE public.meetings ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'sync_status') THEN
    ALTER TABLE public.meetings ADD COLUMN sync_status text DEFAULT 'active' CHECK (sync_status IN ('active', 'deleted'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'start_time') THEN
    ALTER TABLE public.meetings ADD COLUMN start_time timestamptz NOT NULL DEFAULT now();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'end_time') THEN
    ALTER TABLE public.meetings ADD COLUMN end_time timestamptz NOT NULL DEFAULT now();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'meetings' AND column_name = 'created_by') THEN
    ALTER TABLE public.meetings ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  organizer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  scheduled_for timestamptz NOT NULL,
  start_time timestamptz NOT NULL DEFAULT now(),
  end_time timestamptz NOT NULL DEFAULT now(),
  meet_link text NOT NULL DEFAULT '',
  google_meet_url text,
  sync_status text DEFAULT 'active' CHECK (sync_status IN ('active', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meetings_project_id ON public.meetings (project_id);
CREATE INDEX IF NOT EXISTS idx_meetings_organizer_id ON public.meetings (organizer_id);
CREATE INDEX IF NOT EXISTS idx_meetings_scheduled_for ON public.meetings (scheduled_for);

COMMENT ON TABLE public.meetings IS 'Project meetings (calendar).';

-- meeting_attendees for relation used by backend getMeetings
CREATE TABLE IF NOT EXISTS public.meeting_attendees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(meeting_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_meeting_attendees_meeting_id ON public.meeting_attendees (meeting_id);
CREATE INDEX IF NOT EXISTS idx_meeting_attendees_user_id ON public.meeting_attendees (user_id);

COMMENT ON TABLE public.meeting_attendees IS 'Meeting attendees (invitees).';

-- RLS so service role can manage; optional policies for authenticated reads
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_attendees ENABLE ROW LEVEL SECURITY;

-- Allow project members (and owner) to read meetings for their project
DROP POLICY IF EXISTS "Project members can select meetings" ON public.meetings;
CREATE POLICY "Project members can select meetings"
  ON public.meetings FOR SELECT TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = meetings.project_id AND pm.user_id = auth.uid())
    )
  );

-- Allow project members to insert meetings (organizer_id = auth.uid() enforced by app)
DROP POLICY IF EXISTS "Project members can insert meetings" ON public.meetings;
CREATE POLICY "Project members can insert meetings"
  ON public.meetings FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND organizer_id = auth.uid()
    AND (
      EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = project_id AND pm.user_id = auth.uid())
    )
  );

-- Allow project members to update/delete meetings (simplified; tighten in app if needed)
DROP POLICY IF EXISTS "Project members can update meetings" ON public.meetings;
CREATE POLICY "Project members can update meetings"
  ON public.meetings FOR UPDATE TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = meetings.project_id AND pm.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Project members can delete meetings" ON public.meetings;
CREATE POLICY "Project members can delete meetings"
  ON public.meetings FOR DELETE TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = meetings.project_id AND pm.user_id = auth.uid())
    )
  );

-- meeting_attendees: allow reading/inserting for project members
DROP POLICY IF EXISTS "Project members can select meeting_attendees" ON public.meeting_attendees;
CREATE POLICY "Project members can select meeting_attendees"
  ON public.meeting_attendees FOR SELECT TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.meetings m
      WHERE m.id = meeting_id
      AND (
        EXISTS (SELECT 1 FROM public.projects p WHERE p.id = m.project_id AND p.user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = m.project_id AND pm.user_id = auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Project members can insert meeting_attendees" ON public.meeting_attendees;
CREATE POLICY "Project members can insert meeting_attendees"
  ON public.meeting_attendees FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.meetings m
      WHERE m.id = meeting_id
      AND (
        EXISTS (SELECT 1 FROM public.projects p WHERE p.id = m.project_id AND p.user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = m.project_id AND pm.user_id = auth.uid())
      )
    )
  );

-- Service role bypasses RLS; backend uses getServiceClient() for createMeeting.
