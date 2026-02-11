-- Create project_permissions table if missing (used by Templates / Create Template).
-- Run this in Supabase SQL Editor if you get 500 on POST /api/projects/:projectId/permissions.

CREATE TABLE IF NOT EXISTS public.project_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  role_tier TEXT NOT NULL DEFAULT 'freelancer' CHECK (role_tier IN ('admin', 'freelancer', 'guest')),
  is_protected BOOLEAN NOT NULL DEFAULT false,
  is_template BOOLEAN DEFAULT false,

  can_view_dashboard BOOLEAN NOT NULL DEFAULT false,
  can_view_expenses BOOLEAN NOT NULL DEFAULT false,
  can_view_income BOOLEAN NOT NULL DEFAULT false,
  can_view_chat BOOLEAN NOT NULL DEFAULT false,
  can_view_team BOOLEAN NOT NULL DEFAULT false,
  can_view_videos BOOLEAN NOT NULL DEFAULT false,
  can_view_settings BOOLEAN NOT NULL DEFAULT false,
  can_manage_team BOOLEAN NOT NULL DEFAULT false,
  can_manage_settings BOOLEAN NOT NULL DEFAULT false,
  can_view_economy BOOLEAN NOT NULL DEFAULT false,
  can_view_wallet BOOLEAN NOT NULL DEFAULT false,
  can_approve_payouts BOOLEAN NOT NULL DEFAULT false,
  can_execute_payouts BOOLEAN NOT NULL DEFAULT false,
  can_complete_videos BOOLEAN NOT NULL DEFAULT false,
  can_create_videos BOOLEAN NOT NULL DEFAULT false,
  can_edit_videos BOOLEAN NOT NULL DEFAULT false,
  can_delete_videos BOOLEAN NOT NULL DEFAULT false,
  can_move_videos BOOLEAN NOT NULL DEFAULT false,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(project_id, role)
);

CREATE INDEX IF NOT EXISTS idx_project_permissions_project_id
  ON public.project_permissions(project_id);

COMMENT ON TABLE public.project_permissions IS 'Permission templates and role definitions per project.';
