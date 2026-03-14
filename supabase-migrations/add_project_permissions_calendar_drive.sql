-- Add Calendar, Drive, and Templates page-level permissions to project_permissions
-- so that the Edit Template modal can persist Calendar, Drive, and Templates toggles.

ALTER TABLE public.project_permissions
  ADD COLUMN IF NOT EXISTS can_view_revenue BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_view_calendar BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_view_drive BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_view_templates BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.project_permissions.can_view_revenue IS 'Whether this role can view revenue figures (e.g. in dashboard platform performance).';
COMMENT ON COLUMN public.project_permissions.can_view_calendar IS 'Whether this role can access the Calendar page and its features.';
COMMENT ON COLUMN public.project_permissions.can_view_drive IS 'Whether this role can access the Drive page and its features.';
COMMENT ON COLUMN public.project_permissions.can_view_templates IS 'Whether this role can access the Templates section and manage board templates.';

-- Board detailed permissions (Assign team members, Archive, Duplicate, Set deadlines, etc.)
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

-- Templates detailed permissions (View, Create, Edit, Delete, Apply)
ALTER TABLE public.project_permissions
  ADD COLUMN IF NOT EXISTS can_templates_view BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_templates_create BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_templates_edit BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_templates_delete BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_templates_apply BOOLEAN NOT NULL DEFAULT false;

-- My Earnings detailed permissions (View stats, chart, tasks, history, Request payouts)
ALTER TABLE public.project_permissions
  ADD COLUMN IF NOT EXISTS can_wallet_view_stats BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_wallet_view_chart BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_wallet_view_tasks BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_wallet_view_history BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_request_payout BOOLEAN NOT NULL DEFAULT false;

-- Calendar detailed permissions (View schedule, Create/Edit/Delete events, View deadlines, etc.)
ALTER TABLE public.project_permissions
  ADD COLUMN IF NOT EXISTS can_calendar_view_schedule BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_calendar_create_events BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_calendar_edit_events BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_calendar_delete_events BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_calendar_manage_publishing BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_calendar_view_subscriptions BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_calendar_view_expenses BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_calendar_view_deadlines BOOLEAN NOT NULL DEFAULT false;

-- Drive detailed permissions (View files, Upload, Download, Delete, Create folders, Manage folders, Share)
ALTER TABLE public.project_permissions
  ADD COLUMN IF NOT EXISTS can_drive_view_files BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_drive_upload_files BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_drive_download_files BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_drive_delete_files BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_drive_create_folders BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_drive_manage_folders BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_drive_share_files BOOLEAN NOT NULL DEFAULT false;
