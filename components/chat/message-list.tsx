"use client";
// Utility: Should show date divider between messages
function shouldShowDateDivider(
  current: ChannelMessageWithUser,
  previous: ChannelMessageWithUser | null,
): boolean {
  if (!previous) return true;
  const currentDate = new Date(current.created_at);
  const previousDate = new Date(previous.created_at);
  return currentDate.toDateString() !== previousDate.toDateString();
}

// Utility: Is message sequential (same user, same day, within 5 minutes)
function isMessageSequential(
  current: ChannelMessageWithUser,
  previous: ChannelMessageWithUser | null,
): boolean {
  if (!previous) return false;
  if (current.user_id !== previous.user_id) return false;
  const currentDate = new Date(current.created_at);
  const previousDate = new Date(previous.created_at);
  return (
    currentDate.toDateString() === previousDate.toDateString() &&
    Math.abs(currentDate.getTime() - previousDate.getTime()) < 5 * 60 * 1000
  );
}

// Utility: Date divider component
function DateDivider({ date }: { date: Date }) {
  let label = format(date, "MMMM d, yyyy");
  if (isToday(date)) label = "Today";
  else if (isYesterday(date)) label = "Yesterday";
  return (
    <div className="flex items-center my-6">
      <div className="flex-1 h-px bg-gray-200" />
      <span className="mx-3 text-[11px] font-medium text-gray-400 uppercase tracking-wide bg-background px-2 py-0.5 rounded">
        {label}
      </span>
      <div className="flex-1 h-px bg-gray-200" />
    </div>
  );
}

// Utility: Get initials from name
function getInitials(name: string): string {
  if (!name) return "?";
  const parts = name.split(" ");
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const MSG_AVAILABILITY_DAYS = [
  { key: "monday", label: "Mon" },
  { key: "tuesday", label: "Tue" },
  { key: "wednesday", label: "Wed" },
  { key: "thursday", label: "Thu" },
  { key: "friday", label: "Fri" },
  { key: "saturday", label: "Sat" },
  { key: "sunday", label: "Sun" },
];

const MSG_DEFAULT_AVAILABILITY: Record<string, DayAvailability> = {
  monday: { enabled: true, start: "09:00", end: "17:00" },
  tuesday: { enabled: true, start: "09:00", end: "17:00" },
  wednesday: { enabled: true, start: "09:00", end: "17:00" },
  thursday: { enabled: true, start: "09:00", end: "17:00" },
  friday: { enabled: true, start: "09:00", end: "17:00" },
  saturday: { enabled: false, start: "09:00", end: "17:00" },
  sunday: { enabled: false, start: "09:00", end: "17:00" },
};

function formatTime12Short(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour12 = h % 12 || 12;
  const ampm = h < 12 ? "a" : "p";
  return m === 0 ? `${hour12}${ampm}` : `${hour12}:${String(m).padStart(2, "0")}${ampm}`;
}

function MessageAvailabilitySummary({ availability }: { availability?: Record<string, DayAvailability> }) {
  const data = availability || MSG_DEFAULT_AVAILABILITY;

  return (
    <div className="mt-3 pt-3 border-t border-gray-100">
      <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wide mb-1.5">Working hours</p>
      <div className="space-y-0.5">
        {MSG_AVAILABILITY_DAYS.map(({ key, label }) => {
          const day = data[key];
          const enabled = day?.enabled;
          return (
            <div
              key={key}
              className={`flex items-center justify-between py-0.5 text-[11px] ${
                enabled ? "text-gray-500" : "text-gray-300"
              }`}
            >
              <span className="w-7 font-medium">{label}</span>
              <span>
                {enabled
                  ? `${formatTime12Short(day.start)} – ${formatTime12Short(day.end)}`
                  : "Off"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

import { useState, useEffect, useCallback } from "react";
import { ChannelMessageWithUser } from "@/lib/types/chat.types";
import { ReactionGroup } from "@/lib/types/reactions.types";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  MoreVertical,
  Edit2,
  Trash2,
  Reply,
  Smile,
  Copy,
  Pin,
  SmilePlus,
  Paperclip,
  FileText,
  Download,
  ExternalLink,
  MessageSquarePlus,
  HardDrive,
  LayoutGrid,
  CheckCircle2,
  ListTodo,
  Mail,
  MessageSquare,
  Globe,
  Circle,
} from "lucide-react";
import { SaveToDriveModal } from "@/components/drive/save-to-drive-modal";
import { AddToBoardModal } from "@/components/chat/add-to-board-modal";
import { ReviewViewer } from "@/components/drive/review-viewer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuGroup,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { format, isToday, isYesterday, formatDistanceToNow } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";

const QUICK_REACTIONS = ["👍", "❤️", "😂", "🎉", "🤔", "👏", "🔥", "✅"];

function CardReference({
  cardNumber,
  projectId,
  onCardClick,
}: {
  cardNumber: number;
  projectId: string;
  onCardClick?: (cardNumber: number) => void;
}) {
  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    onCardClick?.(cardNumber);
  };

  return (
    <button
      onClick={handleClick}
      className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded font-medium text-sm transition-colors"
    >
      <span>#video{cardNumber}</span>
    </button>
  );
}

function normalizeFileName(name: string): string {
  return name.replace(/×/g, "x");
}

const attachmentsCache = new Map<
  string,
  {
    data: Record<string, string>;
    timestamp: number;
    promise?: Promise<Record<string, string>>;
  }
>();
const ATTACHMENTS_CACHE_TTL = 30000;

async function fetchChannelAttachments(
  projectId: string,
  channelId: string,
): Promise<Record<string, string>> {
  const cacheKey = channelId;
  const cached = attachmentsCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < ATTACHMENTS_CACHE_TTL) {
    return cached.data;
  }

  if (cached?.promise) {
    return cached.promise;
  }

  const fetchPromise = apiFetch(
    `/api/projects/${projectId}/chat/channels/${channelId}/attachments`,
  )
    .then((res) => res.json())
    .then((data) => {
      const urlMap: Record<string, string> = {};
      (data.attachments || []).forEach((att: any) => {
        if (att.message_id && att.url) {
          urlMap[att.message_id] = att.url;
        }
      });
      attachmentsCache.set(cacheKey, { data: urlMap, timestamp: Date.now() });
      return urlMap;
    })
    .catch(() => {
      attachmentsCache.delete(cacheKey);
      return {};
    });

  attachmentsCache.set(cacheKey, {
    data: cached?.data || {},
    timestamp: cached?.timestamp || 0,
    promise: fetchPromise,
  });

  return fetchPromise;
}

function ImageAttachment({
  fileName,
  imageUrl,
  isLoading,
}: {
  fileName: string;
  imageUrl: string | null;
  isLoading: boolean;
}) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  if (isLoading) {
    return (
      <div className="mt-1">
        <div className="w-64 h-48 rounded-lg overflow-hidden">
          <Skeleton className="w-full h-full" />
        </div>
        <div className="mt-1 flex items-center gap-1">
          <Skeleton className="h-3 w-3 rounded" />
          <Skeleton className="h-3 w-32" />
        </div>
      </div>
    );
  }

  if (!imageUrl || imageError) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
        <Paperclip className="h-4 w-4" />
        <span>{fileName}</span>
      </div>
    );
  }

  return (
    <div className="mt-1">
      <a
        href={imageUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block"
      >
        <div className="relative max-w-sm">
          {!imageLoaded && (
            <div className="w-64 h-48 rounded-lg overflow-hidden">
              <Skeleton className="w-full h-full" />
            </div>
          )}
          <img
            src={imageUrl}
            alt={fileName}
            className={cn(
              "max-w-sm max-h-64 rounded-lg border border-border shadow-sm hover:shadow-md transition-shadow cursor-pointer",
              !imageLoaded && "absolute opacity-0 pointer-events-none",
            )}
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
          />
        </div>
        <span className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
          <Paperclip className="h-3 w-3" />
          {fileName}
        </span>
      </a>
    </div>
  );
}

function MessageContent({
  content,
  projectId,
  channelId,
  messageId,
  attachmentUrls,
  onCardClick,
  userName,
}: {
  content: string;
  projectId: string;
  channelId: string;
  messageId: string;
  attachmentUrls: Record<string, string>;
  onCardClick?: (cardNumber: number) => void;
  userName?: string;
}) {
  const reviewMatch = content.match(/^🔍 REVIEW_NOTIFICATION:(.+)$/);
  if (reviewMatch) {
    const fileId = reviewMatch[1];
    const reviewUrl = `/dashboard/projects/${projectId}/drive?file=${fileId}&review=true`;
    return (
      <div className="flex items-start gap-3 py-2">
        <img
          src="/logo.png"
          alt="Kloudie"
          className="h-10 w-10 rounded-full shrink-0"
        />
        <div className="flex-1">
          <div className="flex items-baseline gap-2 mb-1">
            <span className="font-semibold text-sm">Kloudie</span>
            <span className="text-xs text-muted-foreground">System</span>
          </div>
          <div className="flex items-center gap-2 p-3 bg-primary/5 rounded-lg border border-primary/20">
            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <span className="text-lg">🔍</span>
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-foreground">
                New Review from {userName || "a team member"}
              </p>
              <a
                href={reviewUrl}
                className="text-sm text-primary hover:underline"
              >
                View review →
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isAttachment = content.startsWith("📎 ");

  if (isAttachment) {
    const fileName = content.replace("📎 ", "");
    const isImage = /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(fileName);
    const imageUrl = attachmentUrls[messageId] || null;

    if (isImage) {
      return (
        <ImageAttachment
          fileName={fileName}
          imageUrl={imageUrl}
          isLoading={Object.keys(attachmentUrls).length === 0}
        />
      );
    }

    const fileUrl = attachmentUrls[messageId];
    return (
      <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-lg border border-border max-w-sm">
        <FileText className="h-8 w-8 text-primary shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{fileName}</p>
          <p className="text-xs text-muted-foreground">Attachment</p>
        </div>
        {fileUrl && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            asChild
          >
            <a href={fileUrl} target="_blank" rel="noopener noreferrer">
              <Download className="h-4 w-4" />
            </a>
          </Button>
        )}
      </div>
    );
  }

  const formattedContent = parseMarkdown(content, projectId, onCardClick);

  return (
    <div className="text-sm leading-relaxed wrap-break-word">
      {formattedContent}
    </div>
  );
}

function parseMarkdown(
  text: string,
  projectId: string,
  onCardClick?: (cardNumber: number) => void,
): React.ReactNode {
  const lines = text.split("\n");

  const parsedLines = lines.map((line, lineIndex) => {
    const listMatch = line.match(/^[-*]\s+(.+)$/);
    if (listMatch) {
      return (
        <li key={lineIndex} className="ml-4 list-disc">
          {parseInlineMarkdown(listMatch[1], projectId, onCardClick)}
        </li>
      );
    }

    return (
      <span key={lineIndex}>
        {parseInlineMarkdown(line, projectId, onCardClick)}
        {lineIndex < lines.length - 1 && <br />}
      </span>
    );
  });

  const hasListItems = lines.some((line) => /^[-*]\s+/.test(line));

  if (hasListItems) {
    return <ul className="list-inside">{parsedLines}</ul>;
  }

  return <>{parsedLines}</>;
}

function parseInlineMarkdown(
  text: string,
  projectId: string,
  onCardClick?: (cardNumber: number) => void,
): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let remaining = text;
  let key = 0;

  while (remaining.length > 0) {
    const cardMatch = remaining.match(/^#video(\d+)/i);
    if (cardMatch) {
      const cardNumber = parseInt(cardMatch[1], 10);
      parts.push(
        <CardReference
          key={key++}
          cardNumber={cardNumber}
          projectId={projectId}
          onCardClick={onCardClick}
        />,
      );
      remaining = remaining.slice(cardMatch[0].length);
      continue;
    }

    const mentionMatch = remaining.match(/^@(\w+(?:\s\w+)?)/);
    if (mentionMatch) {
      parts.push(
        <span
          key={key++}
          className="px-1 py-0.5 bg-primary/10 text-primary rounded font-medium"
        >
          @{mentionMatch[1]}
        </span>,
      );
      remaining = remaining.slice(mentionMatch[0].length);
      continue;
    }

    const boldMatch = remaining.match(/^\*\*(.+?)\*\*/);
    if (boldMatch) {
      parts.push(
        <strong key={key++} className="font-semibold">
          {boldMatch[1]}
        </strong>,
      );
      remaining = remaining.slice(boldMatch[0].length);
      continue;
    }

    const italicMatch = remaining.match(/^\*(.+?)\*/);
    if (italicMatch) {
      parts.push(
        <em key={key++} className="italic">
          {italicMatch[1]}
        </em>,
      );
      remaining = remaining.slice(italicMatch[0].length);
      continue;
    }

    const codeMatch = remaining.match(/^`(.+?)`/);
    if (codeMatch) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 bg-muted rounded text-sm font-mono"
        >
          {codeMatch[1]}
        </code>,
      );
      remaining = remaining.slice(codeMatch[0].length);
      continue;
    }

    const nextSpecial = remaining.search(/[\*`@#]/);
    if (nextSpecial === -1) {
      parts.push(remaining);
      break;
    } else if (nextSpecial === 0) {
      parts.push(remaining[0]);
      remaining = remaining.slice(1);
    } else {
      parts.push(remaining.slice(0, nextSpecial));
      remaining = remaining.slice(nextSpecial);
    }
  }

  return <>{parts}</>;
}

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string;
  full_name?: string;
}

function UserProfilePopover({
  userId,
  userName,
  userRole,
  userAvatarUrl,
  teamMembers,
  children,
  isOnline = () => false,
  getUserPresence = () => undefined,
}: {
  userId: string;
  userName: string;
  userRole?: string;
  userAvatarUrl?: string;
  teamMembers: TeamMember[];
  children: React.ReactNode;
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
}) {
  const member = teamMembers.find((m) => m.user_id === userId);
  const displayName = member?.full_name || userName;
  const email = member?.email;
  const role = member?.role || userRole;
  const online = isOnline(userId);
  const presence = getUserPresence(userId);

  const formatTimezone = (tz: string) => {
    const parts = tz.split("/");
    return parts[parts.length - 1].replace(/_/g, " ");
  };

  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start" sideOffset={8}>
        <div className="p-4">
          <div className="flex items-center gap-3">
            <div className="relative flex-shrink-0">
              <Avatar className="h-12 w-12">
                <AvatarImage src={userAvatarUrl} />
                <AvatarFallback className="text-sm">{getInitials(displayName)}</AvatarFallback>
              </Avatar>
              <span className={cn(
                "absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white",
                online ? "bg-emerald-500" : "bg-gray-300"
              )} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm truncate">{displayName}</p>
              {role && (
                <Badge variant="secondary" className="text-[10px] h-4 mt-0.5">
                  {role}
                </Badge>
              )}
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <Circle size={8} className={cn("flex-shrink-0", online ? "fill-emerald-500 text-emerald-500" : "fill-gray-300 text-gray-300")} />
              <span className={online ? "text-emerald-600" : "text-gray-500"}>
                {online ? "Online" : "Offline"}
              </span>
            </div>
            {email && (
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <Mail className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
                <span className="truncate">{email}</span>
              </div>
            )}
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <Globe className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
              <span>{presence?.timezone ? formatTimezone(presence.timezone) : "No timezone set"}</span>
            </div>
          </div>

          {/* Working hours */}
          <MessageAvailabilitySummary availability={presence?.availability} />
        </div>
      </PopoverContent>
    </Popover>
  );
}

const reactionsCache = new Map<
  string,
  { data: ReactionGroup[]; timestamp: number }
>();
const CACHE_TTL = 30000;

const bulkReactionsCache = new Map<
  string,
  { data: Record<string, ReactionGroup[]>; timestamp: number }
>();

const pinnedMessagesCache = new Map<
  string,
  { data: Set<string>; timestamp: number }
>();

interface DayAvailability {
  enabled: boolean;
  start: string;
  end: string;
}

interface UserPresenceInfo {
  user_id: string;
  timezone?: string;
  online_at?: string;
  availability?: Record<string, DayAvailability>;
}

interface MessageListProps {
  messages: ChannelMessageWithUser[];
  loading: boolean;
  userId: string;
  projectId: string;
  teamMembers: TeamMember[];
  onEditMessage: (messageId: string, content: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onReplyInThread?: (message: ChannelMessageWithUser) => void;
  onCreateTask?: (message: ChannelMessageWithUser) => void;
  onCardClick?: (cardNumber: number) => void;
  messagesEndRef?: React.RefObject<HTMLDivElement | null>;
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
}

export function MessageList({
  messages,
  loading,
  userId,
  projectId,
  teamMembers,
  onEditMessage,
  onDeleteMessage,
  onReplyInThread,
  onCreateTask,
  onCardClick,
  messagesEndRef,
  isOnline = () => false,
  getUserPresence = () => undefined,
}: MessageListProps) {
  const [bulkReactions, setBulkReactions] = useState<
    Record<string, ReactionGroup[]>
  >({});
  const [bulkThreads, setBulkThreads] = useState<
    Record<
      string,
      { reply_count: number; last_reply_at: string; last_replier_name?: string }
    >
  >({});
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>(
    {},
  );
  const [pinnedMessageIds, setPinnedMessageIds] = useState<Set<string>>(
    new Set(),
  );
  const [pinnedMessages, setPinnedMessages] = useState<any[]>([]);
  const [showPinnedBanner, setShowPinnedBanner] = useState(false);

  const channelId = messages[0]?.channel_id;

  useEffect(() => {
    if (!channelId) return;

    const cached = pinnedMessagesCache.get(channelId);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      setPinnedMessageIds(cached.data);
      return;
    }

    const fetchPinnedMessages = async () => {
      try {
        const response = await apiFetch(
          `/api/projects/${projectId}/chat/channels/${channelId}/pins`,
        );
        if (response.ok) {
          const data = await response.json();
          const pins = data.pins || [];
          const pinIds = new Set<string>(
            pins.map((p: any) => p.message?.id).filter(Boolean),
          );
          setPinnedMessageIds(pinIds);
          setPinnedMessages(pins);
          pinnedMessagesCache.set(channelId, {
            data: pinIds,
            timestamp: Date.now(),
          });
        }
      } catch (error) {
        console.error("Error fetching pinned messages:", error);
      }
    };

    fetchPinnedMessages();
  }, [channelId, projectId]);

  useEffect(() => {
    if (messages.length === 0 || !channelId) return;

    const attachmentMessages = messages.filter((m) =>
      m.content?.startsWith("📎 "),
    );
    if (attachmentMessages.length === 0) return;

    fetchChannelAttachments(projectId, channelId).then((urls) => {
      setAttachmentUrls(urls);
    });
  }, [messages, projectId, channelId]);

  useEffect(() => {
    if (messages.length === 0) return;

    if (!channelId) return;

    const cacheKey = `${channelId}-${messages.length}-${messages.map((m) => m.id).join(",")}`;
    const cached = bulkReactionsCache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < 5000) {
      setBulkReactions(cached.data);
      return;
    }

    const fetchBulkReactions = async () => {
      try {
        const messageIds = messages.map((m) => m.id).join(",");
        const response = await apiFetch(
          `/api/projects/${projectId}/chat/channels/${channelId}/messages/bulk-metadata?message_ids=${messageIds}`,
        );
        if (response.ok) {
          const data = await response.json();
          const reactions = data.reactions || {};
          const threads = data.threads || {};
          setBulkReactions(reactions);
          setBulkThreads(threads);
          bulkReactionsCache.set(cacheKey, {
            data: reactions,
            timestamp: Date.now(),
          });

          Object.entries(reactions).forEach(([msgId, reactionData]) => {
            reactionsCache.set(`${channelId}-${msgId}`, {
              data: reactionData as ReactionGroup[],
              timestamp: Date.now(),
            });
          });
        }
      } catch (error) {
        console.error("Error fetching bulk reactions:", error);
      }
    };

    fetchBulkReactions();
  }, [messages, projectId, channelId]);

  const refreshPinnedMessages = useCallback(() => {
    if (!channelId) return;
    pinnedMessagesCache.delete(channelId);

    const fetchPins = async () => {
      try {
        const response = await apiFetch(
          `/api/projects/${projectId}/chat/channels/${channelId}/pins`,
        );
        if (response.ok) {
          const data = await response.json();
          const pins = data.pins || [];
          const pinIds = new Set<string>(
            pins.map((p: any) => p.message?.id).filter(Boolean),
          );
          setPinnedMessageIds(pinIds);
          setPinnedMessages(pins);
          pinnedMessagesCache.set(channelId, {
            data: pinIds,
            timestamp: Date.now(),
          });
        }
      } catch (error) {
        console.error("Error refreshing pinned messages:", error);
      }
    };
    fetchPins();
  }, [channelId, projectId]);

  if (loading) {
    return (
      <ScrollArea className="h-full px-6 py-4">
        <div className="space-y-6">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="h-10 w-10 rounded-full shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-20 w-full" />
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        <div className="text-center">
          <p className="text-lg font-medium">No messages yet</p>
          <p className="text-sm">Be the first to send a message!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 py-4 space-y-1">
      {pinnedMessages.length > 0 && (
        <div className="mb-4">
          <button
            onClick={() => setShowPinnedBanner(!showPinnedBanner)}
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors w-full"
          >
            <Pin className="h-4 w-4" />
            <span>
              {pinnedMessages.length} pinned message
              {pinnedMessages.length !== 1 ? "s" : ""}
            </span>
            <span className="text-xs">
              ({showPinnedBanner ? "click to hide" : "click to show"})
            </span>
          </button>

          {showPinnedBanner && (
            <div className="mt-2 space-y-2 p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-lg">
              {pinnedMessages.map((pin) => {
                const msg = pin.message;
                if (!msg) return null;
                const sender = teamMembers.find(
                  (m) => m.user_id === msg.user_id,
                );
                return (
                  <div key={pin.id} className="flex items-start gap-2 text-sm">
                    <Pin className="h-3 w-3 mt-1 text-amber-600 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <span className="font-medium">
                        {sender?.full_name ||
                          sender?.email?.split("@")[0] ||
                          "Unknown"}
                        :{" "}
                      </span>
                      <span className="text-muted-foreground truncate">
                        {msg.content?.substring(0, 100)}
                        {msg.content?.length > 100 ? "..." : ""}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {messages.map((message, index) => {
        const previousMessage = index > 0 ? messages[index - 1] : null;
        const showDateDivider = shouldShowDateDivider(message, previousMessage);
        const isSequential = isMessageSequential(message, previousMessage);

        return (
          <div key={message.id}>
            {showDateDivider && (
              <DateDivider date={new Date(message.created_at)} />
            )}
            <MessageItem
              message={message}
              isSequential={isSequential}
              isOwnMessage={message.user_id === userId}
              userId={userId}
              projectId={projectId}
              onEdit={onEditMessage}
              onDelete={onDeleteMessage}
              onReplyInThread={onReplyInThread}
              onCreateTask={onCreateTask}
              onCardClick={onCardClick}
              teamMembers={teamMembers}
              initialReactions={bulkReactions[message.id] || []}
              attachmentUrls={attachmentUrls}
              isPinned={pinnedMessageIds.has(message.id)}
              onPinChange={refreshPinnedMessages}
              threadInfo={bulkThreads[message.id]}
              isOnline={isOnline}
              getUserPresence={getUserPresence}
            />
          </div>
        );
      })}
      {messagesEndRef && <div ref={messagesEndRef} />}
    </div>
  );
}

interface MessageItemProps {
  message: ChannelMessageWithUser;
  isSequential: boolean;
  isOwnMessage: boolean;
  userId: string;
  projectId: string;
  onEdit: (messageId: string, content: string) => void;
  onDelete: (messageId: string) => void;
  onReplyInThread?: (message: ChannelMessageWithUser) => void;
  onCreateTask?: (message: ChannelMessageWithUser) => void;
  onCardClick?: (cardNumber: number) => void;
  teamMembers: TeamMember[];
  initialReactions?: ReactionGroup[];
  attachmentUrls: Record<string, string>;
  isPinned?: boolean;
  onPinChange?: () => void;
  threadInfo?: {
    reply_count: number;
    last_reply_at: string;
    last_replier_name?: string;
  };
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
}

function MessageItem({
  message,
  isSequential,
  isOwnMessage,
  userId,
  projectId,
  onEdit,
  onDelete,
  onReplyInThread,
  onCreateTask,
  onCardClick,
  teamMembers,
  initialReactions = [],
  attachmentUrls,
  isPinned: initialIsPinned = false,
  onPinChange,
  threadInfo,
  isOnline = () => false,
  getUserPresence = () => undefined,
}: MessageItemProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [reactions, setReactions] = useState<ReactionGroup[]>(initialReactions);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(initialIsPinned);
  const [pinLoading, setPinLoading] = useState(false);
  const [showImageReview, setShowImageReview] = useState(false);
  const [showSaveToDrive, setShowSaveToDrive] = useState(false);
  const [showAddToBoard, setShowAddToBoard] = useState(false);
  const [savedToDrive, setSavedToDrive] = useState(false);
  const [addedToBoard, setAddedToBoard] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    setIsPinned(initialIsPinned);
  }, [initialIsPinned]);

  const isAttachment = message.content.startsWith("📎 ");
  const attachmentFileName = isAttachment
    ? message.content.replace("📎 ", "")
    : null;
  const attachmentUrl = isAttachment ? attachmentUrls[message.id] : null;

  const isImageAttachment =
    isAttachment && /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(message.content);
  const isVideoAttachment =
    isAttachment && /\.(mp4|webm|mov|avi)$/i.test(message.content);
  const isReviewableAttachment = isImageAttachment || isVideoAttachment;

  const imageFileName = attachmentFileName;
  const imageUrl = attachmentUrl;

  const uploaderName = message.user_name || "Unknown User";
  const currentUserMemberInfo = teamMembers.find((m) => m.user_id === userId);

  useEffect(() => {
    if (initialReactions.length > 0) {
      setReactions(initialReactions);
    }
  }, [initialReactions]);

  const fetchReactions = useCallback(
    async (forceRefresh = false) => {
      const cacheKey = `${message.channel_id}-${message.id}`;
      const cached = reactionsCache.get(cacheKey);

      if (
        !forceRefresh &&
        cached &&
        Date.now() - cached.timestamp < CACHE_TTL
      ) {
        setReactions(cached.data);
        return;
      }

      try {
        const response = await apiFetch(
          `/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/reactions`,
        );
        if (response.ok) {
          const data = await response.json();
          const grouped = data.grouped || [];
          setReactions(grouped);
          reactionsCache.set(cacheKey, {
            data: grouped,
            timestamp: Date.now(),
          });
        }
      } catch (error) {
        console.error("Error fetching reactions:", error);
      }
    },
    [projectId, message.channel_id, message.id],
  );

  const handleAddReaction = async (emoji: string) => {
    const existingReaction = reactions.find(
      (r) => r.emoji === emoji && r.hasReacted,
    );

    if (existingReaction) {
      setReactions((prev) =>
        prev
          .map((r) =>
            r.emoji === emoji
              ? { ...r, count: r.count - 1, hasReacted: false }
              : r,
          )
          .filter((r) => r.count > 0),
      );
    } else {
      const existing = reactions.find((r) => r.emoji === emoji);
      if (existing) {
        setReactions((prev) =>
          prev.map((r) =>
            r.emoji === emoji
              ? { ...r, count: r.count + 1, hasReacted: true }
              : r,
          ),
        );
      } else {
        setReactions((prev) => [
          ...prev,
          { emoji, count: 1, users: [userId], hasReacted: true },
        ]);
      }
    }

    setReactionPickerOpen(false);

    try {
      if (existingReaction) {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/reactions?emoji=${encodeURIComponent(emoji)}`,
          { method: "DELETE" },
        );
        if (!res.ok) {
          const error = await res.json();
          console.error("Failed to remove reaction:", error);
          toast({
            title: "Error",
            description: error.error || "Failed to remove reaction",
            variant: "destructive",
          });
        }
      } else {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/reactions`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ emoji }),
          },
        );
        if (!res.ok) {
          const error = await res.json();
          console.error("Failed to add reaction:", error);
          toast({
            title: "Error",
            description: error.error || "Failed to add reaction",
            variant: "destructive",
          });
        }
      }
      fetchReactions(true);
    } catch (error) {
      console.error("Error toggling reaction:", error);
      toast({
        title: "Error",
        description: "Failed to update reaction",
        variant: "destructive",
      });
      fetchReactions(true);
    }
  };

  const handlePinMessage = async () => {
    setPinLoading(true);
    try {
      if (isPinned) {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/pin`,
          { method: "DELETE" },
        );
        if (!res.ok) {
          const error = await res.json();
          throw new Error(error.error || "Failed to unpin message");
        }
        setIsPinned(false);
        onPinChange?.();
        toast({
          title: "Message unpinned",
          description: "The message has been unpinned from this channel",
        });
      } else {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/pin`,
          { method: "POST" },
        );
        if (!res.ok) {
          const error = await res.json();
          throw new Error(error.error || "Failed to pin message");
        }
        setIsPinned(true);
        onPinChange?.();
        toast({
          title: "Message pinned",
          description: "The message has been pinned to this channel",
        });
      }
    } catch (error) {
      console.error("Pin error:", error);
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to update pin",
        variant: "destructive",
      });
    } finally {
      setPinLoading(false);
    }
  };

  const handleSaveEdit = () => {
    if (editContent.trim() && editContent !== message.content) {
      onEdit(message.id, editContent);
    }
    setIsEditing(false);
  };

  const handleCancelEdit = () => {
    setEditContent(message.content);
    setIsEditing(false);
  };

  const handleEditKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      handleCancelEdit();
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSaveEdit();
    }
  };

  const userName = message.user_name || "Unknown User";
  const userRole = message.user_role;
  const timestamp = format(new Date(message.created_at), "h:mm a");
  const shortTimestamp = format(new Date(message.created_at), "h:mm");

  const isReviewNotification = message.content.startsWith(
    "🔍 REVIEW_NOTIFICATION:",
  );

  const currentUserMember = teamMembers.find((m) => m.user_id === userId);
  const currentUserName =
    currentUserMember?.full_name ||
    currentUserMember?.email?.split("@")[0] ||
    "";
  const isMentioned =
    currentUserName &&
    message.content.toLowerCase().includes(`@${currentUserName.toLowerCase()}`);

  if (isReviewNotification) {
    return (
      <div className="py-2 px-2">
        <MessageContent
          content={message.content}
          projectId={projectId}
          channelId={message.channel_id}
          messageId={message.id}
          attachmentUrls={attachmentUrls}
          onCardClick={onCardClick}
          userName={userName}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "group relative -mx-2 px-2 rounded-md transition-colors",
        isSequential ? "py-0.5" : "pt-3 pb-1 mt-1",
        isMentioned ? "bg-yellow-50/60 border-l-2 border-yellow-400" : "hover:bg-black/[0.04]",
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="flex gap-3">
        {!isSequential ? (
          <UserProfilePopover
            userId={message.user_id}
            userName={userName}
            userRole={userRole}
            userAvatarUrl={message.user_avatar_url}
            teamMembers={teamMembers}
            isOnline={isOnline}
            getUserPresence={getUserPresence}
          >
            <button className="relative shrink-0 rounded-full hover:ring-2 hover:ring-gray-200 transition-all cursor-pointer">
              <Avatar className="h-10 w-10">
                <AvatarImage src={message.user_avatar_url} />
                <AvatarFallback>{getInitials(userName)}</AvatarFallback>
              </Avatar>
              <span className={cn(
                "absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white",
                isOnline(message.user_id) ? "bg-emerald-500" : "bg-gray-300"
              )} />
            </button>
          </UserProfilePopover>
        ) : (
          <div className="w-10 shrink-0 flex items-center justify-end pr-1">
            <span
              className={cn(
                "text-[10px] text-muted-foreground whitespace-nowrap transition-opacity duration-100",
                isHovered ? "opacity-100" : "opacity-0",
              )}
            >
              {shortTimestamp}
            </span>
          </div>
        )}

        <div className="flex-1 min-w-0">
          {!isSequential && (
            <div className="flex items-baseline gap-2 mb-1">
              <UserProfilePopover
                userId={message.user_id}
                userName={userName}
                userRole={userRole}
                userAvatarUrl={message.user_avatar_url}
                teamMembers={teamMembers}
              >
                <button className="font-semibold text-sm hover:underline cursor-pointer">
                  {userName}
                </button>
              </UserProfilePopover>
              {userRole && (
                <Badge variant="secondary" className="text-xs h-5">
                  {userRole}
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">{timestamp}</span>
              {message.is_edited && (
                <span className="text-xs text-muted-foreground">(edited)</span>
              )}
              {isPinned && (
                <span className="inline-flex items-center gap-1 text-xs text-amber-600">
                  <Pin className="h-3 w-3" />
                  Pinned
                </span>
              )}
            </div>
          )}

          {isEditing ? (
            <div className="space-y-1.5">
              <div className="rounded-lg border border-[#E4E7EB] bg-white shadow-sm overflow-hidden focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary transition-shadow">
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  onKeyDown={handleEditKeyDown}
                  className="w-full px-3 py-2 text-sm resize-none focus:outline-none bg-transparent min-h-[60px] max-h-[160px]"
                  rows={2}
                  autoFocus
                />
                <div className="flex items-center justify-between px-2 py-1.5 border-t border-[#E4E7EB] bg-gray-50/50">
                  <div className="flex items-center gap-3 text-[11px] text-gray-400">
                    <span>
                      <kbd className="px-1 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">Esc</kbd> cancel
                    </span>
                    <span>
                      <kbd className="px-1 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">&crarr;</kbd> save
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={handleCancelEdit}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      className="h-7 px-3 text-xs"
                      onClick={handleSaveEdit}
                      disabled={!editContent.trim() || editContent === message.content}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              <MessageContent
                content={message.content}
                projectId={projectId}
                channelId={message.channel_id}
                messageId={message.id}
                attachmentUrls={attachmentUrls}
                onCardClick={onCardClick}
                userName={message.user_name}
              />
              {reactions.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {reactions.map((reaction) => (
                    <TooltipProvider key={reaction.emoji}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            onClick={() => handleAddReaction(reaction.emoji)}
                            className={cn(
                              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-sm border transition-colors",
                              reaction.hasReacted
                                ? "bg-primary/10 border-primary/30 text-primary"
                                : "bg-muted/50 border-border hover:bg-muted",
                            )}
                          >
                            <span>{reaction.emoji}</span>
                            <span className="text-xs font-medium">
                              {reaction.count}
                            </span>
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {reaction.hasReacted
                            ? "Click to remove"
                            : "Click to add"}
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  ))}
                  <Popover>
                    <PopoverTrigger asChild>
                      <button className="inline-flex items-center justify-center h-6 w-6 rounded-full border border-dashed border-border hover:bg-muted transition-colors">
                        <SmilePlus className="h-3 w-3 text-muted-foreground" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-2" align="start">
                      <div className="grid grid-cols-4 gap-1">
                        {QUICK_REACTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            onClick={() => handleAddReaction(emoji)}
                            className="p-2 text-xl hover:bg-accent rounded transition-colors"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              )}

              {threadInfo && threadInfo.reply_count > 0 && (
                <button
                  onClick={() => onReplyInThread?.(message)}
                  className="flex items-center gap-2 mt-1 text-sm text-primary hover:bg-primary/5 rounded-md px-1.5 py-0.5 -ml-1.5 transition-colors"
                >
                  <Reply className="h-3.5 w-3.5" />
                  <span className="font-medium">
                    {threadInfo.reply_count}{" "}
                    {threadInfo.reply_count === 1 ? "reply" : "replies"}
                  </span>
                  {threadInfo.last_replier_name && (
                    <span className="text-muted-foreground">
                      from {threadInfo.last_replier_name}
                    </span>
                  )}
                  {threadInfo.last_reply_at && (
                    <span className="text-muted-foreground">
                      ·{" "}
                      {formatDistanceToNow(new Date(threadInfo.last_reply_at), {
                        addSuffix: true,
                      })}
                    </span>
                  )}
                </button>
              )}
            </>
          )}
        </div>

        <div
          className={cn(
            "absolute top-0 right-2 bg-white border border-[#E4E7EB] rounded-lg shadow-sm flex p-0.5 gap-0.5 transition-all duration-100",
            isHovered && !isEditing
              ? "opacity-100 scale-100"
              : "opacity-0 scale-95 pointer-events-none",
          )}
          style={{ transform: "translateY(-50%)" }}
        >
          <Popover
            open={reactionPickerOpen}
            onOpenChange={setReactionPickerOpen}
          >
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title="Add reaction"
              >
                <Smile className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className="w-auto p-2"
              align="center"
              sideOffset={4}
            >
              <div className="grid grid-cols-4 gap-1">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => handleAddReaction(emoji)}
                    className="p-2 text-xl hover:bg-accent rounded transition-colors"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Reply in thread"
            onClick={() => onReplyInThread?.(message)}
          >
            <Reply className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Create task"
            onClick={() => onCreateTask?.(message)}
          >
            <ListTodo className="h-4 w-4" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              <DropdownMenuGroup>
                <DropdownMenuItem
                  onClick={() => navigator.clipboard.writeText(message.content)}
                >
                  <Copy className="h-4 w-4 mr-2 text-gray-400" />
                  Copy text
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={handlePinMessage}
                  disabled={pinLoading}
                >
                  <Pin className="h-4 w-4 mr-2 text-gray-400" />
                  {isPinned ? "Unpin message" : "Pin message"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => onCreateTask?.(message)}
                >
                  <ListTodo className="h-4 w-4 mr-2 text-gray-400" />
                  Create task
                </DropdownMenuItem>
              </DropdownMenuGroup>
              {isAttachment && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Attachment</DropdownMenuLabel>
                  <DropdownMenuGroup>
                    {isReviewableAttachment && attachmentUrl && (
                      <DropdownMenuItem onClick={() => setShowImageReview(true)}>
                        <MessageSquarePlus className="h-4 w-4 mr-2 text-gray-400" />
                        Review {isImageAttachment ? "Image" : "Video"}
                      </DropdownMenuItem>
                    )}
                    {attachmentUrl && (
                      <>
                        <DropdownMenuItem
                          onClick={() => setShowSaveToDrive(true)}
                          disabled={savedToDrive}
                        >
                          {savedToDrive ? (
                            <CheckCircle2 className="h-4 w-4 mr-2 text-green-500" />
                          ) : (
                            <HardDrive className="h-4 w-4 mr-2 text-gray-400" />
                          )}
                          {savedToDrive ? "Saved to Drive" : "Save to Drive"}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => setShowAddToBoard(true)}
                          disabled={!!addedToBoard}
                        >
                          {addedToBoard ? (
                            <CheckCircle2 className="h-4 w-4 mr-2 text-green-500" />
                          ) : (
                            <LayoutGrid className="h-4 w-4 mr-2 text-gray-400" />
                          )}
                          {addedToBoard ? `Added to ${addedToBoard}` : "Add to Board"}
                        </DropdownMenuItem>
                      </>
                    )}
                    {!attachmentUrl && (
                      <DropdownMenuItem
                        disabled
                        className="text-muted-foreground"
                      >
                        <HardDrive className="h-4 w-4 mr-2 text-gray-400" />
                        Loading attachment...
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuGroup>
                </>
              )}
              {isOwnMessage && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem onClick={() => setIsEditing(true)}>
                      <Edit2 className="h-4 w-4 mr-2 text-gray-400" />
                      Edit message
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => onDelete(message.id)}
                      className="text-red-600 focus:text-red-600 focus:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete message
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {showImageReview && attachmentUrl && attachmentFileName && (
        <ReviewViewer
          file={{
            id: message.id,
            name: attachmentFileName,
            type: "file",
            mime_type: isImageAttachment ? "image/*" : "video/*",
            url: attachmentUrl,
          }}
          projectId={projectId}
          onClose={() => setShowImageReview(false)}
        />
      )}

      {showSaveToDrive && attachmentUrl && attachmentFileName && (
        <SaveToDriveModal
          open={showSaveToDrive}
          onOpenChange={setShowSaveToDrive}
          projectId={projectId}
          file={{
            name: attachmentFileName,
            url: attachmentUrl,
            mimeType: isImageAttachment ? "image/*" : isVideoAttachment ? "video/*" : undefined,
          }}
          onSaved={() => {
            setSavedToDrive(true);
            toast({
              title: "Saved to Drive",
              description: `${attachmentFileName} has been saved to your Drive`,
            });
          }}
        />
      )}

      {showAddToBoard && attachmentUrl && attachmentFileName && (
        <AddToBoardModal
          open={showAddToBoard}
          onOpenChange={setShowAddToBoard}
          projectId={projectId}
          attachment={{
            name: attachmentFileName,
            url: attachmentUrl,
            mimeType: isImageAttachment ? "image/*" : isVideoAttachment ? "video/*" : undefined,
          }}
          onAdded={(videoId, videoTitle) => {
            setAddedToBoard(videoTitle);
            toast({
              title: "Added to Board",
              description: `${attachmentFileName} has been added to ${videoTitle}`,
            });
          }}
        />
      )}
    </div>
  );
}
