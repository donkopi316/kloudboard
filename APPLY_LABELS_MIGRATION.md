# Fix: "Feature not available / Labels feature requires database migration" (503)

## What’s wrong

The Labels feature needs two tables in your Supabase database: `project_labels` and `video_labels`. Until they exist, the app returns **503** and shows the red "Feature not available" banner when you create or assign labels.

## Fix (one-time)

1. Open **Supabase Dashboard** → your project → **SQL Editor** → **New query**.
2. Open this file in the repo: **`supabase-migrations/apply-labels.sql`**.
3. Copy its **entire** contents and paste into the SQL Editor.
4. Click **Run**.
5. You should see something like: **Success. No rows returned** (or similar).
6. Refresh your app and try creating/assigning a label again.

## If you use Supabase CLI

From the repo that has the migrations (e.g. `kloudboard-backend`):

```bash
cd /path/to/kloudboard-backend
supabase db push
```

Make sure the migrations `create_project_labels.sql`, `add_project_labels_rls.sql`, and `create_video_labels.sql` are applied.

## Verify

In Supabase SQL Editor, run:

```sql
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public' AND table_name IN ('project_labels', 'video_labels');
```

You should see two rows: `project_labels` and `video_labels`.
