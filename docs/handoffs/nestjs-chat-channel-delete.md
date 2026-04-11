# Handoff: Add `DELETE` endpoint for chat channels in NestJS backend

## Context

The frontend ships a "Delete channel" action in two places:
- Right-click context menu on a channel in the sidebar (`components/chat/room-sidebar.tsx`, `confirmDeleteChannel`, line ~659)
- Top-right gear dropdown inside a channel (`components/chat/room-header.tsx`, `handleDeleteChannel`, line ~160)

Both call:
```
DELETE /api/projects/:projectId/chat/channels/:channelId
```

This endpoint **does not exist in the NestJS backend**. A call against production currently returns:
```json
{
  "statusCode": 404,
  "message": "Cannot DELETE /api/projects/9a185c41-.../chat/channels/3fd10feb-..."
}
```

A temporary Next.js route (`app/api/projects/[projectId]/chat/channels/[channelId]/route.ts`) was added as a workaround, then removed — we are consolidating all chat channel CRUD to NestJS so that a single service owns the resource. The frontend is already configured to hit the NestJS backend for this path via the proxy rewrite in `next.config.ts`.

## Task

Add a `DELETE /projects/:projectId/chat/channels/:channelId` handler to the NestJS chat channels module, matching the conventions of the existing `GET`, `POST`, and `PATCH` handlers on the same path.

## Required behavior

### Authentication
- Standard bearer-token auth, same guard as the existing channel routes (e.g. `@UseGuards(AuthGuard)` or whatever decorator the `PATCH` on this resource uses).
- 401 if unauthenticated.

### Authorization
- **Only the project owner may delete channels.** Use whatever service/helper the backend already has to check "is this user the owner of this project" — the same check used elsewhere for destructive project-level actions. In the frontend `lib/api-project-permissions.ts`, this is `ensureProjectAccess().isOwner === true`.
- 403 if the caller is authenticated but is not the owner.

### Business rules
- **Reject deletion of the general channel.** If `channel.type === 'general'`, return 400 with an error message: `"The general channel cannot be deleted"`. The `chat_channels` table has a `type` column — see `lib/types/chat.types.ts:3` (`type ChannelType = 'general' | 'channel' | 'dm'`).
- Also reject direct messages (`type === 'dm'`) — those should use a different "leave/archive DM" flow, not delete.
- Verify the channel belongs to `projectId` before deleting (defense against IDOR). Return 404 if not found under the project.

### Cascade
When a channel is deleted, the following should also be removed (either via ON DELETE CASCADE foreign keys, or manually inside a transaction — whichever the backend already uses for similar deletes):
- `channel_messages` rows for this channel
- `channel_members` rows for this channel
- Message reactions (if stored in a separate table)
- Message attachments metadata rows (if stored in a separate table)
- File objects in B2/Supabase Storage referenced by those attachments — follow whatever pattern the existing message-delete or video-delete handlers use. If the backend already has a storage cleanup queue/service, enqueue it there rather than deleting inline.
- Pinned messages, bookmarks, unread counters, typing indicator state, etc. — check the schema for anything FK'd to `chat_channels.id` or `channel_messages.id`.

Prefer ON DELETE CASCADE at the database level where possible — that's the least error-prone. If cascade FKs don't exist yet, consider adding them in the same PR so future deletes are automatic.

### Response
- **Success (200)**:
  ```json
  { "success": true }
  ```
- **Errors**:
  - `401` `{ "error": "Unauthorized" }`
  - `403` `{ "error": "Only the project owner can delete channels" }`
  - `400` `{ "error": "The general channel cannot be deleted" }`
  - `404` `{ "error": "Channel not found" }`
  - `500` `{ "error": "Failed to delete channel" }`

The frontend only reads `res.ok`, so the exact error bodies don't affect current behavior — but keep them consistent with the rest of the chat channels module for future use.

## Side effects to consider

The frontend does not do any of these itself, so if you want them, they must happen in the backend handler:

1. **Realtime broadcast** — other clients currently viewing the channel should be notified that it was deleted so they can redirect. Check how the existing `PATCH` handler broadcasts channel updates (Supabase realtime or socket.io or whatever the backend uses) and mirror that with a `channel_deleted` event.
2. **Audit log** — if the backend writes audit events for other destructive actions (delete project, delete board, etc.), write one here too.
3. **Notification cleanup** — if there are pending notifications referencing messages in this channel, invalidate or remove them.
4. **Cache invalidation** — if the channels list is cached server-side (Redis, in-memory), invalidate the cache key for this project.

None of these are strictly required to fix the immediate 404. Scope to what's already done for `PATCH` / message delete and match it.

## Files to reference on the backend side

These are the files in `kloudboard-backend` (the NestJS repo) that the implementer should look at first:

- `src/chat/chat-channels.controller.ts` (or similar) — where `GET`, `POST`, `PATCH` for this path are defined. Add the `@Delete(':channelId')` handler here.
- `src/chat/chat-channels.service.ts` — add a `deleteChannel(projectId, channelId, userId)` method. Put the owner check, type check, and cascade logic here.
- `src/auth/...` — for the auth guard and user extraction pattern already in use.
- The migrations directory — check if `chat_channels` already has ON DELETE CASCADE on its child tables. If not, add a migration.

## How to verify

Local smoke test:
1. Create a non-general channel in a project you own.
2. Send a few messages in it (text + file upload to cover attachment cleanup).
3. Right-click the channel in the sidebar → "Delete Channel" → confirm.
4. Expected: channel disappears from the sidebar, no errors in the network tab, `DELETE` returns 200.
5. Verify in the DB that `chat_channels`, `channel_messages`, `channel_members`, `channel_message_attachments` (or equivalent) no longer have rows for that channel.
6. Try the same as a non-owner member → should get 403.
7. Try against the general channel → should get 400.
8. Re-open the app in another browser session that was viewing the deleted channel → it should gracefully fall back to another channel, not white-screen.

## Out of scope

- No frontend changes are needed. The frontend already calls the correct path and the `apiFetch` rewrite already routes this to the backend.
- Do not add a Next.js API route for this. We are explicitly consolidating chat channels CRUD to the NestJS backend.
- Supabase service role usage in `lib/supabase/server.ts` is a separate concern — this endpoint must use the backend's normal auth-scoped DB access, not elevate to service role.

## Related tables (for reference)

Based on the frontend type definitions and Supabase queries seen in the repo:

- `chat_channels` — the channel itself. Columns include `id`, `project_id`, `name`, `description`, `type`, `created_by`, `category_id`, `sidebar_position`, `created_at`, `updated_at`.
- `channel_members` — membership rows. `channel_id`, `user_id`, `last_read_at`, `is_starred`.
- `channel_messages` — message rows. `channel_id`, `user_id`, `content`, `parent_id`, `is_deleted`, etc.
- Likely additional tables for message reactions, attachments, read receipts — verify in the schema.

## Acceptance criteria

- [ ] `DELETE /projects/:projectId/chat/channels/:channelId` returns 200 for project owner
- [ ] Returns 403 for non-owners
- [ ] Returns 400 when targeting general channel
- [ ] Returns 404 when channel doesn't exist under the project
- [ ] Deleting a channel removes messages, members, attachments, and their storage objects
- [ ] Other connected clients receive a realtime event and handle it gracefully (if the backend already broadcasts channel updates)
- [ ] Frontend "Delete Channel" action works end-to-end from both the sidebar context menu and the channel header gear dropdown in production
