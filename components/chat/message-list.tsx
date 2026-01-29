"use client";
function shouldShowDateDivider(
  current: ChannelMessageWithUser,
  previous: ChannelMessageWithUser | null,
): boolean {
  if (!previous) return true;
  const currentDate = new Date(current.created_at);
  const previousDate = new Date(previous.created_at);
  return currentDate.toDateString() !== previousDate.toDateString();
}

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

function DateDivider({ date }: { date: Date }) {
  const today = new Date();
  let label = format(date, "MMMM d, yyyy");
  if (isToday(date)) label = "Today";
  else if (isYesterday(date)) label = "Yesterday";
  return (
    <div className="flex items-center my-4">
      <div className="flex-1 h-px bg-[#e2e5e9]" />
      <span className="mx-3 text-xs text-muted-foreground bg-background px-2 py-0.5 rounded">
        {label}
      </span>
      <div className="flex-1 h-px bg-[#e2e5e9]" />
    </div>
  );
}

function getInitials(name: string): string {
  if (!name) return "?";
  const parts = name.split(" ");
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

import { useState, useEffect, useCallback, useRef } from "react";
import { ChannelMessageWithUser } from "@/lib/types/chat.types";
import { ReactionGroup } from "@/lib/types/reactions.types";
import { createClient } from "@/lib/supabase/client";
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
} from "lucide-react";
import { SaveToDriveModal } from "@/components/drive/save-to-drive-modal";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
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
import { cn } from "@/lib/utils";
import { format, isToday, isYesterday, formatDistanceToNow } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { getChatBackendBase } from "@/lib/chat-api";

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

function getFileNameFromUrl(url: string): string {
  if (!url) return "Image";
  try {
    const path = new URL(url).pathname;
    const name = path.split("/").filter(Boolean).pop() || "";
    return name || "Image";
  } catch {
    return "Image";
  }
}

function getFileTypeLabelFromName(name: string): string {
  const ext = name.includes(".") ? name.split(".").pop()?.toUpperCase() : "";
  if (ext) return ext;
  return "Image";
}

/** Strip leading "timestamp-" from stored filenames (e.g. "1769556813358-2.png" → "2.png"). */
function getDisplayFileName(raw: string): string {
  if (!raw || typeof raw !== "string") return raw;
  const match = raw.match(/^\d+-(.+)$/);
  return match ? match[1] : raw;
}

function getChatImageDisplayUrl(url: string, projectId: string): string {
  if (!url || typeof url !== "string") return url;
  if (!projectId) return url;
  const t = url.trim();
  if (t.startsWith("http://") || t.startsWith("https://")) {
    return `/api/chat/proxy-attachment?url=${encodeURIComponent(t)}&projectId=${encodeURIComponent(projectId)}`;
  }
  return t;
}


/** Chip-style display for a sent image attachment, matching the composer’s pending-file chip */
function SentImageAttachment({
  imageUrl,
  fileName,
  typeLabel,
  projectId,
}: {
  imageUrl: string;
  fileName: string;
  typeLabel: string;
  projectId: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [showEnlarged, setShowEnlarged] = useState(false);
  const displaySrc = getChatImageDisplayUrl(imageUrl, projectId);

  const openEnlarged = () => {
    if (!error) setShowEnlarged(true);
  };

  return (
    <div className="rounded-lg border border-[#e2e5e9] bg-muted/30 overflow-hidden max-w-[280px]">
      <button
        type="button"
        onClick={openEnlarged}
        className="block w-[200px] h-[200px] shrink-0 bg-muted relative cursor-pointer border-0 p-0 text-left focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 rounded-t-lg"
        aria-label="Enlarge image"
      >
        {!loaded && !error && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Skeleton className="w-full h-full rounded-none" />
          </div>
        )}
        {error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm text-muted-foreground">
            <FileText className="h-10 w-10" />
            <span>Image could not be loaded</span>
            <span className="text-xs">Open link to view</span>
          </div>
        ) : (
          <img
            src={displaySrc}
            alt={fileName}
            className={cn(
              "w-[200px] h-[200px] object-contain bg-muted",
              !loaded && "invisible absolute inset-0"
            )}
            onLoad={() => setLoaded(true)}
            onError={() => setError(true)}
          />
        )}
      </button>
      <div className="flex items-center gap-2 px-2 py-1.5 border-t border-[#e2e5e9] bg-background/50">
        <div className="flex flex-col min-w-0 flex-1 py-0.5">
          <span className="block truncate text-sm font-medium text-foreground" title={fileName}>
            {fileName}
          </span>
          <span className="text-xs text-muted-foreground">{typeLabel}</span>
        </div>
        <button
          type="button"
          onClick={openEnlarged}
          className="shrink-0 p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
          aria-label="Enlarge image"
        >
          <ExternalLink className="h-4 w-4" />
        </button>
      </div>

      <Dialog open={showEnlarged} onOpenChange={setShowEnlarged}>
        <DialogContent
          className="max-w-[95vw] max-h-[95vh] w-fit p-2 border-0 shadow-2xl bg-black/90 flex items-center justify-center"
          aria-describedby={undefined}
        >
          <img
            src={displaySrc}
            alt={fileName}
            className="max-w-[90vw] max-h-[90vh] object-contain"
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Non-image file chip: file icon, filename, type + size, download or Save to Drive—matches composer/target format. */
function NonImageAttachmentChip({
  fileName,
  typeLabel,
  sizeLabel,
  downloadUrl,
  onSaveToDriveClick,
}: {
  fileName: string;
  typeLabel: string;
  sizeLabel?: string;
  downloadUrl?: string;
  /** When set, the download button opens the Save to Drive modal instead of downloading. */
  onSaveToDriveClick?: () => void;
}) {
  const secondLine = sizeLabel ? `${typeLabel} ${sizeLabel}` : typeLabel;
  const hasAction = downloadUrl || onSaveToDriveClick;
  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-[#e2e5e9] bg-muted/30 px-2 py-1.5 pr-1 min-w-0 max-w-[280px]">
      <div className="shrink-0 w-9 h-9 rounded-md bg-muted flex items-center justify-center">
        <FileText className="h-5 w-5 text-muted-foreground" />
      </div>
      <div className="flex flex-col min-w-0 flex-1 py-0.5">
        <span className="text-sm font-medium text-foreground truncate" title={fileName}>
          {fileName}
        </span>
        <span className="text-xs text-muted-foreground">{secondLine}</span>
      </div>
      {hasAction ? (
        onSaveToDriveClick ? (
          <button
            type="button"
            onClick={onSaveToDriveClick}
            className="shrink-0 p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
            aria-label="Save to Drive"
          >
            <Download className="h-4 w-4" />
          </button>
        ) : (
          <a
            href={downloadUrl}
            download={fileName}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
            aria-label="Download file"
          >
            <Download className="h-4 w-4" />
          </a>
        )
      ) : null}
    </div>
  );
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
  accessToken?: string,
): Promise<Record<string, string>> {
  const cacheKey = channelId;
  const cached = attachmentsCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < ATTACHMENTS_CACHE_TTL) {
    return cached.data;
  }

  if (cached?.promise) {
    return cached.promise;
  }

  const base = getChatBackendBase();
  const url = `${base}/api/projects/${projectId}/chat/channels/${channelId}/attachments`;
  const headers: HeadersInit = {};
  if (accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`;
  }
  const fetchPromise = fetch(url, { headers })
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
  prominent,
  showFileName = true,
  /** When true, display at ~200x200px in the chat (overrides prominent) */
  chatSize = false,
}: {
  fileName: string;
  imageUrl: string | null;
  isLoading: boolean;
  /** When true, image is the main message content – larger, embedded display */
  prominent?: boolean;
  showFileName?: boolean;
  /** When true, fixed ~200x200px for chat message display */
  chatSize?: boolean;
}) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  const sizeClass = chatSize
    ? "w-[200px] h-[200px] max-w-[200px] max-h-[200px]"
    : prominent
      ? "max-w-lg max-h-[28rem]"
      : "max-w-sm max-h-64";
  const skeletonW = chatSize
    ? "w-[200px] h-[200px]"
    : prominent
      ? "w-full min-h-[280px]"
      : "w-64 h-48";

  if (isLoading) {
    return (
      <div className="mt-1">
        <div className={cn("rounded-lg overflow-hidden", skeletonW)}>
          <Skeleton className="w-full h-full min-h-[200px]" />
        </div>
        {showFileName && (
          <div className="mt-1 flex items-center gap-1">
            <Skeleton className="h-3 w-3 rounded" />
            <Skeleton className="h-3 w-32" />
          </div>
        )}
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
        <div
          className={cn(
            "relative",
            prominent && !chatSize ? "w-full" : "",
            chatSize && "w-[200px] h-[200px]",
          )}
        >
          {!imageLoaded && (
            <div className={cn("rounded-lg overflow-hidden", skeletonW)}>
              <Skeleton className="w-full h-full min-h-[200px]" />
            </div>
          )}
          <img
            src={imageUrl}
            alt={fileName}
            className={cn(
              "rounded-lg border border-border shadow-sm hover:shadow-md transition-shadow cursor-pointer object-contain",
              sizeClass,
              !imageLoaded && "absolute inset-0 opacity-0 pointer-events-none",
            )}
            style={chatSize ? { width: 200, height: 200 } : undefined}
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
          />
        </div>
        {showFileName && (
          <span className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
            <Paperclip className="h-3 w-3" />
            {fileName}
          </span>
        )}
      </a>
    </div>
  );
}

/** Renders a fenced code block with dark background, border, and copy button (matches chat code block design). */
function CodeBlockView({ code, lang }: { code: string; lang?: string }) {
  const { toast } = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast({ title: "Copied to clipboard" });
    } catch {
      toast({ title: "Failed to copy", variant: "destructive" });
    }
  }

  return (
    <div className="relative my-2 rounded-md border-t border-b border-[#d0d0d0] bg-[#e8e8e8] overflow-hidden">
      <div className="relative px-3 py-2.5">
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-2 right-2 h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-[#d8d8d8]"
          onClick={handleCopy}
        >
          <Copy className="h-3.5 w-3.5" />
        </Button>
        <pre className="text-sm font-mono text-[#1a1a1a] whitespace-pre-wrap wrap-break-word pr-9 overflow-x-auto">
          <code>{code}</code>
        </pre>
      </div>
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
  primaryAttachmentUrl,
  onOpenSaveToDrive,
}: {
  content: string;
  projectId: string;
  channelId: string;
  messageId: string;
  attachmentUrls: Record<string, string>;
  onCardClick?: (cardNumber: number) => void;
  userName?: string;
  /** When message has no text and only an attachment (e.g. upload), use this URL for prominent embedded display */
  primaryAttachmentUrl?: string;
  /** When set, the file chip download button opens the Save to Drive modal instead of downloading. */
  onOpenSaveToDrive?: () => void;
}) {
  const reviewMatch = (content ?? "").match(/^🔍 REVIEW_NOTIFICATION:(.+)$/);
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

  // Any message with an attachment URL: decide image vs document by file extension
  const safeContent = content ?? "";
  const attachmentUrl = primaryAttachmentUrl ?? attachmentUrls[messageId];
  const attachmentLabel = safeContent.startsWith("📎 ") ? safeContent.replace("📎 ", "").trim() : "";
  const derivedFileName = attachmentLabel || (attachmentUrl ? getFileNameFromUrl(attachmentUrl) : "") || "";
  const isImageAttachment =
    attachmentUrl &&
    /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(derivedFileName);
  const contentWithoutAttachmentLine = safeContent
    .replace(/^📎\s+[^\n]*\n?/gm, "")
    .replace(/\n?📎\s+[^\n]*/g, "")
    .trim();
  const hasTextToShow = !!contentWithoutAttachmentLine;

  if (attachmentUrl && isImageAttachment) {
    const displayFileName = attachmentLabel || getFileNameFromUrl(attachmentUrl);
    const typeLabel = getFileTypeLabelFromName(displayFileName);
    return (
      <div className="space-y-2">
        <SentImageAttachment
          imageUrl={attachmentUrl}
          fileName={getDisplayFileName(displayFileName)}
          typeLabel={typeLabel}
          projectId={projectId}
        />
        {hasTextToShow && (
          <div className="text-sm leading-relaxed wrap-break-word">
            {parseMarkdownWithCodeBlocks(contentWithoutAttachmentLine, projectId, onCardClick)}
          </div>
        )}
      </div>
    );
  }

  if (attachmentUrl && !isImageAttachment) {
    const displayFileName = attachmentLabel || getFileNameFromUrl(attachmentUrl) || "File";
    const typeLabel = getFileTypeLabelFromName(displayFileName);
    return (
      <div className="space-y-2">
        <NonImageAttachmentChip
          fileName={getDisplayFileName(displayFileName)}
          typeLabel={typeLabel}
          downloadUrl={attachmentUrl}
          onSaveToDriveClick={onOpenSaveToDrive}
        />
        {hasTextToShow && (
          <div className="text-sm leading-relaxed wrap-break-word">
            {parseMarkdownWithCodeBlocks(contentWithoutAttachmentLine, projectId, onCardClick)}
          </div>
        )}
      </div>
    );
  }

  const isAttachment = safeContent.startsWith("📎 ");
  if (isAttachment && !attachmentUrl) {
    const fileName = safeContent.replace("📎 ", "").trim() || "File";
    const isImage = /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(fileName);
    if (isImage) {
      return (
        <ImageAttachment
          fileName={getDisplayFileName(fileName)}
          imageUrl={null}
          isLoading={Object.keys(attachmentUrls).length === 0}
          chatSize
          showFileName={false}
        />
      );
    }
    const typeLabel = getFileTypeLabelFromName(fileName);
    return (
      <NonImageAttachmentChip
        fileName={getDisplayFileName(fileName)}
        typeLabel={typeLabel}
      />
    );
  }

  const formattedContent = parseMarkdownWithCodeBlocks(safeContent, projectId, onCardClick);

  return (
    <div className="text-sm leading-relaxed wrap-break-word">
      {formattedContent}
    </div>
  );
}

/** Splits content into segments: fenced code blocks (```...```) and regular text. */
function splitCodeBlocksAndText(text: string): Array<{ type: "code"; code: string; lang?: string } | { type: "text"; text: string }> {
  const segments: Array<{ type: "code"; code: string; lang?: string } | { type: "text"; text: string }> = [];
  // Match ``` optionalLang \n content ``` (content can span lines; closing ``` on its own)
  const fenceRe = /```(\w*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = fenceRe.exec(text)) !== null) {
    const before = text.slice(lastIndex, match.index);
    if (before.length > 0) {
      segments.push({ type: "text", text: before });
    }
    const code = match[2].replace(/\n$/, ""); // trim trailing newline from content
    segments.push({ type: "code", code, lang: match[1] || undefined });
    lastIndex = fenceRe.lastIndex;
  }
  if (lastIndex < text.length) {
    segments.push({ type: "text", text: text.slice(lastIndex) });
  }
  if (segments.length === 0 && text.length > 0) {
    segments.push({ type: "text", text });
  }
  return segments;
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

function parseMarkdownWithCodeBlocks(
  text: string,
  projectId: string,
  onCardClick?: (cardNumber: number) => void,
): React.ReactNode {
  const segments = splitCodeBlocksAndText(text);
  return (
    <>
      {segments.map((seg, i) =>
        seg.type === "code" ? (
          <CodeBlockView key={i} code={seg.code} lang={seg.lang} />
        ) : (
          <span key={i}>{parseMarkdown(seg.text, projectId, onCardClick)}</span>
        ),
      )}
    </>
  );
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

    // Double backticks ``text`` → same inline code as single `text`
    const codeMatchDouble = remaining.match(/^``(.+?)``/);
    if (codeMatchDouble) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded text-sm font-mono bg-[#f2f2f2] text-[#1a1a1a]"
        >
          {codeMatchDouble[1]}
        </code>,
      );
      remaining = remaining.slice(codeMatchDouble[0].length);
      continue;
    }
    const codeMatch = remaining.match(/^`(.+?)`/);
    if (codeMatch) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded text-sm font-mono bg-[#f2f2f2] text-[#1a1a1a]"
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
  onThreadReplySent?: (parentMessageId: string, replyCount: number, replierName?: string) => void;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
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
  onThreadReplySent,
  scrollContainerRef,
}: MessageListProps) {
  const [pinScrollOffset, setPinScrollOffset] = useState(0);
  const messageRefsMap = useRef<Record<string, HTMLDivElement | null>>({});
  const [bulkReactions, setBulkReactions] = useState<
    Record<string, ReactionGroup[]>
  >({});
  const [bulkThreads, setBulkThreads] = useState<
    Record<
      string,
      { reply_count: number; last_reply_at: string; last_replier_name?: string }
    >
  >({});

  /** Reply IDs we've already counted per parent – avoids double count when sender gets broadcast + postgres_changes. */
  const appliedReplyIdsRef = useRef<Map<string, Set<string>>>(new Map());

  // Function to update thread metadata optimistically (optional replyId: when sender posts, record it so broadcast is not double-counted)
  const updateThreadMetadata = useCallback((parentMessageId: string, replyCount: number, replierName?: string, replyId?: string) => {
    if (replyId) {
      let applied = appliedReplyIdsRef.current.get(parentMessageId);
      if (!applied) {
        applied = new Set<string>();
        appliedReplyIdsRef.current.set(parentMessageId, applied);
      }
      applied.add(replyId);
    }
    setBulkThreads(prev => {
      const current = prev[parentMessageId];
      const now = new Date().toISOString();

      return {
        ...prev,
        [parentMessageId]: {
          reply_count: replyCount,
          last_reply_at: now,
          last_replier_name: replierName || current?.last_replier_name,
        },
      };
    });
  }, []);

  // Expose update function via callback prop
  useEffect(() => {
    if (onThreadReplySent) {
      // Store the update function so parent can call it
      (onThreadReplySent as any).updateThreadMetadata = updateThreadMetadata;
    }
  }, [onThreadReplySent, updateThreadMetadata]);
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>(
    {},
  );
  const [pinnedMessageIds, setPinnedMessageIds] = useState<Set<string>>(
    new Set(),
  );
  const [pinnedMessages, setPinnedMessages] = useState<any[]>([]);
  const [showPinnedBanner, setShowPinnedBanner] = useState(false);
  const supabase = createClient();

  const channelId = messages[0]?.channel_id;

  // Scroll-linked animation: move pinned banner down when user scrolls down.
  // Don't apply any effect when scroll is at top so the pinned text stays fully visible.
  const SCROLL_THRESHOLD = 20;
  const MAX_OFFSET = 80;
  useEffect(() => {
    const el = scrollContainerRef?.current;
    if (!el || pinnedMessages.length === 0) return;
    const onScroll = () => {
      const scrollTop = el.scrollTop;
      const offset =
        scrollTop <= SCROLL_THRESHOLD
          ? 0
          : Math.min(scrollTop - SCROLL_THRESHOLD, MAX_OFFSET);
      setPinScrollOffset(offset);
    };
    onScroll(); // sync initial value
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [scrollContainerRef, pinnedMessages.length]);

  useEffect(() => {
    if (!channelId) return;

    const cached = pinnedMessagesCache.get(channelId);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      setPinnedMessageIds(cached.data);
      return;
    }

    const fetchPinnedMessages = async () => {
      try {
        const session = await supabase.auth.getSession();
        const accessToken = session.data.session?.access_token;

        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (accessToken) {
          headers["Authorization"] = `Bearer ${accessToken}`;
        }

        const base = getChatBackendBase();
        const url = `${base}/api/projects/${projectId}/chat/channels/${channelId}/pins`;
        const response = await fetch(url, { method: "GET", headers, cache: "no-store" });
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

    const attachmentMessages = messages.filter(
      (m) =>
        m.content?.startsWith("📎 ") ||
        (Array.isArray(m.attachments) && m.attachments.length > 0),
    );
    if (attachmentMessages.length === 0) return;

    let cancelled = false;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      return fetchChannelAttachments(
        projectId,
        channelId,
        session?.access_token,
      ).then((urls) => {
        if (!cancelled) setAttachmentUrls(urls);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [messages, projectId, channelId, supabase]);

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
        const session = await supabase.auth.getSession();
        const accessToken = session.data.session?.access_token;

        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (accessToken) {
          headers["Authorization"] = `Bearer ${accessToken}`;
        }

        const base = getChatBackendBase();
        const messageIds = messages.map((m) => m.id).join(",");
        const url = `${base}/api/projects/${projectId}/chat/channels/${channelId}/messages/bulk-metadata?message_ids=${encodeURIComponent(messageIds)}`;
        const response = await fetch(url, {
          method: "GET",
          headers,
        });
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

  // Listen for real-time thread reply broadcasts (primary method - instant)
  useEffect(() => {
    if (!channelId || messages.length === 0) return;

    const handleThreadReplyUpdate = (event: Event) => {
      const customEvent = event as CustomEvent;
      const { parentMessageId, replyId, userId: replyUserId, replierName: replierNameFromEvent, createdAt } = customEvent.detail;

      // Check if this parent message is in our current messages list
      const parentMessage = messages.find(m => m.id === parentMessageId);
      if (!parentMessage) return;

      // Skip if we already counted this reply (e.g. sender got optimistic update then broadcast, or broadcast + postgres_changes)
      let applied = appliedReplyIdsRef.current.get(parentMessageId);
      if (!applied) {
        applied = new Set<string>();
        appliedReplyIdsRef.current.set(parentMessageId, applied);
      }
      if (replyId && applied.has(replyId)) return;
      if (replyId) applied.add(replyId);

      // Resolve replier name from event or from teamMembers (backend may omit name for speed)
      const replierName =
        replierNameFromEvent ??
        teamMembers.find((tm) => tm.user_id === replyUserId)?.full_name ??
        teamMembers.find((tm) => tm.user_id === replyUserId)?.email?.split('@')[0] ??
        'Unknown';

      // Instantly update thread metadata
      setBulkThreads((prev) => {
        const current = prev[parentMessageId] || { reply_count: 0, last_reply_at: '', last_replier_name: undefined };
        return {
          ...prev,
          [parentMessageId]: {
            reply_count: current.reply_count + 1,
            last_reply_at: createdAt || new Date().toISOString(),
            last_replier_name: replierName,
          },
        };
      });
    };

    window.addEventListener('thread-reply-updated', handleThreadReplyUpdate);
    return () => {
      window.removeEventListener('thread-reply-updated', handleThreadReplyUpdate);
    };
  }, [channelId, messages, teamMembers]);

  // Fallback: postgres_changes listener (in case broadcasts fail)
  useEffect(() => {
    if (!channelId || messages.length === 0) return;

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let subscriptionTimeout: NodeJS.Timeout | null = null;

    const setupSubscription = async () => {
      try {
        // Note: We don't need to clean up existing channels - Supabase handles this automatically
        // when we create a new channel with the same name

        channel = supabase
          .channel(`thread_metadata_${channelId}`, {
            config: {
              broadcast: { self: false },
            },
          })
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "channel_messages",
              filter: `channel_id=eq.${channelId}`,
            },
            async (payload) => {
              try {
                const newMessage = payload.new as any;

                // Only process replies (messages with parent_id)
                if (!newMessage.parent_id) return;

                const parentId = newMessage.parent_id;
                const replyId = newMessage.id;

                // Check if this parent message is in our current messages list
                const parentMessage = messages.find(m => m.id === parentId);
                if (!parentMessage) return;

                // Skip if we already counted this reply (broadcast may have run first)
                let applied = appliedReplyIdsRef.current.get(parentId);
                if (!applied) {
                  applied = new Set<string>();
                  appliedReplyIdsRef.current.set(parentId, applied);
                }
                if (replyId && applied.has(replyId)) return;
                if (replyId) applied.add(replyId);

                // Update optimistically immediately
                const replier = teamMembers.find(tm => tm.user_id === newMessage.user_id);
                const replierName = replier?.full_name || replier?.email?.split('@')[0] || 'Unknown';

                setBulkThreads(prev => {
                  const current = prev[parentId] || { reply_count: 0, last_reply_at: '', last_replier_name: undefined };
                  return {
                    ...prev,
                    [parentId]: {
                      reply_count: current.reply_count + 1,
                      last_reply_at: newMessage.created_at || new Date().toISOString(),
                      last_replier_name: replierName,
                    },
                  };
                });
              } catch (error) {
                console.error('[MessageList] Error updating thread metadata:', error);
              }
            }
          )
          .subscribe((status, err) => {
            if (status === 'SUBSCRIBED') {
              if (subscriptionTimeout) {
                clearTimeout(subscriptionTimeout);
                subscriptionTimeout = null;
              }
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              // Fallback mechanism — broadcasts handle updates; only log in development to reduce console noise
              if (process.env.NODE_ENV === 'development') {
                console.warn(`[MessageList] Thread metadata subscription ${status.toLowerCase()}. Broadcasts will handle updates.`, err || '');
              }
            }
          });

        // Set timeout to detect if subscription doesn't connect
        subscriptionTimeout = setTimeout(() => {
          if (channel && process.env.NODE_ENV === 'development') {
            try {
              const state = (channel as any).state;
              if (state !== 'SUBSCRIBED') {
                console.warn('[MessageList] Thread metadata subscription timeout - broadcasts will handle updates');
              }
            } catch {
              // Ignore state check errors
            }
          }
        }, 5000);
      } catch (error) {
        console.warn('[MessageList] Failed to set up thread metadata subscription (non-critical fallback):', error);
        // Don't throw - this is a fallback mechanism
      }
    };

    setupSubscription();

    return () => {
      if (subscriptionTimeout) {
        clearTimeout(subscriptionTimeout);
        subscriptionTimeout = null;
      }
      if (channel) {
        try {
          channel.unsubscribe();
          supabase.removeChannel(channel);
        } catch (error) {
          // Ignore cleanup errors - channel may already be removed
        }
        channel = null;
      }
    };
  }, [channelId, messages, projectId, supabase, teamMembers]);

  const refreshPinnedMessages = useCallback(() => {
    if (!channelId) return;
    pinnedMessagesCache.delete(channelId);

    const fetchPins = async () => {
      try {
        const session = await supabase.auth.getSession();
        const accessToken = session.data.session?.access_token;

        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (accessToken) {
          headers["Authorization"] = `Bearer ${accessToken}`;
        }

        const base = getChatBackendBase();
        const url = `${base}/api/projects/${projectId}/chat/channels/${channelId}/pins`;
        const response = await fetch(url, { method: "GET", headers, cache: "no-store" });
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
  }, [channelId, projectId, supabase]);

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
        <div
          className="sticky top-0 z-10 -mx-6 -mt-4 px-6 pt-4 pb-2 mb-2 overflow-hidden transition-[background-color] duration-200 ease-out"
          style={{
            backgroundColor: `rgba(255, 255, 255, ${1 - pinScrollOffset / MAX_OFFSET})`,
          }}
        >
          <div
            className="transition-transform duration-200 ease-out"
            style={{ transform: `translateY(${pinScrollOffset}px)` }}
          >
            <button
              onClick={() => setShowPinnedBanner(!showPinnedBanner)}
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors w-full cursor-pointer"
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
              <div className="mt-2 space-y-2 p-3 bg-[#f2f2f2] dark:bg-[#2a2a2a] border border-[#e0e0e0] dark:border-[#404040] rounded-lg">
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
                      onClick={() => {
                        const el = messageRefsMap.current[msg.id];
                        el?.scrollIntoView({ behavior: "smooth", block: "center" });
                        setShowPinnedBanner(false);
                      }}
                      className="flex w-full items-start gap-2 text-left text-sm rounded-md p-1 -m-1 hover:bg-[#e8e8e8] dark:hover:bg-[#363636] cursor-pointer transition-colors"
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
        </div>
      )}

      {(() => {
        // Dedupe by id so React never sees duplicate keys (e.g. from realtime + fetch)
        const seen = new Set<string>();
        const uniqueMessages = messages.filter((m) => {
          if (seen.has(m.id)) return false;
          seen.add(m.id);
          return true;
        });
        return uniqueMessages.map((message, index) => {
          const previousMessage = index > 0 ? uniqueMessages[index - 1] : null;
          const showDateDivider = shouldShowDateDivider(message, previousMessage);
          const isSequential = isMessageSequential(message, previousMessage);

          return (
            <div
              key={message.id}
              ref={(el) => {
                messageRefsMap.current[message.id] = el;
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
                onPinChange={refreshPinnedMessages}
                threadInfo={bulkThreads[message.id]}
              />
            </div>
          );
        });
      })()}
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
  onPinChange?: () => void;
  threadInfo?: {
    reply_count: number;
    last_reply_at: string;
    last_replier_name?: string;
  };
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
}: MessageItemProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [reactions, setReactions] = useState<ReactionGroup[]>(initialReactions);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(initialIsPinned);
  const [pinLoading, setPinLoading] = useState(false);
  const [showSaveToDrive, setShowSaveToDrive] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    setIsPinned(initialIsPinned);
  }, [initialIsPinned]);

  const hasAttachmentsArray =
    Array.isArray(message.attachments) && message.attachments.length > 0;
  const isAttachmentFromContent = (message.content ?? "").startsWith("📎 ");
  const isAttachment = isAttachmentFromContent || hasAttachmentsArray;
  const firstAttachmentUrl = hasAttachmentsArray ? message.attachments?.[0] : undefined;
  const attachmentUrl = firstAttachmentUrl ?? attachmentUrls[message.id];
  const attachmentFileName = isAttachmentFromContent
    ? (message.content ?? "").replace("📎 ", "").trim()
    : hasAttachmentsArray && attachmentUrl
      ? getFileNameFromUrl(attachmentUrl)
      : null;
  const attachmentDisplayName = getDisplayFileName(
    attachmentFileName ?? getFileNameFromUrl(attachmentUrl ?? "") ?? "File"
  );

  const isImageAttachment =
    isAttachment &&
    /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(attachmentFileName ?? "");
  const isVideoAttachment =
    isAttachment &&
    isAttachmentFromContent &&
    /\.(mp4|webm|mov|avi)$/i.test(message.content);

  const imageFileName = attachmentFileName ?? "Image";
  const imageUrl = isAttachment ? attachmentUrl : null;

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
        const supabaseClient = createClient();
        const session = await supabaseClient.auth.getSession();
        const accessToken = session.data.session?.access_token;

        const headers: HeadersInit = {};
        if (accessToken) {
          headers["Authorization"] = `Bearer ${accessToken}`;
        }

        const base = getChatBackendBase();
        const url = `${base}/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/reactions`;
        const response = await fetch(url, { headers });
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

  // Listen for real-time reaction updates
  useEffect(() => {
    const handleReactionUpdate = (event: Event) => {
      const customEvent = event as CustomEvent;
      const { messageId, action, emoji, userId: reactionUserId } = customEvent.detail;

      // Only update if this is the message being reacted to
      if (messageId !== message.id) return;

      // Instantly update the UI
      if (action === 'added') {
        setReactions((prev) => {
          const existing = prev.find((r) => r.emoji === emoji);
          if (existing) {
            // Prevent duplicate users in the array
            const existingUsers = Array.isArray(existing.users) ? existing.users : [];
            if (existingUsers.includes(reactionUserId)) {
              return prev; // User already reacted, no change needed
            }
            const hasReacted = reactionUserId === userId;
            return prev.map((r) => {
              if (r.emoji !== emoji) return r;

              const currentUsers = Array.isArray(r.users) ? r.users : [];
              return {
                ...r,
                count: (r.count || 0) + 1,
                users: [...currentUsers, reactionUserId],
                hasReacted: hasReacted || r.hasReacted,
              };
            });
          } else {
            return [
              ...prev,
              {
                emoji,
                count: 1,
                users: [reactionUserId],
                hasReacted: reactionUserId === userId,
              },
            ];
          }
        });
      } else if (action === 'removed') {
        setReactions((prev) =>
          prev
            .map((r) => {
              if (r.emoji !== emoji) return r;

              const currentUsers = Array.isArray(r.users) ? r.users : [];
              const newUsers = currentUsers.filter((u) => u !== reactionUserId);
              const newCount = Math.max(0, (r.count || 1) - 1);

              return {
                ...r,
                count: newCount,
                users: newUsers,
                hasReacted: reactionUserId === userId ? false : r.hasReacted,
              };
            })
            .filter((r) => r.count > 0)
        );
      }
    };

    window.addEventListener('reaction-updated', handleReactionUpdate);
    return () => {
      window.removeEventListener('reaction-updated', handleReactionUpdate);
    };
  }, [message.id, userId]);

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
      const supabaseClient = createClient();
      const session = await supabaseClient.auth.getSession();
      const accessToken = session.data.session?.access_token;

      if (existingReaction) {
        const deleteHeaders: HeadersInit = {};
        if (accessToken) {
          deleteHeaders["Authorization"] = `Bearer ${accessToken}`;
        }

        const base = getChatBackendBase();
        const deleteUrl = `${base}/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/reactions?emoji=${encodeURIComponent(emoji)}`;
        const res = await fetch(deleteUrl, {
          method: "DELETE",
          headers: deleteHeaders,
        });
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
        const postHeaders: HeadersInit = { "Content-Type": "application/json" };
        if (accessToken) {
          postHeaders["Authorization"] = `Bearer ${accessToken}`;
        }

        const base = getChatBackendBase();
        const postUrl = `${base}/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/reactions`;
        const res = await fetch(postUrl, {
          method: "POST",
          headers: postHeaders,
          body: JSON.stringify({ emoji }),
        });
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
      const supabaseClient = createClient();
      const session = await supabaseClient.auth.getSession();
      const accessToken = session.data.session?.access_token;
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      }
      const base = getChatBackendBase();
      const pinUrl = `${base}/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/pin`;
      if (isPinned) {
        const res = await fetch(pinUrl, { method: "DELETE", headers });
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
        const res = await fetch(pinUrl, { method: "POST", headers });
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
        isSequential ? "py-0.5" : "py-2 mt-2",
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
        {!isSequential ? (
          <Avatar className="h-10 w-10 shrink-0">
            <AvatarImage src={message.user_avatar_url} />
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
          {!isSequential && (
            <div className="flex items-baseline gap-2 mb-1">
              <span className="font-semibold text-sm">{userName}</span>
              {userRole && (
                <Badge variant="secondary" className="text-xs h-5">
                  {userRole}
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">{timestamp}</span>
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
                <Button size="sm" onClick={handleSaveEdit} className="rounded-[5px] bg-[#155dfc] text-white hover:bg-[#155dfc]/90">
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={handleCancelEdit} className="rounded-[5px]">
                  Cancel
                </Button>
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
                primaryAttachmentUrl={
                  hasAttachmentsArray
                    ? message.attachments?.[0]
                    : attachmentUrls[message.id]
                }
                onOpenSaveToDrive={() => setShowSaveToDrive(true)}
              />
              {message.is_edited && (
                <div className="flex justify-end mt-1">
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="text-xs italic cursor-default text-[#155dfc]">
                          (edited)
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs bg-[#e8e8e8] -translate-x-[20px]">
                        {message.updated_at ? (
                          <span className="whitespace-pre-line">
                            {new Date(message.updated_at)
                              .toLocaleString("en-US", {
                                weekday: "long",
                                year: "numeric",
                                month: "long",
                                day: "numeric",
                                hour: "numeric",
                                minute: "2-digit",
                                hour12: true,
                              })
                              .replace(/, (\d{4}) at /, ",\n$1 at ")}
                          </span>
                        ) : (
                          "Edited"
                        )}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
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
                              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-sm border transition-colors cursor-pointer",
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
                        <TooltipContent
                          className={
                            reaction.hasReacted
                              ? "bg-yellow-400 text-gray-900"
                              : "bg-blue-500 text-white"
                          }
                        >
                          {reaction.hasReacted
                            ? "Click to remove"
                            : "Click to add"}
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  ))}
                  <Popover>
                    <PopoverTrigger asChild>
                      <button className="inline-flex items-center justify-center h-6 w-6 rounded-full border border-dashed border-border hover:bg-muted transition-colors cursor-pointer">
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
                  className="flex items-center gap-2 mt-1 text-sm text-primary hover:underline cursor-pointer"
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
              <DropdownMenuItem
                onClick={handlePinMessage}
                disabled={pinLoading}
              >
                <Pin className="h-4 w-4 mr-2" />
                {isPinned ? "Unpin message" : "Pin message"}
              </DropdownMenuItem>
              {isAttachment && (
                <>
                  <DropdownMenuSeparator />
                  {attachmentUrl && (
                    <DropdownMenuItem onClick={() => setShowSaveToDrive(true)}>
                      <HardDrive className="h-4 w-4 mr-2" />
                      Save to Drive
                    </DropdownMenuItem>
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
              {isOwnMessage && (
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

      {showSaveToDrive && attachmentUrl && (
        <SaveToDriveModal
          open={showSaveToDrive}
          onOpenChange={setShowSaveToDrive}
          projectId={projectId}
          file={{
            name: attachmentDisplayName,
            url: attachmentUrl,
            mimeType: isImageAttachment ? "image/png" : undefined,
          }}
        />
      )}
    </div>
  );
}
