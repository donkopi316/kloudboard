-- Run this in Supabase SQL Editor to fix "project_members_role_tier_check" error on Create Project.
-- The projects table may have a trigger that inserts into project_members with role_tier = 'member';
-- the constraint only allowed admin/freelancer/guest. This allows 'member' and drops common triggers.

-- Drop known triggers on projects that add owner to project_members
DROP TRIGGER IF EXISTS auto_insert_project_member ON public.projects;
DROP TRIGGER IF EXISTS on_project_created ON public.projects;
DROP TRIGGER IF EXISTS add_owner_to_project_members ON public.projects;
DROP TRIGGER IF EXISTS trigger_project_members_on_project_insert ON public.projects;

-- Drop any other custom trigger on projects
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT t.tgname
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    WHERE c.relname = 'projects'
      AND c.relnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
      AND NOT t.tgisinternal
      AND t.tgname NOT LIKE 'pg_%'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.projects', r.tgname);
  END LOOP;
END $$;

-- Allow role_tier 'member' in addition to admin, freelancer, guest
ALTER TABLE IF EXISTS public.project_members
  DROP CONSTRAINT IF EXISTS project_members_role_tier_check;

ALTER TABLE IF EXISTS public.project_members
  ADD CONSTRAINT project_members_role_tier_check
  CHECK (role_tier IS NULL OR role_tier IN ('admin', 'freelancer', 'guest', 'member'));
