import type { ChannelMemberPermissionRow } from "@/lib/permissions/chat-channel-permissions";

export type ChannelType = 'general' | 'channel' | 'dm';

export interface ChatChannel {
  id: string;
  project_id: string;
  name: string | null;
  description: string | null;
  type: ChannelType;
  created_by: string;
  created_at: string;
  updated_at: string;
  default_permissions?: Record<string, boolean> | null;
}

export interface ChannelMember {
  id: string;
  channel_id: string;
  user_id: string;
  last_read_at: string;
  joined_at: string;
  is_starred?: boolean;
}

export interface ChannelMessage {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  parent_id?: string | null;
  is_edited: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  attachments?: string[];
}

export interface ChatChannelWithMembers extends ChatChannel {
  members: ChannelMemberWithUser[];
  unread_count?: number;
  last_message?: ChannelMessageWithUser;
  member_permissions?: ChannelMemberPermissionRow[];
}

export interface ChannelMemberWithUser extends ChannelMember {
  user_email?: string;
  user_name?: string;
}

export interface ChannelMessageWithUser extends ChannelMessage {
  user_email?: string;
  user_name?: string;
  user_role?: string;
  user_avatar_url?: string;
}


export interface CreateChannelRequest {
  name: string;
  description?: string;
  member_ids?: string[];
  role_permissions?: Array<{ role: string; has_access: boolean }>;
}

export interface CreateChannelResponse {
  success: boolean;
  channel?: ChatChannel;
  error?: string;
}

export interface UpdateChannelRequest {
  name?: string;
  description?: string;
}

export interface UpdateChannelResponse {
  success: boolean;
  channel?: ChatChannel;
  error?: string;
}

export interface AddChannelMembersRequest {
  user_ids: string[];
}

export interface AddChannelMembersResponse {
  success: boolean;
  members?: ChannelMember[];
  error?: string;
}

export interface RemoveChannelMemberRequest {
  user_id: string;
}

export interface RemoveChannelMemberResponse {
  success: boolean;
  error?: string;
}

export interface SendMessageRequest {
  content: string;
}

export interface SendMessageResponse {
  success: boolean;
  message?: ChannelMessage;
  error?: string;
}

export interface UpdateMessageRequest {
  content: string;
}

export interface UpdateMessageResponse {
  success: boolean;
  message?: ChannelMessage;
  error?: string;
}

export interface GetMessagesResponse {
  messages: ChannelMessageWithUser[];
  has_more: boolean;
}

export interface GetChannelsResponse {
  channels: ChatChannelWithMembers[];
}

export interface CreateDMRequest {
  user_id: string;
}

export interface CreateDMResponse {
  success: boolean;
  channel?: ChatChannel;
  error?: string;
}

export interface UnreadCount {
  channel_id: string;
  count: number;
}

export interface TypingIndicator {
  channel_id: string;
  user_id: string;
  user_email: string;
}
