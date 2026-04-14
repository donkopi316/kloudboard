# Handoff: Honor `chat_manage_channels` on NestJS chat channel DELETE and PATCH

## Context

The frontend supports per-channel, per-member permission overrides via the `channel_member_permissions` table (jsonb). Project owners can grant a non-owner the `chat_manage_channels` permission on a specific channel, which is meant to let that user **rename, edit description, and delete** that channel — without giving them full project-owner access.

The permission is already granted correctly: the Permissions tab in `components/chat/channel-info-modal.tsx` writes directly to `channel_member_permissions` via Supabase upsert. You can see the rows with:

```sql
SELECT * FROM channel_member_permissions
WHERE channel_id = '...' AND user_id = '...';
```

`permissions` is a jsonb column and should contain `{"chat_manage_channels": true, ...}` after the grant.

**The frontend was updated** (this commit) so that users with `chat_manage_channels` see the "Delete Channel" button in the sidebar context menu and the channel header gear dropdown, and can use the rename/description flows in the channel info modal.

**The NestJS backend has not been updated yet.** Currently, both of these reject any non-owner:

- `DELETE /api/projects/:projectId/chat/channels/:channelId`
- `PATCH /api/projects/:projectId/chat/channels/:channelId`

So after this frontend fix lands, a user with the `chat_manage_channels` grant will see the buttons and be able to click them — but the backend will still 403. The UX will be **worse** than before, because now the user sees action buttons that look broken.

## Task

Update the NestJS chat channels controller so that `DELETE` and `PATCH` on `/projects/:projectId/chat/channels/:channelId` authorize on:

```
is project owner  OR  user has chat_manage_channels=true on this specific channel
```

The "chat_manage_channels on this specific channel" check should mirror the frontend's resolution in `lib/permissions/chat-channel-permissions.ts` — namely:

1. **Project owner** → always allowed
2. **Per-channel, per-member override**: look up `channel_member_permissions` where `channel_id = :channelId AND user_id = :userId` and check `permissions->>'chat_manage_channels' = 'true'`
3. **Channel default**: look up `chat_channels.default_permissions->>'chat_manage_channels'` — if `true`, allow; if `false`, deny
4. **Project-level permission** (fallback): look up `project_members.permissions->>'chat_manage_channels'` for the user in this project — if `true`, allow

Practically speaking, you almost certainly already have a helper for this kind of resolution in the NestJS chat module (it's used elsewhere to gate message actions). Reuse it. If you don't, implement it as a shared service method so all channel permission checks go through one place.

## Required behavior

### Authentication
- Standard bearer-token auth (same guard as the existing GET/POST handlers).
- 401 if unauthenticated.

### Authorization — DELETE
- **Project owner** → allow
- **User has `chat_manage_channels` resolved to `true` for this channel** (per the resolution order above) → allow
- Otherwise → 403 with `{ "error": "You do not have permission to delete this channel" }`

### Authorization — PATCH
Same as DELETE. A user who can delete the channel can also rename / edit description / update metadata.

### Business rules (already in place for DELETE, keep them)
- The general channel (`type === 'general'`) cannot be deleted under any circumstance, even by owners with the permission — 400 with `{ "error": "The general channel cannot be deleted" }`
- PATCH on the general channel's `name` / `description` should still be allowed by owners (don't break the existing rename flow for general).

### Cascade / response
- No change to the existing cascade behavior or response shape. Still returns `{ success: true }` on DELETE, or the updated channel on PATCH.

## What the frontend now assumes

The frontend gates these actions on:

```ts
// room-header.tsx, room-sidebar.tsx, channel-info-modal.tsx
const canManageChannel =
  isOwner ||
  channelCan('chat_manage_channels') === true;
```

Where `channelCan` resolves through the same 4-layer order described above using the data the frontend has cached. When a user clicks "Delete Channel" or hits Save on a rename, the frontend expects the backend to accept the request — **if and only if the same resolution would succeed server-side**.

If the backend's resolution is stricter (e.g. only checks project ownership), we get the UX bug we currently have. If the backend's resolution is more permissive (e.g. accepts any member), we have an actual authorization hole. They must match.

## Implementation sketch

Something like this in `chat-channels.service.ts`:

```ts
async canManageChannel(
  projectId: string,
  channelId: string,
  userId: string,
): Promise<boolean> {
  // 1. Owner bypass
  const { data: project } = await this.supabase
    .from('projects')
    .select('user_id')
    .eq('id', projectId)
    .maybeSingle();
  if (!project) return false;
  if (project.user_id === userId) return true;

  // 2. Per-channel, per-member override
  const { data: override } = await this.supabase
    .from('channel_member_permissions')
    .select('permissions')
    .eq('channel_id', channelId)
    .eq('user_id', userId)
    .maybeSingle();
  const overrideVal = override?.permissions?.chat_manage_channels;
  if (overrideVal === true) return true;
  if (overrideVal === false) return false;

  // 3. Channel-level defaults
  const { data: channel } = await this.supabase
    .from('chat_channels')
    .select('default_permissions')
    .eq('id', channelId)
    .maybeSingle();
  const channelDefault = channel?.default_permissions?.chat_manage_channels;
  if (channelDefault === true) return true;
  if (channelDefault === false) return false;

  // 4. Project-level permission fallback
  const { data: member } = await this.supabase
    .from('project_members')
    .select('permissions')
    .eq('project_id', projectId)
    .eq('user_id', userId)
    .maybeSingle();
  return member?.permissions?.chat_manage_channels === true;
}
```

Then in the DELETE handler:

```ts
@Delete('channels/:channelId')
async deleteChannel(...) {
  if (!(await this.canManageChannel(projectId, channelId, user.id))) {
    throw new ForbiddenException('You do not have permission to delete this channel');
  }
  // ...existing delete logic
}
```

And the same guard at the top of the PATCH handler.

## Acceptance criteria

- [ ] As a project owner, I can delete any non-general channel in my project (no regression).
- [ ] As a non-owner member with `chat_manage_channels: true` in `channel_member_permissions` for a specific channel, I can DELETE **that** channel and PATCH its name/description.
- [ ] As a non-owner member **without** that grant, DELETE and PATCH return 403.
- [ ] The general channel cannot be deleted by anyone (still 400).
- [ ] Revoking `chat_manage_channels` on that channel for that user (setting it to `false` or removing the row) causes the next DELETE/PATCH to 403.
- [ ] The permission resolution in the backend matches `lib/permissions/chat-channel-permissions.ts` `resolveChannelPermission` on the frontend — same 4-layer order, same fallback semantics.

## Frontend smoke test after the backend lands

1. Log in as a project owner. Grant a second user `chat_manage_channels` on a test channel via the channel's Permissions tab.
2. Log in as that second user. Open the test channel.
3. Right-click the channel in the sidebar → "Delete Channel" should be visible → confirm → channel should delete successfully.
4. Re-create the test channel. Open the channel, click the gear icon → "Channel Settings" → rename → save → should succeed.
5. Revoke the permission. Repeat 3 and 4 — both actions should return 403 and show "Failed to delete channel" / "Failed to rename channel" toasts.

## Out of scope

- No frontend changes needed. The frontend already gates on the right condition; this handoff is purely about the backend accepting the request.
- Channel creation (`chat_create_channels`) and membership management (`chat_manage_channels` vs `chat_invite_members`) are separate concerns — this task is only about edit/delete of an existing channel.
- Moving chat channels fully to NestJS (see `nestjs-chat-channel-delete.md`) is a parallel cleanup and does not block this fix.
