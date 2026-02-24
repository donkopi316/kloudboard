export type ChannelPermissionKey =
  | 'chat_send_messages'
  | 'chat_delete_own_messages'
  | 'chat_delete_any_message'
  | 'chat_send_attachments'
  | 'chat_mention_everyone'
  | 'chat_start_threads'
  | 'chat_pin_messages'
  | 'chat_manage_channels';

export const CHANNEL_PERMISSION_KEYS: ChannelPermissionKey[] = [
  'chat_send_messages',
  'chat_send_attachments',
  'chat_start_threads',
  'chat_delete_own_messages',
  'chat_delete_any_message',
  'chat_mention_everyone',
  'chat_pin_messages',
  'chat_manage_channels',
];

export const CHANNEL_PERMISSION_META: Record<ChannelPermissionKey, { label: string; description: string }> = {
  chat_send_messages: { label: 'Send messages', description: 'Write and send messages in this channel' },
  chat_send_attachments: { label: 'Send attachments', description: 'Upload and share files in this channel' },
  chat_start_threads: { label: 'Start threads', description: 'Create threaded replies on messages' },
  chat_delete_own_messages: { label: 'Delete own messages', description: 'Remove messages you have sent' },
  chat_delete_any_message: { label: 'Delete any message', description: 'Remove any message (moderation)' },
  chat_mention_everyone: { label: 'Mention @everyone', description: 'Use @everyone to notify all channel members' },
  chat_pin_messages: { label: 'Pin messages', description: 'Pin important messages to the top of the channel' },
  chat_manage_channels: { label: 'Edit/delete channel', description: 'Rename, update description, or delete this channel' },
};

/** Per-member permission overrides — partial map of key → boolean */
export type ChannelMemberPermissions = Partial<Record<ChannelPermissionKey, boolean>>;

/** Alias kept for backward compat in type references */
export type ChannelPermissionOverrides = ChannelMemberPermissions;

export interface ChannelMemberPermissionRow {
  id: string;
  channel_id: string;
  user_id: string;
  permissions: ChannelMemberPermissions;
}

export interface ChannelPermissionTemplate {
  id: string;
  project_id: string;
  name: string;
  permissions: ChannelMemberPermissions;
  created_by: string;
  created_at: string;
}

interface ResolveOptions {
  isOwner: boolean;
  userId: string;
  memberOverrides: ChannelMemberPermissionRow[];
  channelDefaults: ChannelMemberPermissions | null;
  globalCan: (key: ChannelPermissionKey) => boolean;
}

export function resolveChannelPermission(
  key: ChannelPermissionKey,
  { isOwner, userId, memberOverrides, channelDefaults, globalCan }: ResolveOptions
): boolean {
  // 1. Owner bypass — always allowed
  if (isOwner) return true;

  // 2. Per-member override
  const memberRow = memberOverrides.find(o => o.user_id === userId);
  if (memberRow) {
    const value = memberRow.permissions[key];
    if (value === true) return true;
    if (value === false) return false;
    // undefined → fall through
  }

  // 3. Channel defaults
  if (channelDefaults) {
    const defaultValue = channelDefaults[key];
    if (defaultValue === true) return true;
    if (defaultValue === false) return false;
  }

  // 4. Global project permission
  return globalCan(key);
}

export function resolveAllChannelPermissions(
  opts: ResolveOptions
): Record<ChannelPermissionKey, boolean> {
  const result = {} as Record<ChannelPermissionKey, boolean>;
  for (const key of CHANNEL_PERMISSION_KEYS) {
    result[key] = resolveChannelPermission(key, opts);
  }
  return result;
}
