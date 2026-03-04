import type {
  ChatChannelWithMembers,
  ChannelMessageWithUser,
} from "@/lib/types/chat.types";

// --- Channels cache (projectId + userId for per-user unread) ---

export type ChannelsCacheKeyParams = {
  projectId: string;
  userId: string;
};

export type ChannelsCacheData = {
  channels: ChatChannelWithMembers[];
  unreadInboxCount: number;
};

const CHANNELS_CACHE_TTL_MS = 60_000;

type ChannelsCacheEntry = {
  data: ChannelsCacheData;
  timestamp: number;
};

const channelsCache = new Map<string, ChannelsCacheEntry>();

export function getChannelsCacheKey(params: ChannelsCacheKeyParams): string {
  return `chat:channels:${params.projectId}:${params.userId}`;
}

export function getCachedChannels(
  cacheKey: string
): ChannelsCacheData | null {
  const entry = channelsCache.get(cacheKey);
  if (!entry) return null;

  const isStale = Date.now() - entry.timestamp > CHANNELS_CACHE_TTL_MS;
  if (isStale) {
    channelsCache.delete(cacheKey);
    return null;
  }

  return entry.data;
}

export function setCachedChannels(
  cacheKey: string,
  data: ChannelsCacheData
): void {
  channelsCache.set(cacheKey, {
    data,
    timestamp: Date.now(),
  });
}

// --- Messages cache (projectId + channelId) ---

export type MessagesCacheKeyParams = {
  projectId: string;
  channelId: string;
};

const MESSAGES_CACHE_TTL_MS = 30_000;

type MessagesCacheEntry = {
  messages: ChannelMessageWithUser[];
  timestamp: number;
};

const messagesCache = new Map<string, MessagesCacheEntry>();

export function getMessagesCacheKey(params: MessagesCacheKeyParams): string {
  return `chat:messages:${params.projectId}:${params.channelId}`;
}

export function getCachedMessages(
  cacheKey: string
): ChannelMessageWithUser[] | null {
  const entry = messagesCache.get(cacheKey);
  if (!entry) return null;

  const isStale = Date.now() - entry.timestamp > MESSAGES_CACHE_TTL_MS;
  if (isStale) {
    messagesCache.delete(cacheKey);
    return null;
  }

  return entry.messages;
}

export function setCachedMessages(
  cacheKey: string,
  messages: ChannelMessageWithUser[]
): void {
  messagesCache.set(cacheKey, {
    messages,
    timestamp: Date.now(),
  });
}

// --- Project/team cache for ChatPageClient (projectId) ---

export interface ChatProjectCacheTeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
  is_owner?: boolean;
}

export type ChatProjectCacheData = {
  isOwner: boolean;
  teamMembers: ChatProjectCacheTeamMember[];
};

const PROJECT_CACHE_TTL_MS = 60_000;

type ProjectCacheEntry = {
  data: ChatProjectCacheData;
  timestamp: number;
};

const projectCache = new Map<string, ProjectCacheEntry>();

export function getChatProjectCacheKey(projectId: string): string {
  return `chat:project:${projectId}`;
}

export function getCachedChatProjectData(
  cacheKey: string
): ChatProjectCacheData | null {
  const entry = projectCache.get(cacheKey);
  if (!entry) return null;

  const isStale = Date.now() - entry.timestamp > PROJECT_CACHE_TTL_MS;
  if (isStale) {
    projectCache.delete(cacheKey);
    return null;
  }

  return entry.data;
}

export function setCachedChatProjectData(
  cacheKey: string,
  data: ChatProjectCacheData
): void {
  projectCache.set(cacheKey, {
    data,
    timestamp: Date.now(),
  });
}
