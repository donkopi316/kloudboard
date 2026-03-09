-- Add detailed Board action permissions to project_permissions
-- so that the Edit Template Board section checkboxes persist.

ALTER TABLE public.project_permissions
  ADD COLUMN IF NOT EXISTS can_assign_members BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_archive_videos BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_duplicate_videos BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_set_deadlines BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_set_priority BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_manage_stages BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_bulk_actions BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_add_comments BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_manage_files BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.project_permissions.can_assign_members IS 'Assign team members to board items.';
COMMENT ON COLUMN public.project_permissions.can_archive_videos IS 'Archive board items.';
COMMENT ON COLUMN public.project_permissions.can_duplicate_videos IS 'Duplicate board items.';
COMMENT ON COLUMN public.project_permissions.can_set_deadlines IS 'Set deadlines on board items.';
COMMENT ON COLUMN public.project_permissions.can_set_priority IS 'Set priority on board items.';
COMMENT ON COLUMN public.project_permissions.can_manage_stages IS 'Manage board stages (create, rename, reorder, delete).';
COMMENT ON COLUMN public.project_permissions.can_bulk_actions IS 'Use bulk actions on board items.';
COMMENT ON COLUMN public.project_permissions.can_add_comments IS 'Add comments on board items.';
COMMENT ON COLUMN public.project_permissions.can_manage_files IS 'Manage file attachments on board items.';
