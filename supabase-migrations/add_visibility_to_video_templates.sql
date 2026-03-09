-- Add visibility to video_templates so "Save as template" (Workspace / Private / etc.) is persisted
-- and displayed correctly in My Templates.

ALTER TABLE public.video_templates
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private';

COMMENT ON COLUMN public.video_templates.visibility IS 'Template visibility: private, workspace, shared, or marketplace.';
