import { toast } from "@/hooks/use-toast";
import type { NotificationPreferences } from "@/lib/types/notification-preferences.types";

export interface TeamMember {
  user_id: string;
  full_name?: string;
  email?: string;
  role?: string;
}

export interface ChatToastContext {
  messageId: string;
  channelId: string;
  channelName: string;
  senderId: string;
  senderName: string;
  content: string;
  type: 'message' | 'mention' | 'dm' | 'thread_reply';
  hasAttachments: boolean;
  currentUserId: string;
  activeChannelId: string | null;
  preferences: NotificationPreferences | null;
}

// Track recent toasts to prevent duplicates
const recentToasts = new Map<string, number>();

// Cleanup old toast entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  const fiveMinutesAgo = now - 5 * 60 * 1000;

  for (const [channelId, timestamp] of recentToasts.entries()) {
    if (timestamp < fiveMinutesAgo) {
      recentToasts.delete(channelId);
    }
  }
}, 5 * 60 * 1000);

/**
 * Check if a toast was recently shown for this channel (within 30 seconds)
 */
function isDuplicateToast(channelId: string): boolean {
  const lastToast = recentToasts.get(channelId);
  if (!lastToast) return false;
  return Date.now() - lastToast < 30000; // 30 seconds
}

/**
 * Mark a toast as shown for this channel
 */
function markToastShown(channelId: string): void {
  recentToasts.set(channelId, Date.now());
}

/**
 * Truncate message content to specified length with ellipsis
 */
export function truncateMessage(content: string, maxLength: number = 80): string {
  if (!content) return '';
  if (content.length <= maxLength) return content;
  return content.substring(0, maxLength).trim() + '...';
}

/**
 * Detect if a message mentions the current user
 */
export function detectMention(
  content: string,
  userId: string,
  teamMembers: TeamMember[]
): boolean {
  if (!content) return false;

  // Find current user
  const currentUser = teamMembers.find(m => m.user_id === userId);
  if (!currentUser) return false;

  const lowerContent = content.toLowerCase();

  // Check for @everyone, @channel, @here
  const broadcastMentions = ['@everyone', '@channel', '@here'];
  if (broadcastMentions.some(mention => lowerContent.includes(mention))) {
    return true;
  }

  // Check for user-specific mentions
  const patterns: string[] = [];

  if (currentUser.email) {
    const username = currentUser.email.split('@')[0];
    patterns.push(`@${username.toLowerCase()}`);
    patterns.push(`@${currentUser.email.toLowerCase()}`);
  }

  if (currentUser.full_name) {
    patterns.push(`@${currentUser.full_name.toLowerCase()}`);
    patterns.push(`@"${currentUser.full_name.toLowerCase()}"`);
  }

  return patterns.some(pattern => lowerContent.includes(pattern));
}

/**
 * Format toast message based on context
 */
export function formatToastMessage(context: ChatToastContext): {
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
} {
  const { type, senderName, channelName, content, hasAttachments } = context;

  switch (type) {
    case 'mention':
      return {
        title: 'New Mention',
        description: `${senderName} mentioned you in #${channelName}`,
        priority: 'high',
      };

    case 'dm':
      if (hasAttachments) {
        return {
          title: 'New Direct Message',
          description: `${senderName} sent you an attachment`,
          priority: 'high',
        };
      }
      return {
        title: 'New Direct Message',
        description: `${senderName}: ${truncateMessage(content)}`,
        priority: 'high',
      };

    case 'thread_reply':
      return {
        title: 'New Reply',
        description: `${senderName} replied in #${channelName}`,
        priority: 'medium',
      };

    case 'message':
    default:
      if (hasAttachments) {
        return {
          title: 'New Message',
          description: `${senderName} sent an attachment in #${channelName}`,
          priority: 'low',
        };
      }
      return {
        title: 'New Message',
        description: `${senderName} in #${channelName}: ${truncateMessage(content)}`,
        priority: 'low',
      };
  }
}

/**
 * Check if a toast should be shown based on context and preferences
 */
export function shouldShowChatToast(context: ChatToastContext): boolean {
  const {
    senderId,
    currentUserId,
    channelId,
    activeChannelId,
    type,
    preferences,
  } = context;

  // Never show toast for own messages
  if (senderId === currentUserId) {
    return false;
  }

  // Don't show if user is currently in the channel
  if (activeChannelId === channelId) {
    return false;
  }

  // Check for duplicate toast (within 30 seconds)
  if (isDuplicateToast(channelId)) {
    return false;
  }

  // Check preferences
  if (preferences) {
    // Master toggle for desktop notifications
    if (preferences.chat_desktop_enabled === false) {
      return false;
    }

    // Check mention-specific preference
    if (type === 'mention' && preferences.notif_chat_mentions === false) {
      return false;
    }
  }

  return true;
}

/**
 * Main function to show a chat toast notification
 */
export function showChatToast(context: ChatToastContext): void {
  // Check if we should show the toast
  if (!shouldShowChatToast(context)) {
    return;
  }

  // Format the message
  const { title, description, priority } = formatToastMessage(context);

  // Mark as shown to prevent duplicates
  markToastShown(context.channelId);

  // Show the toast
  toast({
    title,
    description,
    priority,
  });
}
