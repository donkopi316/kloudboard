# Handoff: Add `GET member-permissions` endpoint for the NestJS backend

## Context

The frontend fetches the current user's permissions for a given project via:

```
GET /api/projects/:projectId/member-permissions
```

Previously this was served by a Next.js API route (`app/api/projects/[projectId]/member-permissions/route.ts`) that used the Supabase **service role key** to bypass RLS and read `projects` + `project_members`. That route has been **removed** — we do not want to ship the service role key to Next.js/Amplify. All permission resolution must happen in the NestJS backend where it can use a properly-scoped DB client and RLS policies.

Frontend hook that calls this endpoint: `hooks/use-project-permissions.ts`, function `fetchPermissionsForUser` (line ~62). It is the single source of truth for the sidebar nav visibility, page access gates, and per-page `can(...)` checks used throughout the app. If this endpoint returns incorrect or empty data, users will see a degraded UI: the sidebar collapses to freelancer-tier items ("My Earnings" instead of "Economy", no Settings nav, no create-channel buttons, etc.).

## Symptom in production before this fix

Because the service role key was missing from Amplify's environment variables, `createServiceClient()` silently fell back to the anon key. RLS then blocked reading `project_members.permissions` / `role_tier`, so the route returned `{ isOwner: false, permissions: null, role_tier: null, role: null }` for **every** user — including project owners. The frontend then defaulted to `"freelancer"` tier and stripped the sidebar. This is what made production feel like a totally different app.

The fix is not "set the service role key in Amplify." The fix is "move this logic to NestJS where it belongs."

## Task

Add a `GET /projects/:projectId/member-permissions` handler to the NestJS backend (or a reasonably-close path — see "Path" below).

## Path

The frontend currently calls `/api/projects/:projectId/member-permissions`. After this handoff is complete, that path is proxied straight through to NestJS (the Next.js rewrite no longer excludes it). So the NestJS controller just needs to match that shape — almost certainly:

```ts
@Controller('projects/:projectId')
export class ProjectsController {
  @Get('member-permissions')
  async memberPermissions(
    @Param('projectId') projectId: string,
    @CurrentUser() user: AuthUser,
  ) { ... }
}
```

Whatever the existing pattern is for other `projects/:projectId/*` endpoints — follow that.

## Required behavior

### Authentication
- Standard bearer-token auth guard (same as every other authenticated endpoint).
- If unauthenticated, return **200** with `{ isOwner: false, permissions: null }`. **Do not** return 401. The frontend intentionally treats unauthenticated calls as "no permissions" to avoid error noise during early render / invite redirects / logout animations. See the old Next.js route line 36-40 for the rationale.

### Business logic

Given an authenticated `user` and a `projectId`:

1. **Look up the project row** by `id = projectId`.
   - If not found → return 200 with `{ isOwner: false, permissions: null }`. Again, not 404 — frontend UX relies on a soft response here.

2. **Owner check**: if `project.user_id === user.id`, return:
   ```json
   {
     "isOwner": true,
     "permissions": null,
     "role_tier": "owner",
     "role": "owner"
   }
   ```
   Owner returns `permissions: null` intentionally — the frontend treats `isOwner: true` as "has everything" and doesn't need the permissions object.

3. **Otherwise, look up `project_members`** where `project_id = projectId` AND `user_id = user.id`. Select `permissions`, `role_tier`, `role`.
   - If no row found → the user is not a member of this project. Return:
     ```json
     {
       "isOwner": false,
       "permissions": null,
       "role_tier": null,
       "role": null
     }
     ```
   - If a row is found → return:
     ```json
     {
       "isOwner": false,
       "permissions": <the JSONB permissions column, or null>,
       "role_tier": <the role_tier column>,
       "role": <the role column>
     }
     ```

The `permissions` field is a JSONB blob on `project_members.permissions`. Pass it through unchanged — the frontend is responsible for interpreting legacy vs modern shapes (via `lib/permissions/legacy-compat.ts`). Just return what's in the column, or `null` if it's missing / not an object.

### Response shape (complete spec)

```ts
type Response = {
  isOwner: boolean;
  permissions: Record<string, unknown> | null;
  role_tier: string | null;   // e.g. "owner" | "admin" | "member" | "freelancer" | "guest"
  role: string | null;         // legacy role column; may be the same as role_tier or a custom label
};
```

Status code: **always 200**, including the "not authenticated" and "project not found" fallbacks described above. Only return 500 on actual server errors.

## Why "always 200"

The frontend hook is called on **every page mount** by `useProjectPermissions`, including during the brief window after login when the Supabase session may not be fully propagated yet, and during invite-redirect flows where the project the user is trying to access may not yet have a member row for them. Returning 401/404 in those cases causes the hook to throw, which lights up the console with errors and blocks the UI. Soft 200 responses let the hook quietly resolve to "no access" while the real state catches up.

## DB access

Use the normal NestJS DB client/service — not a service-role client. RLS must allow a user to:
- Read `projects.user_id` for any project they might be a member or owner of (this is usually already the case)
- Read their **own** row in `project_members` (filtered by `user_id = auth.uid()`)

These are standard RLS policies. If they're not in place, add them in the same PR — that's the whole point of moving this off the service role key. **Do not reach for the service role to paper over missing policies.**

## Side effects / related concerns

- **No caching**: Must be called per-request with no HTTP cache. Permissions can change at any time (e.g. an admin edits member permissions) and the UI depends on fresh data within ~seconds. If you add a cache, it must be invalidated whenever `project_members.permissions`, `role_tier`, or `role` is written.
- **No audit log**: This is a read endpoint. Nothing to audit.
- **No realtime broadcast**: N/A.
- **Performance**: This is called on every page mount, but it's cheap (two single-row selects). Don't optimize prematurely.

## Files the implementer should look at on the backend

- The existing `projects` controller(s) — add this endpoint alongside them if possible.
- Whatever existing service loads a member row for a given `(projectId, userId)` — there's almost certainly one already, reuse it.
- The auth guard / `@CurrentUser()` decorator used by all other authenticated endpoints.

## Acceptance criteria

- [ ] `GET /api/projects/:projectId/member-permissions` returns 200 with the shape above for a project owner (`isOwner: true, role_tier: "owner"`)
- [ ] Returns 200 with the member's real `permissions`, `role_tier`, `role` for a non-owner member
- [ ] Returns 200 with `{ isOwner: false, permissions: null, role_tier: null, role: null }` when the user is not a member
- [ ] Returns 200 with `{ isOwner: false, permissions: null }` when the user is unauthenticated (instead of 401)
- [ ] Returns 200 with `{ isOwner: false, permissions: null }` when the project does not exist (instead of 404)
- [ ] Does NOT use a service-role Supabase client; uses the normal per-user auth-scoped DB access
- [ ] RLS policies exist that allow the authenticated user to read the relevant rows (add them in the same PR if missing)

## Frontend smoke test after the backend endpoint lands

1. Log in as a project owner on localhost. Open the sidebar. Confirm:
   - "Economy" (not "My Earnings")
   - "Settings" nav is visible
   - Chat sidebar shows the `+` and `[folder+]` icons next to CHANNELS
2. Log in as a member with `page_wallet` but not `page_economy`. Confirm:
   - "My Earnings" appears instead of "Economy"
   - No Settings nav
   - No create-channel buttons
3. Deploy to production. Confirm the same behavior. The production sidebar should now match localhost for the same user + project.

## Why this matters beyond this one endpoint

The fact that production silently degraded every user to "freelancer" tier — and we only noticed when the symptoms showed up in the UI — is an argument for **removing the service role key from frontend infrastructure entirely**. Every other route in `app/api/projects/[projectId]/...` that uses `createServiceClient()` is at risk of the same failure mode. This handoff is the first step in migrating that logic to NestJS. As the pattern proves out, we should move the other service-role-dependent routes (stages, video attachments, checklists, activity, etc.) to NestJS the same way.

Do not add new Next.js API routes that require the service role key.
