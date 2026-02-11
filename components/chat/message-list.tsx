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
  const today = new Date();
  let label = format(date, "MMMM d, yyyy");
  if (isToday(date)) label = "Today";
  else if (isYesterday(date)) label = "Yesterday";
  return (
    <div className="flex items-center my-4">
      <div className="flex-1 h-px bg-border" />
      <span className="mx-3 text-xs text-muted-foreground bg-background px-2 py-0.5 rounded">
        {label}
      </span>
      <div className="flex-1 h-px bg-border" />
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

import { useState, useEffect, useCallback, useRef } from "react";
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
  HardDrive,
  LayoutGrid,
  CheckCircle2,
} from "lucide-react";
import { SaveToDriveModal } from "@/components/drive/save-to-drive-modal";
import { AddToBoardModal } from "@/components/chat/add-to-board-modal";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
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
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { cn } from "@/lib/utils";
import { format, isToday, isYesterday, formatDistanceToNow } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";

const QUICK_REACTIONS = ["👍", "❤️", "😂", "🎉", "🤔", "👏", "🔥", "✅"];

function CodeBlock({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content.trim());
      setCopied(true);
      toast({ title: "Copied to clipboard" });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "Failed to copy", variant: "destructive" });
    }
  };

  return (
    <div className="relative my-2 rounded-md border border-[#e4e4e7] bg-[#e4e4e7] dark:bg-[#e4e4e7] dark:border-[#e4e4e7]">
      <button
        type="button"
        onClick={handleCopy}
        className="absolute right-2 top-2 p-1.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-muted-foreground hover:text-foreground transition-colors"
        title="Copy to clipboard"
        aria-label="Copy to clipboard"
      >
        {copied ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>
      <pre className="p-3 pr-10 overflow-x-auto text-sm font-mono text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap wrap-break-word">
        <code>{content.trim()}</code>
      </pre>
    </div>
  );
}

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

/** Build a display URL for chat attachment images. Uses the message-attachment image endpoint so images load reliably. */
function getAttachmentImageDisplayUrl(
  projectId: string,
  channelId: string,
  messageId: string,
): string {
  return `/api/projects/${projectId}/chat/channels/${channelId}/attachments/${messageId}/image`;
}

function ImageAttachment({
  fileName,
  imageUrl,
  imageDisplayUrl,
  isLoading,
}: {
  fileName: string;
  imageUrl: string | null;
  /** URL to use for <img src> (e.g. proxied); falls back to imageUrl if not provided. */
  imageDisplayUrl?: string | null;
  isLoading: boolean;
}) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const src = imageDisplayUrl ?? imageUrl;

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

  if (!src || imageError) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
        <Paperclip className="h-4 w-4" />
        <span>{fileName}</span>
      </div>
    );
  }

  return (
    <div className="mt-1">
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <button
          type="button"
          className="block text-left w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-lg"
          onClick={() => setLightboxOpen(true)}
        >
          <div className="relative max-w-sm">
            {!imageLoaded && (
              <div className="w-64 h-48 rounded-lg overflow-hidden">
                <Skeleton className="w-full h-full" />
              </div>
            )}
            <img
              src={src}
              alt={fileName}
              className={cn(
                "max-w-sm max-h-64 rounded-lg border border-border shadow-sm hover:shadow-md transition-shadow cursor-pointer",
                !imageLoaded && "absolute opacity-0 pointer-events-none",
              )}
              onLoad={() => setImageLoaded(true)}
              onError={() => setImageError(true)}
            />
          </div>
          <span className="text-xs text-muted-foreground mt-1 flex items-center gap-1 cursor-pointer hover:underline">
            <Paperclip className="h-3 w-3" />
            {fileName}
          </span>
        </button>
        <DialogContent
          className="max-w-[95vw] max-h-[95vh] w-auto p-2 gap-0 border-0 bg-black/90 text-white focus:outline-none [&>button]:text-white [&>button]:hover:bg-white/20"
          onClick={() => setLightboxOpen(false)}
        >
          <VisuallyHidden>
            <DialogTitle>Image: {fileName}</DialogTitle>
          </VisuallyHidden>
          <img
            src={src}
            alt={fileName}
            className="max-w-full max-h-[90vh] w-auto h-auto object-contain rounded"
            onClick={(e) => e.stopPropagation()}
          />
        </DialogContent>
      </Dialog>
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
    const imageDisplayUrl = getAttachmentImageDisplayUrl(projectId, channelId, messageId);

    if (isImage) {
      return (
        <ImageAttachment
          fileName={fileName}
          imageUrl={attachmentUrls[messageId] || null}
          imageDisplayUrl={imageDisplayUrl}
          isLoading={false}
        />
      );
    }

    const fileUrl = attachmentUrls[messageId];
    const downloadUrl = `/api/projects/${projectId}/chat/channels/${channelId}/attachments/${messageId}/download`;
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
            <a
              href={downloadUrl}
              download={fileName}
              rel="noopener noreferrer"
              aria-label={`Download ${fileName}`}
            >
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

function parseRegularContent(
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

function parseMarkdown(
  text: string,
  projectId: string,
  onCardClick?: (cardNumber: number) => void,
): React.ReactNode {
  // Split by fenced code block delimiter (```) so that ```...``` is rendered as CodeBlock
  const parts = text.split("```");

  if (parts.length >= 2) {
    const segments: React.ReactNode[] = [];
    parts.forEach((part, i) => {
      if (i % 2 === 1) {
        // Content between ``` and ```; trim to avoid leading/trailing blank lines in the block
        const codeContent = part.trim();
        segments.push(<CodeBlock key={`code-${i}`} content={codeContent} />);
      } else if (part) {
        segments.push(
          <span key={`text-${i}`}>
            {parseRegularContent(part, projectId, onCardClick)}
          </span>,
        );
      }
    });
    return <>{segments}</>;
  }

  return parseRegularContent(text, projectId, onCardClick);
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

    // Bold+italic (***...***) - check before bold/italic to avoid capturing extra asterisks
    const boldItalicMatch = remaining.match(/^\*\*\*(.+?)\*\*\*/);
    if (boldItalicMatch) {
      parts.push(
        <strong key={key++} className="font-semibold">
          <em className="italic">{boldItalicMatch[1]}</em>
        </strong>,
      );
      remaining = remaining.slice(boldItalicMatch[0].length);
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

    const codeMatch = remaining.match(/^`([^`]*)`/);
    if (codeMatch) {
      parts.push(
        <code
          key={key++}
          className="inline-block px-2 py-1 bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-md text-sm font-mono"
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
  avatar_url?: string | null;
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

interface MessageListProps {
  messages: ChannelMessageWithUser[];
  loading: boolean;
  userId: string;
  projectId: string;
  teamMembers: TeamMember[];
  onEditMessage: (messageId: string, content: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onReplyInThread?: (message: ChannelMessageWithUser) => void;
  onCardClick?: (cardNumber: number) => void;
  messagesEndRef?: React.RefObject<HTMLDivElement | null>;
  can?: (permission: string) => boolean;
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
  onCardClick,
  messagesEndRef,
  can = () => true,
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
  const messageRefsMap = useRef<Map<string, HTMLDivElement>>(new Map());

  const channelId = messages[0]?.channel_id;

  const scrollToMessage = useCallback((messageId: string) => {
    const el = messageRefsMap.current.get(messageId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, []);

  useEffect(() => {
    messageRefsMap.current.clear();
  }, [channelId]);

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

    const hasAttachmentMessages =
      messages.some((m) => m.content?.startsWith("📎 ")) ||
      messages.some((m) => (m as ChannelMessageWithUser & { attachments?: string[] }).attachments?.length);
    if (!hasAttachmentMessages) return;

    const fromMessages: Record<string, string> = {};
    for (const m of messages) {
      const att = (m as ChannelMessageWithUser & { attachments?: string[] }).attachments;
      if (att?.[0]) fromMessages[m.id] = att[0];
    }
    setAttachmentUrls((prev) => ({ ...prev, ...fromMessages }));

    fetchChannelAttachments(projectId, channelId).then((urls) => {
      setAttachmentUrls((prev) => ({ ...prev, ...urls }));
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
                  <button
                    key={pin.id}
                    type="button"
                    onClick={() => scrollToMessage(msg.id)}
                    className="flex items-start gap-2 text-sm w-full text-left rounded-md hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors p-1.5 -m-1.5"
                  >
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
                  </button>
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
          <div
            key={message.id}
            ref={(el) => {
              if (el) messageRefsMap.current.set(message.id, el);
            }}
          >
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
              onCardClick={onCardClick}
              teamMembers={teamMembers}
              initialReactions={bulkReactions[message.id] || []}
              attachmentUrls={attachmentUrls}
              isPinned={pinnedMessageIds.has(message.id)}
              onPinChange={(messageId, pinned) => {
                setPinnedMessageIds((prev) =>
                  pinned
                    ? new Set([...prev, messageId])
                    : new Set([...prev].filter((id) => id !== messageId)),
                );
                refreshPinnedMessages();
              }}
              threadInfo={bulkThreads[message.id]}
              can={can}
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
  onCardClick?: (cardNumber: number) => void;
  teamMembers: TeamMember[];
  initialReactions?: ReactionGroup[];
  attachmentUrls: Record<string, string>;
  isPinned?: boolean;
  onPinChange?: (messageId: string, pinned: boolean) => void;
  threadInfo?: {
    reply_count: number;
    last_reply_at: string;
    last_replier_name?: string;
  };
  can?: (permission: string) => boolean;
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
  onCardClick,
  teamMembers,
  initialReactions = [],
  attachmentUrls,
  isPinned: initialIsPinned = false,
  onPinChange,
  threadInfo,
  can = () => true,
}: MessageItemProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [reactions, setReactions] = useState<ReactionGroup[]>(initialReactions);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(initialIsPinned);
  const [pinLoading, setPinLoading] = useState(false);
  const [showSaveToDrive, setShowSaveToDrive] = useState(false);
  const [showAddToBoard, setShowAddToBoard] = useState(false);
  const [savedToDrive, setSavedToDrive] = useState(false);
  const [addedToBoard, setAddedToBoard] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    setIsPinned(initialIsPinned);
  }, [initialIsPinned]);

  const hasAttachmentContent = message.content.startsWith("📎 ");
  const hasAttachmentsArray = (message.attachments?.length ?? 0) > 0;
  const isAttachment = hasAttachmentContent || hasAttachmentsArray;
  const attachmentFileName = hasAttachmentContent
    ? message.content.replace("📎 ", "")
    : hasAttachmentsArray
      ? (() => {
        try {
          const url = message.attachments?.[0];
          if (typeof url === "string") {
            const path = new URL(url).pathname;
            const segment = path.split("/").filter(Boolean).pop();
            return segment ? decodeURIComponent(segment) : "Attachment";
          }
        } catch {
          return "Attachment";
        }
        return "Attachment";
      })()
      : null;
  const attachmentUrl = isAttachment
    ? (attachmentUrls[message.id] ?? message.attachments?.[0] ?? null)
    : null;

  const isImageAttachment =
    isAttachment && attachmentFileName !== null && /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(attachmentFileName);
  const isVideoAttachment =
    isAttachment && attachmentFileName !== null && /\.(mp4|webm|mov|avi)$/i.test(attachmentFileName);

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
        onPinChange?.(message.id, false);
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
        onPinChange?.(message.id, true);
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

  const userName = message.user_name || "Unknown User";
  const userRole = message.user_role;
  const timestamp = format(new Date(message.created_at), "h:mm a");
  const shortTimestamp = format(new Date(message.created_at), "h:mm");
  const messageAuthor = teamMembers.find((m) => m.user_id === message.user_id);
  const avatarUrl = message.user_avatar_url ?? messageAuthor?.avatar_url ?? undefined;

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
        (isSequential && !isOwnMessage) ? "py-0.5" : "py-2 mt-2",
        isMentioned && "bg-yellow-50 border-l-2 border-yellow-400",
      )}
      style={{
        backgroundColor: isHovered
          ? isMentioned
            ? "rgba(250, 204, 21, 0.15)"
            : "rgba(0,0,0,0.03)"
          : isMentioned
            ? "rgba(254, 249, 195, 0.5)"
            : "transparent",
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="flex gap-3">
        {(!isSequential || isOwnMessage) ? (
          <Avatar className="h-10 w-10 shrink-0">
            <AvatarImage src={avatarUrl} />
            <AvatarFallback>{getInitials(userName)}</AvatarFallback>
          </Avatar>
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
          {(!isSequential || isOwnMessage) && (
            <div className="flex items-baseline gap-2 mb-1">
              <span className="font-semibold text-sm">{userName}</span>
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
            <div className="space-y-2">
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="w-full p-2 border rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-primary"
                rows={3}
                autoFocus
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={handleSaveEdit}>
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={handleCancelEdit}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <>
              {isSequential && !isOwnMessage && isPinned && (
                <div className="mb-1">
                  <span className="inline-flex items-center gap-1 text-xs text-amber-600">
                    <Pin className="h-3 w-3" />
                    Pinned
                  </span>
                </div>
              )}
              <MessageContent
                content={
                  isAttachment && attachmentFileName
                    ? `📎 ${attachmentFileName}`
                    : message.content
                }
                projectId={projectId}
                channelId={message.channel_id}
                messageId={message.id}
                attachmentUrls={{
                  ...attachmentUrls,
                  ...(attachmentUrl && message.id
                    ? { [message.id]: attachmentUrl }
                    : {}),
                }}
                onCardClick={onCardClick}
                userName={message.user_name}
              />
              {isSequential && !isOwnMessage && message.is_edited && (
                <span className="text-[10px] text-muted-foreground ml-0.5">(edited)</span>
              )}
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
                  className="flex items-center gap-2 mt-1 text-sm text-primary hover:underline"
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
            "absolute top-0 right-2 bg-background border border-border rounded-md shadow-sm flex transition-opacity duration-100",
            isHovered && !isEditing
              ? "opacity-100"
              : "opacity-0 pointer-events-none",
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
                className="h-8 w-8"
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
            className="h-8 w-8"
            title="Reply in thread"
            onClick={() => onReplyInThread?.(message)}
          >
            <Reply className="h-4 w-4" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() => navigator.clipboard.writeText(message.content)}
              >
                <Copy className="h-4 w-4 mr-2" />
                Copy text
              </DropdownMenuItem>
              {can("chat_pin_messages") && (
                <DropdownMenuItem
                  onClick={handlePinMessage}
                  disabled={pinLoading}
                >
                  <Pin className="h-4 w-4 mr-2" />
                  {isPinned ? "Unpin message" : "Pin message"}
                </DropdownMenuItem>
              )}
              {isAttachment && (
                <>
                  <DropdownMenuSeparator />
                  {attachmentUrl && (
                    <>
                      <DropdownMenuItem
                        onClick={() => setShowSaveToDrive(true)}
                        disabled={savedToDrive}
                      >
                        {savedToDrive ? (
                          <CheckCircle2 className="h-4 w-4 mr-2 text-green-500" />
                        ) : (
                          <HardDrive className="h-4 w-4 mr-2" />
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
                          <LayoutGrid className="h-4 w-4 mr-2" />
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
                      <HardDrive className="h-4 w-4 mr-2" />
                      Loading attachment...
                    </DropdownMenuItem>
                  )}
                </>
              )}
              {isOwnMessage && can("chat_delete_own_messages") && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setIsEditing(true)}>
                    <Edit2 className="h-4 w-4 mr-2" />
                    Edit message
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => onDelete(message.id)}
                    className="text-destructive"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete message
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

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
