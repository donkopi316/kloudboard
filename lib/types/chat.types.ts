import type { ChannelMemberPermissionRow } from "@/lib/permissions/chat-channel-permissions";

export type ChannelType = 'general' | 'channel' | 'dm' | 'voice';

export interface ChannelCategory {
  id: string;
  project_id: string;
  name: string;
  position: number;
  created_at: string;
  updated_at: string;
}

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
  category_id?: string | null;
  sidebar_position?: number | null;
}

export interface ChannelMember {
  id: string;
  channel_id: string;
  user_id: string;
  last_read_at: string;
  joined_at: string;
  is_starred?: boolean;
}

export type ChannelMessageType = 'text' | 'attachment' | 'gif' | 'voice';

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
  sort_index?: number;
  client_id?: string | null;
  /**
   * Lightweight discriminator for richer rendering on the frontend.
   * - "text": regular text-only message
   * - "attachment": message created via the file upload flow
   * - "gif": message whose primary content is an external GIF URL
   *
   * This is derived from existing fields (content/attachments) when missing so
   * older messages continue to render correctly.
   */
  type?: ChannelMessageType;
  /**
   * Optional metadata for GIF messages. Backed by the attachments array; the
   * URL here should match the first attachment when present.
   */
  gif_metadata?: {
    url: string;
    width?: number;
    height?: number;
    previewUrl?: string;
    provider?: 'giphy' | string;
    id?: string;
    title?: string | null;
  } | null;
  /**
   * Optional metadata for voice messages. The URL points to the uploaded
   * audio file (WebM/Opus) in B2 storage.
   */
  voice_metadata?: {
    url: string;
    duration: number;
    transcription?: string | null;
  } | null;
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
  client_id?: string;
  /**
   * Optional attachment URLs for messages that originate from external
   * providers (e.g. GIFs). For regular text messages this is omitted; for
   * file uploads the existing /attachments endpoint is used instead.
   */
  attachments?: string[];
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

// ── Voice Channels ──────────────────────────────────────────────────

export interface VoiceParticipant {
  id: string;
  channel_id: string;
  user_id: string;
  is_muted: boolean;
  is_deafened: boolean;
  joined_at: string;
}

export interface VoiceParticipantWithUser extends VoiceParticipant {
  user_name?: string;
  user_email?: string;
  user_avatar_url?: string;
}

export interface JoinVoiceChannelResponse {
  success: boolean;
  token?: string;
  livekit_url?: string;
  room_name?: string;
  error?: string;
}

export interface LeaveVoiceChannelResponse {
  success: boolean;
  error?: string;
}

// ── DM Calls ────────────────────────────────────────────────────────

export type DMCallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed';

export interface DMCall {
  id: string;
  channel_id: string;
  caller_id: string;
  recipient_id: string;
  status: DMCallStatus;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
}

export interface InitiateCallResponse {
  success: boolean;
  token?: string;
  livekit_url?: string;
  room_name?: string;
  call_id?: string;
  error?: string;
}

export interface AcceptCallResponse {
  success: boolean;
  token?: string;
  livekit_url?: string;
  room_name?: string;
  error?: string;
}
