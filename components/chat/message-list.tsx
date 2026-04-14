"use client";
import dynamic from "next/dynamic";
import { SuggestionMode, Categories, EmojiStyle } from "emoji-picker-react";
const EmojiPickerBase = dynamic(() => import("emoji-picker-react"), { ssr: false });

const EMOJI_PICKER_CATEGORIES = [
  { category: Categories.SUGGESTED, name: "Frequently Used" },
  { category: Categories.SMILEYS_PEOPLE, name: "Smileys & People" },
  { category: Categories.ANIMALS_NATURE, name: "Animals & Nature" },
  { category: Categories.FOOD_DRINK, name: "Food & Drink" },
  { category: Categories.TRAVEL_PLACES, name: "Travel & Places" },
  { category: Categories.ACTIVITIES, name: "Activities" },
  { category: Categories.OBJECTS, name: "Objects" },
  { category: Categories.SYMBOLS, name: "Symbols" },
  { category: Categories.FLAGS, name: "Flags" },
];

const EMOJI_PICKER_STYLE = {
  "--epr-emoji-size": "26px",
  "--epr-emoji-padding": "4px",
  "--epr-category-navigation-button-size": "28px",
  "--epr-header-padding": "10px 12px",
  "--epr-category-label-height": "34px",
  "--epr-search-input-height": "38px",
} as React.CSSProperties;

function ChatEmojiPicker({ onEmojiClick }: { onEmojiClick: (emoji: string) => void }) {
  const wrapperRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    let cleanup: (() => void) | undefined;

    const setup = () => {
      const nav = wrapper.querySelector(".epr-category-nav");
      if (!nav || nav.querySelector(".epr-search-tab-btn")) return;

      // Create search tab button
      const btn = document.createElement("button");
      btn.className = "epr-search-tab-btn";
      btn.type = "button";
      btn.setAttribute("aria-label", "Search emoji");
      btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;

      // Toggle search on click
      btn.addEventListener("click", () => {
        const isOpen = wrapper.classList.toggle("emoji-search-open");
        btn.classList.toggle("active", isOpen);
        // Deactivate category tabs when search opens
        if (isOpen) {
          nav.querySelectorAll(".epr-cat-btn").forEach((b) => b.classList.remove("epr-active"));
          setTimeout(() => {
            const input = wrapper.querySelector<HTMLInputElement>(".epr-search-container input");
            if (input) input.focus();
          }, 60);
        }
      });

      nav.insertBefore(btn, nav.firstChild);

      // Start with search tab active by default
      wrapper.classList.add("emoji-search-open");
      btn.classList.add("active");
      nav.querySelectorAll(".epr-cat-btn").forEach((b) => b.classList.remove("epr-active"));

      // Close search when any category tab is clicked
      const catBtns = nav.querySelectorAll(".epr-cat-btn");
      const closeSearch = () => {
        wrapper.classList.remove("emoji-search-open");
        btn.classList.remove("active");
      };
      catBtns.forEach((b) => b.addEventListener("click", closeSearch));

      cleanup = () => {
        catBtns.forEach((b) => b.removeEventListener("click", closeSearch));
      };
    };

    const timer = setTimeout(setup, 80);
    return () => {
      clearTimeout(timer);
      cleanup?.();
    };
  }, []);

  return (
    <div ref={wrapperRef}>
      <EmojiPickerBase
        onEmojiClick={(emojiData) => onEmojiClick(emojiData.emoji)}
        width={380}
        height={420}
        searchPlaceHolder="Search all emoji"
        previewConfig={{ showPreview: false }}
        emojiStyle={EmojiStyle.NATIVE}
        skinTonesDisabled={true}
        suggestedEmojisMode={SuggestionMode.RECENT}
        autoFocusSearch={false}
        categories={EMOJI_PICKER_CATEGORIES}
        style={EMOJI_PICKER_STYLE}
      />
    </div>
  );
}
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
function DateDivider({ date, onJumpToDate }: { date: Date; onJumpToDate?: (date: Date) => void }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [customDate, setCustomDate] = useState("");

  let label: string;
  if (isToday(date)) {
    label = "Today";
  } else if (isYesterday(date)) {
    label = "Yesterday";
  } else {
    label = format(date, "EEEE, MMMM do");
  }

  const handleJump = (target: Date) => {
    onJumpToDate?.(target);
    setPickerOpen(false);
  };

  if (!onJumpToDate) {
    return (
      <div className="flex items-center -mx-5 py-2">
        <div className="flex-1 h-px bg-gray-200" />
        <span className="mx-3 text-[11px] font-medium text-gray-500 uppercase tracking-wide bg-white border border-gray-200 px-3 py-0.5 rounded-full shadow-sm">
          {label}
        </span>
        <div className="flex-1 h-px bg-gray-200" />
      </div>
    );
  }

  const now = new Date();
  const lastWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());

  return (
    <div className="flex items-center -mx-5 py-2">
      <div className="flex-1 h-px bg-gray-200" />
      <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
        <PopoverTrigger asChild>
          <button className="mx-3 text-[11px] font-medium text-gray-500 uppercase tracking-wide bg-white border border-gray-200 px-3 py-0.5 rounded-full shadow-sm hover:bg-gray-50 hover:border-gray-300 transition-colors cursor-pointer flex items-center gap-1">
            {label}
            <ChevronDown className="h-3 w-3 text-gray-400" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-52 p-0" align="center" sideOffset={4}>
          <div className="py-1">
            <p className="px-3 py-1.5 text-[11px] font-medium text-gray-400 uppercase tracking-wide">Jump to...</p>
            <button
              onClick={() => handleJump(new Date())}
              className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Today
            </button>
            <button
              onClick={() => handleJump(lastWeek)}
              className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Last week
            </button>
            <button
              onClick={() => handleJump(lastMonth)}
              className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Last month
            </button>
            <div className="border-t border-gray-100 mt-1 pt-1">
              <div className="px-3 py-2">
                <p className="text-sm text-gray-700 mb-1.5">Jump to a specific date</p>
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  max={format(new Date(), "yyyy-MM-dd")}
                  className="w-full h-8 text-sm border border-[#E4E7EB] rounded-lg px-2 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                />
                {customDate && (
                  <button
                    onClick={() => {
                      handleJump(new Date(customDate + "T00:00:00"));
                      setCustomDate("");
                    }}
                    className="mt-1.5 w-full h-7 text-xs font-medium bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors"
                  >
                    Go
                  </button>
                )}
              </div>
            </div>
          </div>
        </PopoverContent>
      </Popover>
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


import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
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
  FolderOpen,
  LayoutGrid,
  CheckCircle2,
  ListTodo,
  Loader2,
  Clock,
  Mail,
  MessageSquare,
  Globe,
  Circle,
  ChevronDown,
  X,
  Hash,
  ChevronRight,
  Mic,
} from "lucide-react";
import { VoicePlayer } from "@/components/ui/voice-player";
import { SaveToDriveModal } from "@/components/drive/save-to-drive-modal";
import { AddToBoardModal } from "@/components/chat/add-to-board-modal";
import { ReviewViewer } from "@/components/drive/review-viewer";
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { parseMarkdown } from "@/lib/chat/markdown-parser";
import {
  chatJumboEmojiClassName,
  isSingleEmojiOnlyMessage,
} from "@/lib/chat/is-single-emoji-message";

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
const ATTACHMENTS_CACHE_TTL = 60000;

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
  fallbackUrl,
}: {
  fileName: string;
  imageUrl: string;
  fallbackUrl?: string;
}) {
  const [useFallback, setUseFallback] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  // Track which URL we last successfully loaded so we can keep showing it
  // while a new URL (e.g. after reconciliation) loads in the background.
  const loadedUrlRef = useRef<string | null>(null);

  const activeUrl = useFallback && fallbackUrl ? fallbackUrl : imageUrl;

  if (imageError && !loadedUrlRef.current) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
        <Paperclip className="h-4 w-4" />
        <span>{fileName}</span>
      </div>
    );
  }

  const displayUrl = loadedUrlRef.current || activeUrl;

  return (
    <>
      <div className="mt-1">
        <div
          className="block cursor-pointer"
          onClick={() => setLightboxOpen(true)}
        >
          <div className="relative max-w-sm">
            <img
              src={displayUrl}
              alt={fileName}
              className="max-w-sm max-h-64 rounded-lg cursor-pointer"
              onLoad={() => {
                loadedUrlRef.current = activeUrl;
              }}
              onError={() => {
                if (!useFallback && fallbackUrl) {
                  setUseFallback(true);
                } else {
                  setImageError(true);
                }
              }}
            />
            {/* Preload new URL in background when it differs from displayed */}
            {activeUrl !== displayUrl && (
              <img
                src={activeUrl}
                alt=""
                className="absolute opacity-0 pointer-events-none w-0 h-0"
                onLoad={() => {
                  loadedUrlRef.current = activeUrl;
                  setImageError(false);
                }}
              />
            )}
          </div>
        </div>
      </div>
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setLightboxOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setLightboxOpen(false)}
          tabIndex={0}
          ref={(el) => el?.focus()}
        >
          <button
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-black/40 hover:bg-black/60 transition-colors"
          >
            <X className="h-5 w-5 text-white" />
          </button>
          <img
            src={displayUrl!}
            alt={fileName}
            className="max-w-[90vw] max-h-[90vh] rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}

const ogCache = new Map<string, { data: OGData | null; timestamp: number }>();
const OG_CACHE_TTL = 5 * 60 * 1000;

interface OGData {
  title?: string;
  description?: string;
  image?: string;
  siteName?: string;
  favicon?: string;
  url: string;
}

function LinkPreview({ url }: { url: string }) {
  const [og, setOg] = useState<OGData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    const cached = ogCache.get(url);
    if (cached && Date.now() - cached.timestamp < OG_CACHE_TTL) {
      setOg(cached.data);
      setLoading(false);
      if (!cached.data) setError(true);
      return;
    }

    let cancelled = false;
    const fetchOG = async () => {
      try {
        const res = await fetch(`/api/og-metadata?url=${encodeURIComponent(url)}`);
        if (!res.ok) throw new Error();
        const data: OGData = await res.json();
        if (!data.title && !data.description && !data.image) {
          ogCache.set(url, { data: null, timestamp: Date.now() });
          if (!cancelled) setError(true);
          return;
        }
        ogCache.set(url, { data, timestamp: Date.now() });
        if (!cancelled) setOg(data);
      } catch {
        ogCache.set(url, { data: null, timestamp: Date.now() });
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchOG();
    return () => { cancelled = true; };
  }, [url]);

  if (loading) {
    return (
      <div className="mt-2 max-w-[540px]">
        <div className="flex border-l-[3px] border-l-gray-300 pl-4 py-1">
          <div className="flex-1 space-y-2.5 animate-pulse">
            <div className="flex items-center gap-2">
              <div className="h-4 w-4 bg-gray-100 rounded" />
              <div className="h-3.5 w-20 bg-gray-100 rounded" />
            </div>
            <div className="h-4 w-56 bg-gray-100 rounded" />
            <div className="h-3.5 w-full bg-gray-100 rounded" />
            <div className="h-3.5 w-3/4 bg-gray-100 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !og) return null;

  return (
    <div className="mt-2 max-w-[540px]">
      <div className="border-l-[3px] border-l-gray-300 pl-4 py-1">
        {/* Site name + favicon */}
        <div className="flex items-center gap-2 mb-1">
          {og.favicon && (
            <img
              src={og.favicon}
              alt=""
              className="h-[18px] w-[18px] rounded"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          )}
          {og.siteName && (
            <span className="text-[13px] font-bold text-gray-900">{og.siteName}</span>
          )}
        </div>

        {/* Title */}
        {og.title && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-[15px] font-semibold text-blue-600 hover:underline leading-snug line-clamp-2 mb-0.5"
          >
            {og.title}
          </a>
        )}

        {/* Description */}
        {og.description && (
          <p className="text-[14px] text-gray-500 leading-relaxed line-clamp-3 mb-2">
            {og.description}
          </p>
        )}

        {/* OG Image */}
        {og.image && !imageError && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="block mt-1"
          >
            {!imageLoaded && (
              <div className="w-full h-48 bg-gray-50 rounded-xl animate-pulse" />
            )}
            <img
              src={og.image}
              alt={og.title || ""}
              className={cn(
                "max-w-full max-h-[280px] rounded-xl object-cover",
                !imageLoaded && "h-0 overflow-hidden",
              )}
              onLoad={() => setImageLoaded(true)}
              onError={() => setImageError(true)}
            />
          </a>
        )}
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
  teamMembers,
  currentUserId,
  isOnline = () => false,
  getUserPresence = () => undefined,
  messageType,
  voiceMetadata,
  rawAttachments,
  onCreateDM,
}: {
  content: string;
  projectId: string;
  channelId: string;
  messageId: string;
  attachmentUrls: Record<string, string>;
  onCardClick?: (cardNumber: number) => void;
  userName?: string;
  teamMembers: TeamMember[];
  currentUserId: string;
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
  messageType?: string;
  voiceMetadata?: { url: string; duration: number; transcription?: string | null } | null;
  rawAttachments?: string[];
  onCreateDM?: (userId: string) => void;
}) {
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  // Voice message — detect from type field or content pattern fallback
  // (backend may not persist type/voice_metadata yet, so infer from content + attachment)
  const voiceContentMatch = content.match(/^🎙️\s*Voice note\s*\((\d+):(\d{2})\)$/);
  const isVoiceMessage = messageType === "voice" || voiceContentMatch;

  if (isVoiceMessage) {
    const voiceUrl = attachmentUrls[messageId] || voiceMetadata?.url || rawAttachments?.[0];
    const voiceDuration = voiceMetadata?.duration
      ?? (voiceContentMatch ? parseInt(voiceContentMatch[1]) * 60 + parseInt(voiceContentMatch[2]) : 0);

    if (voiceUrl) {
      return (
        <div className="max-w-[320px]">
          <VoicePlayer
            src={voiceUrl}
            duration={voiceDuration}
            transcription={voiceMetadata?.transcription}
            compact
          />
        </div>
      );
    }

    // Voice note detected but no URL available yet (loading or missing)
    return (
      <div className="max-w-[320px]">
        <div className="flex items-center gap-2.5 rounded-xl bg-gray-100 border border-gray-200 px-3 py-2">
          <div className="h-7 w-7 rounded-full bg-gray-200 flex items-center justify-center shrink-0">
            <Mic className="h-3 w-3 text-gray-400" />
          </div>
          <div className="flex-1 flex items-center gap-[2px] h-5">
            {Array.from({ length: 24 }).map((_, i) => (
              <div key={i} className="w-[2px] rounded-full bg-gray-300" style={{ height: `${4 + Math.random() * 12}px` }} />
            ))}
          </div>
          <span className="text-[11px] font-medium text-gray-400 tabular-nums shrink-0">
            {voiceDuration > 0 ? `${Math.floor(voiceDuration / 60)}:${String(voiceDuration % 60).padStart(2, "0")}` : "0:00"}
          </span>
        </div>
      </div>
    );
  }

  const reviewMatch = content.match(/^🔍 REVIEW_NOTIFICATION:(.+)$/);
  if (reviewMatch) {
    const fileId = reviewMatch[1];
    const reviewUrl = `/projects/${projectId}/drive?file=${fileId}&review=true`;
    return (
      <a
        href={reviewUrl}
        className="block text-[15px] leading-[1.46] no-underline"
      >
        <div className="group relative flex items-center gap-3 px-3 py-2.5 rounded-lg bg-white border border-[#E4E7EB] hover:border-gray-300 hover:shadow-sm transition-all cursor-pointer">
          <div className="h-8 w-8 rounded-lg bg-gray-900 flex items-center justify-center shrink-0">
            <svg className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-semibold text-sm text-gray-900">Review completed</span>
              <span className="text-xs text-gray-500">by {userName || "a team member"}</span>
            </div>
          </div>
          <svg className="h-4 w-4 text-gray-400 group-hover:text-gray-600 group-hover:translate-x-0.5 shrink-0 transition-all" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </div>
      </a>
    );
  }

  const isAttachment = content.startsWith("📎 ") || content.startsWith("📎");

  if (isAttachment) {
    const fileName = content.replace(/^📎\s*/, "").replace(/ \(failed\)$/, "").trim();
    const directUrl = attachmentUrls[messageId] || rawAttachments?.[0] || null;
    const imageExtRegex = /\.(jpg|jpeg|png|gif|webp|heic|heif|bmp|tiff|tif|avif|ico|svg)/i;
    const isImage = imageExtRegex.test(fileName)
      || !!directUrl?.startsWith("blob:")
      || imageExtRegex.test(directUrl || "");

    if (isImage) {
      // Local blob URLs (optimistic messages) and external CDN URLs bypass the proxy.
      // Only B2 storage URLs need the proxy for CORS/auth.
      const isBlob = !!directUrl && directUrl.startsWith("blob:");
      const useProxy =
        !isBlob &&
        !!directUrl &&
        /backblazeb2\.com/i.test(directUrl);

      // Always resolve to a concrete URL — never null.
      // Blob URLs and non-B2 URLs are used directly; B2 URLs go through the proxy;
      // if no URL is available yet, fall back to the per-message image endpoint.
      const perMessageUrl = `/api/projects/${projectId}/chat/channels/${channelId}/attachments/${messageId}/image`;
      const imageUrl = directUrl
        ? useProxy
          ? `/api/chat/proxy-attachment?projectId=${encodeURIComponent(
            projectId,
          )}&url=${encodeURIComponent(directUrl)}`
          : directUrl
        : perMessageUrl;

      return (
        <ImageAttachment
          fileName={fileName}
          imageUrl={imageUrl}
          fallbackUrl={imageUrl !== perMessageUrl ? perMessageUrl : undefined}
        />
      );
    }

    const fileUrl = attachmentUrls[messageId] || rawAttachments?.[0];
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

  let mentionIdx = 0;
  const formattedContent = parseMarkdown(content, projectId, onCardClick, {
    renderMention: (mentionText: string) => {
      const idx = mentionIdx++;
      const lower = mentionText.toLowerCase();
      const member =
        teamMembers.find(
          (m) => m.full_name?.toLowerCase() === lower,
        ) ||
        teamMembers.find(
          (m) =>
            m.full_name?.toLowerCase().startsWith(lower) ||
            m.email?.split("@")[0]?.toLowerCase() === lower,
        );

      const display =
        member?.full_name ||
        member?.email?.split("@")[0] ||
        mentionText;

      if (!member) {
        return (
          <span
            key={`mention-${mentionText}-${messageId}-${idx}`}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-500 font-semibold"
          >
            @{display}
          </span>
        );
      }

      const handleClick = () => {
        setSelectedMember(member);
        setProfileOpen(true);
      };

      const isYou = currentUserId === member.user_id;

      return (
        <button
          type="button"
          onClick={handleClick}
          key={`mention-${member.user_id}-${messageId}-${idx}`}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-500 font-semibold hover:bg-blue-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
        >
          <span>@{display}</span>
          {isYou && (
            <span className="text-[10px] font-normal text-primary/80">
              you
            </span>
          )}
        </button>
      );
    },
  });

  // Extract full http(s) URLs for link previews (not bare domains)
  const fullUrlMatches = content.match(/https?:\/\/[^\s<>)\]]+/gi);
  const previewUrls = fullUrlMatches
    ? [...new Set(fullUrlMatches.map((u) => u.replace(/[.,;:!?]+$/, "")))]
    : [];

  const memberPresence =
    selectedMember &&
    getUserPresence(selectedMember.user_id || "");

  const memberIsOnline =
    selectedMember && isOnline(selectedMember.user_id || "");

  const isYou =
    !!selectedMember && currentUserId === selectedMember.user_id;

  const jumboEmoji = isSingleEmojiOnlyMessage(content);

  return (
    <>
      <div
        className={cn(
          "wrap-break-word",
          jumboEmoji
            ? chatJumboEmojiClassName
            : "text-[15px] leading-[1.46]",
        )}
      >
        {formattedContent}
        {previewUrls.map((url) => (
          <LinkPreview key={url} url={url} />
        ))}
      </div>

      {selectedMember && (
        <Dialog
          open={profileOpen}
          onOpenChange={(open) => {
            setProfileOpen(open);
            if (!open) {
              setSelectedMember(null);
            }
          }}
        >
          <DialogContent className="max-w-sm p-0 overflow-hidden">
            <DialogHeader className="px-4 pt-4 pb-2">
              <DialogTitle className="text-base font-semibold text-gray-900">
                {selectedMember.full_name ||
                  selectedMember.email?.split("@")[0] ||
                  "Team member"}
                {isYou && (
                  <span className="ml-1 text-sm font-normal text-gray-500">
                    (you)
                  </span>
                )}
              </DialogTitle>
            </DialogHeader>
            <div className="px-4 pb-4">
              <div className="flex items-center gap-3">
                <div className="relative flex-shrink-0">
              <Avatar className="h-12 w-12 rounded-lg">
                    <AvatarImage src={(selectedMember as any).avatar_url} />
                    <AvatarFallback className="rounded-lg">
                      {getInitials(
                        selectedMember.full_name ||
                          selectedMember.email?.split("@")[0] ||
                          "",
                      )}
                    </AvatarFallback>
                  </Avatar>
                  <span
                    className={cn(
                      "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white",
                      memberIsOnline ? "bg-emerald-500" : "bg-gray-300",
                    )}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  {selectedMember.email && (
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <Mail className="h-3.5 w-3.5 text-gray-400" />
                      <span className="truncate">
                        {selectedMember.email}
                      </span>
                    </div>
                  )}
                  {memberPresence?.timezone && (
                    <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                      <Clock className="h-3.5 w-3.5 text-gray-400" />
                      <span>
                        {new Date().toLocaleTimeString("en-US", {
                          timeZone: memberPresence.timezone,
                          hour: "numeric",
                          minute: "2-digit",
                          hour12: true,
                        })}{" "}
                        local time
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <ProfileAvailabilitySummary
                availability={memberPresence?.availability}
              />

              {!isYou && onCreateDM && selectedMember.user_id && (
                <button
                  type="button"
                  onClick={() => {
                    onCreateDM(selectedMember.user_id);
                    setProfileOpen(false);
                    setSelectedMember(null);
                  }}
                  className="mt-3 w-full flex items-center justify-center gap-2 rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800 transition-colors"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Message
                </button>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string;
  full_name?: string;
}

const PROFILE_AVAILABILITY_DAYS = [
  { key: "monday", label: "Mon" },
  { key: "tuesday", label: "Tue" },
  { key: "wednesday", label: "Wed" },
  { key: "thursday", label: "Thu" },
  { key: "friday", label: "Fri" },
  { key: "saturday", label: "Sat" },
  { key: "sunday", label: "Sun" },
];

const PROFILE_DEFAULT_AVAILABILITY: Record<string, DayAvailability> = {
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
  const ampm = h < 12 ? "am" : "pm";
  return m === 0 ? `${hour12}${ampm}` : `${hour12}:${String(m).padStart(2, "0")}${ampm}`;
}

function ProfileAvailabilitySummary({ availability }: { availability?: Record<string, DayAvailability> }) {
  const data = availability || PROFILE_DEFAULT_AVAILABILITY;

  return (
    <div className="mt-3 pt-3 border-t border-[#E4E7EB]">
      <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wide mb-1.5">Working hours</p>
      <div className="space-y-0.5">
        {PROFILE_AVAILABILITY_DAYS.map(({ key, label }) => {
          const day = data[key];
          const enabled = day?.enabled;
          return (
            <div
              key={key}
              className={`flex items-center justify-between py-0.5 text-[11px] ${enabled ? "text-gray-500" : "text-gray-300"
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

function UserProfilePopover({
  userId,
  userName,
  userRole,
  userAvatarUrl,
  teamMembers,
  children,
  currentUserId,
  isOnline = () => false,
  getUserPresence = () => undefined,
}: {
  userId: string;
  userName: string;
  userRole?: string;
  userAvatarUrl?: string;
  teamMembers: TeamMember[];
  children: React.ReactNode;
  currentUserId?: string;
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
}) {
  const member = teamMembers.find((m) => m.user_id === userId);
  const displayName = member?.full_name || userName;
  const email = member?.email;
  const role = member?.role || userRole;
  const online = isOnline(userId);
  const presence = getUserPresence(userId);
  const isYou = currentUserId === userId;

  const getLocalTime = (tz?: string) => {
    if (!tz) return null;
    try {
      return new Date().toLocaleTimeString("en-US", {
        timeZone: tz,
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return null;
    }
  };

  const localTime = getLocalTime(presence?.timezone);

  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-72 p-0 overflow-hidden" align="start" sideOffset={8}>
        {/* Role banner */}
        {role && (
          <div className="px-4 py-2 bg-gray-50 border-b border-[#E4E7EB]">
            <span className="text-xs font-medium text-gray-500">{role}</span>
          </div>
        )}

        <div className="p-4">
          {/* Avatar + name */}
          <div className="flex items-center gap-3">
            <div className="relative flex-shrink-0">
              <Avatar className="h-14 w-14 rounded-lg">
                <AvatarImage src={userAvatarUrl} className="rounded-lg" />
                <AvatarFallback className="text-sm rounded-lg">{getInitials(displayName)}</AvatarFallback>
              </Avatar>
              <span className={cn(
                "absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white",
                online ? "bg-emerald-500" : "bg-gray-300"
              )} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-[15px] text-gray-900 truncate">
                {displayName}{isYou && <span className="font-normal text-gray-500"> (you)</span>}
              </p>
              {online ? (
                <span className="text-xs text-emerald-600">Active</span>
              ) : (
                <span className="text-xs text-gray-400">Away</span>
              )}
            </div>
          </div>

          {/* Details */}
          <div className="mt-3 pt-3 border-t border-[#E4E7EB] space-y-2">
            {localTime && (
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <Clock className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
                <span>{localTime} local time</span>
              </div>
            )}
            {email && (
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <Mail className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
                <span className="truncate">{email}</span>
              </div>
            )}
          </div>

          {/* Working hours */}
          <ProfileAvailabilitySummary availability={presence?.availability} />
        </div>
      </PopoverContent>
    </Popover>
  );
}

const reactionsCache = new Map<
  string,
  { data: ReactionGroup[]; timestamp: number }
>();
const CACHE_TTL = 60000;

// Debounce window for rapid reaction toggles on the same message/emoji
const REACTION_DEBOUNCE_MS = 250;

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
  creatingTaskForMessageId?: string | null;
  onCardClick?: (cardNumber: number) => void;
  messagesEndRef?: React.RefObject<HTMLDivElement | null>;
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
  channelCan?: (key: string) => boolean;
  channelName?: string;
  lastReadAt?: string | null;
  /** Temporarily emphasize a row (e.g. after search / inbox jump). */
  highlightMessageId?: string | null;
  onCreateDM?: (userId: string) => void;
  /** Fired by the parent when a realtime thread reply arrives so we can update the indicator. */
  latestThreadReply?: { parentId: string; replierName?: string; repliedAt: string } | null;
}

export const MessageList = React.memo(function MessageList({
  messages,
  loading,
  userId,
  projectId,
  teamMembers,
  onEditMessage,
  onDeleteMessage,
  onReplyInThread,
  onCreateTask,
  creatingTaskForMessageId,
  onCardClick,
  messagesEndRef,
  isOnline = () => false,
  getUserPresence = () => undefined,
  channelCan = () => false,
  channelName,
  lastReadAt,
  highlightMessageId = null,
  onCreateDM,
  latestThreadReply = null,
}: MessageListProps) {
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [bulkReactions, setBulkReactions] = useState<
    Record<string, ReactionGroup[]>
  >({});
  const [bulkThreads, setBulkThreads] = useState<
    Record<
      string,
      { reply_count: number; last_reply_at: string; last_replier_name?: string; last_reply_content?: string }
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

  // Update thread indicator in real-time when a reply arrives via realtime
  useEffect(() => {
    if (!latestThreadReply) return;
    const { parentId, replierName, repliedAt } = latestThreadReply;
    setBulkThreads((prev) => {
      const existing = prev[parentId];
      return {
        ...prev,
        [parentId]: {
          reply_count: (existing?.reply_count ?? 0) + 1,
          last_reply_at: repliedAt,
          last_replier_name: replierName || existing?.last_replier_name,
        },
      };
    });
  }, [latestThreadReply]);

  const orderedMessages = useMemo(() => {
    const withOrder = [...messages];
    withOrder.sort((a, b) => {
      const aLocal: number | undefined = (a as any).local_order;
      const bLocal: number | undefined = (b as any).local_order;

      // 1. Prefer stable client-side local_order when present on both.
      if (typeof aLocal === "number" && typeof bLocal === "number") {
        if (aLocal !== bLocal) return aLocal - bLocal;
      } else if (typeof aLocal === "number") {
        return -1;
      } else if (typeof bLocal === "number") {
        return 1;
      }

      // 2. Next, sort by monotonic sort_index when available.
      const aSort: number | undefined = (a as any).sort_index;
      const bSort: number | undefined = (b as any).sort_index;
      if (typeof aSort === "number" && typeof bSort === "number") {
        if (aSort !== bSort) return aSort - bSort;
      } else if (typeof aSort === "number") {
        return -1;
      } else if (typeof bSort === "number") {
        return 1;
      }

      // 3. Fallback to created_at for legacy messages.
      const aTime = new Date(a.created_at).getTime();
      const bTime = new Date(b.created_at).getTime();
      if (aTime !== bTime) return aTime - bTime;

      // 4. Final deterministic tie-breaker.
      return String(a.id).localeCompare(String(b.id));
    });
    return withOrder;
  }, [messages]);

  const channelId = orderedMessages[0]?.channel_id;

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
    if (orderedMessages.length === 0 || !channelId) return;

    const attachmentMessages = orderedMessages.filter((m) =>
      m.content?.startsWith("📎 ") || m.content?.startsWith("🎙️") || m.type === "voice",
    );
    if (attachmentMessages.length === 0) return;

    // Build URL map from inline attachments on each message
    const inlineUrls: Record<string, string> = {};
    for (const msg of attachmentMessages) {
      // Voice messages: proxy through Next.js API route to avoid B2 auth/CORS issues
      if (msg.type === "voice" || msg.content?.startsWith("🎙️")) {
        const voiceRawUrl = msg.voice_metadata?.url
          || (Array.isArray(msg.attachments) && msg.attachments.length > 0 ? msg.attachments[0] : undefined);
        if (voiceRawUrl) {
          inlineUrls[msg.id] = `/api/chat/proxy-attachment?projectId=${encodeURIComponent(projectId)}&url=${encodeURIComponent(voiceRawUrl)}`;
        }
        continue;
      }
      if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
        inlineUrls[msg.id] = msg.attachments[0];
      }
    }

    if (Object.keys(inlineUrls).length === attachmentMessages.length) {
      // All attachment messages have inline URLs, no need for extra fetch
      setAttachmentUrls((prev) => ({ ...prev, ...inlineUrls }));
      return;
    }

    // Fallback: fetch from backend endpoint for any missing URLs
    fetchChannelAttachments(projectId, channelId).then((urls) => {
      setAttachmentUrls((prev) => ({ ...prev, ...inlineUrls, ...urls }));
    });
  }, [messages, projectId, channelId]);

  useEffect(() => {
    if (orderedMessages.length === 0) return;
    if (!channelId) return;

    const cacheKey = channelId;
    const cached = bulkReactionsCache.get(cacheKey);
    const now = Date.now();

    // Find message IDs that don't have cached metadata yet (skip optimistic)
    const uncachedMessageIds = orderedMessages.filter((m) => {
      if (typeof m.id === "string" && m.id.startsWith("opt-")) return false;
      const msgCache = reactionsCache.get(`${channelId}-${m.id}`);
      return !msgCache || now - msgCache.timestamp > CACHE_TTL;
    }).map((m) => m.id);

    // If we have a valid bulk cache and no new uncached messages, use cached data
    if (cached && now - cached.timestamp < CACHE_TTL && uncachedMessageIds.length === 0) {
      setBulkReactions(cached.data);
      return;
    }

    // If no uncached messages but bulk cache is stale, still skip refetch if per-message caches are valid
    if (uncachedMessageIds.length === 0) {
      // Build reactions from per-message cache
      const cachedReactions: Record<string, ReactionGroup[]> = {};
      orderedMessages.forEach((m) => {
        const msgCache = reactionsCache.get(`${channelId}-${m.id}`);
        if (msgCache) {
          cachedReactions[m.id] = msgCache.data;
        }
      });
      setBulkReactions((prev) => ({ ...prev, ...cachedReactions }));
      return;
    }

    const fetchBulkReactions = async () => {
      try {
        // Only fetch metadata for uncached message IDs
        const messageIds = uncachedMessageIds.join(",");
        const response = await apiFetch(
          `/api/projects/${projectId}/chat/channels/${channelId}/messages/bulk-metadata?message_ids=${messageIds}`,
        );
        if (response.ok) {
          const data = await response.json();
          const reactions = data.reactions || {};
          const threads = data.threads || {};

          // Merge new reactions with existing state
          setBulkReactions((prev) => ({ ...prev, ...reactions }));
          setBulkThreads((prev) => ({ ...prev, ...threads }));

          // Update bulk cache with merged data
          const mergedReactions = { ...(cached?.data || {}), ...reactions };
          bulkReactionsCache.set(cacheKey, {
            data: mergedReactions,
            timestamp: Date.now(),
          });

          // Update per-message caches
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
  }, [orderedMessages, projectId, channelId]);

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

  const handleJumpToDate = useCallback(
    (targetDate: Date) => {
      const targetStart = new Date(
        targetDate.getFullYear(),
        targetDate.getMonth(),
        targetDate.getDate(),
      );
      const targetMsg = orderedMessages.find(
        (m) => new Date(m.created_at) >= targetStart,
      );
      if (targetMsg) {
        const el = document.getElementById(`msg-${targetMsg.id}`);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (orderedMessages.length > 0) {
        messagesEndRef?.current?.scrollIntoView({ behavior: "smooth" });
      }
    },
    [orderedMessages, messagesEndRef],
  );

  if (loading) {
    return (
      <ScrollArea className="h-full px-5 py-2">
        <div className="space-y-6">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="h-10 w-10 rounded-lg shrink-0" />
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

  if (!loading && orderedMessages.length === 0) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center px-5">
          <div className="h-9 w-9 rounded-lg bg-gray-100 flex items-center justify-center mx-auto mb-2">
            <Hash className="h-4.5 w-4.5 text-gray-500" />
          </div>
          <h3 className="text-base font-bold text-gray-900">
            {channelName ? `Welcome to #${channelName}` : "No messages yet"}
          </h3>
          <p className="text-[13px] text-gray-500 mt-0.5">
            {channelName
              ? `This is the start of the #${channelName} channel. Send a message to get the conversation going.`
              : "Be the first to send a message!"}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-5 py-2">
      {/* Channel welcome */}
      {channelName && (
        <div className="px-0 pt-4 pb-3">
          <div className="h-9 w-9 rounded-lg bg-gray-100 flex items-center justify-center mb-2">
            <Hash className="h-4.5 w-4.5 text-gray-500" />
          </div>
          <h2 className="text-base font-bold text-gray-900">Welcome to #{channelName}</h2>
          <p className="text-[13px] text-gray-500 mt-0.5">This is the start of the #{channelName} channel.</p>
        </div>
      )}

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

      {(() => {
        const firstUnreadIndex = lastReadAt
          ? orderedMessages.findIndex(
              (m) =>
                new Date(m.created_at) > new Date(lastReadAt) &&
                m.user_id !== userId,
            )
          : -1;

        return orderedMessages.map((message, index) => {
          const previousMessage =
            index > 0 ? orderedMessages[index - 1] : null;
          const showDateDivider = shouldShowDateDivider(message, previousMessage);
          const isSequential = isMessageSequential(message, previousMessage);

          const stableKey = (message as any).client_id || message.id;

          return (
            <React.Fragment key={stableKey}>
              {showDateDivider && (
                <DateDivider date={new Date(message.created_at)} onJumpToDate={handleJumpToDate} />
              )}
              {index === firstUnreadIndex && (
                <div className="flex items-center -mx-5 py-2">
                  <div className="flex-1 h-px bg-red-400" />
                  <span className="mx-3 text-[11px] font-semibold text-red-500 uppercase tracking-wide">New</span>
                  <div className="flex-1 h-px bg-red-400" />
                </div>
              )}
              <div
                id={`msg-${message.id}`}
                className={cn(
                  "rounded-md transition-[background-color,box-shadow] duration-1000 ease-in-out",
                  highlightMessageId === message.id &&
                    "bg-yellow-100/90 ring-1 ring-inset ring-yellow-300/50 dark:bg-yellow-400/22 dark:ring-yellow-300/70",
                )}
              >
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
                  isCreatingTask={creatingTaskForMessageId === message.id}
                  onCardClick={onCardClick}
                  teamMembers={teamMembers}
                  initialReactions={bulkReactions[message.id] || []}
                  attachmentUrls={attachmentUrls}
                  isPinned={pinnedMessageIds.has(message.id)}
                  onPinChange={refreshPinnedMessages}
                  threadInfo={bulkThreads[message.id]}
                  isOnline={isOnline}
                  getUserPresence={getUserPresence}
                  channelCan={channelCan}
                  isEditing={editingMessageId === message.id}
                  onEditingChange={(editing) => setEditingMessageId(editing ? message.id : null)}
                  onCreateDM={onCreateDM}
                />
              </div>
            </React.Fragment>
          );
        });
      })()}
      {messagesEndRef && <div ref={messagesEndRef} />}
    </div>
  );
});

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
  isCreatingTask?: boolean;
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
    last_reply_content?: string;
  };
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
  channelCan?: (key: string) => boolean;
  isEditing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  onCreateDM?: (userId: string) => void;
}

const MessageItem = React.memo(function MessageItem({
  message,
  isSequential,
  isOwnMessage,
  userId,
  projectId,
  onEdit,
  onDelete,
  onReplyInThread,
  onCreateTask,
  isCreatingTask = false,
  onCardClick,
  teamMembers,
  initialReactions = [],
  attachmentUrls,
  isPinned: initialIsPinned = false,
  onPinChange,
  threadInfo,
  isOnline = () => false,
  getUserPresence = () => undefined,
  channelCan = () => true,
  isEditing = false,
  onEditingChange,
  onCreateDM,
}: MessageItemProps) {
  const [isHovered, setIsHovered] = useState(false);
  const setIsEditing = useCallback((editing: boolean) => {
    onEditingChange?.(editing);
  }, [onEditingChange]);
  const [editContent, setEditContent] = useState(message.content);

  // Reset edit content when editing starts (handles switching between messages)
  useEffect(() => {
    if (isEditing) setEditContent(message.content);
  }, [isEditing, message.content]);
  const [reactions, setReactions] = useState<ReactionGroup[]>(initialReactions);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(initialIsPinned);
  const [pinLoading, setPinLoading] = useState(false);
  const [showImageReview, setShowImageReview] = useState(false);
  const [showSaveToDrive, setShowSaveToDrive] = useState(false);
  const [showAddToBoard, setShowAddToBoard] = useState(false);
  const [savedToDrive, setSavedToDrive] = useState(false);
  const [addedToBoard, setAddedToBoard] = useState<string | null>(null);
  const { toast } = useToast();

  // Track the last time we sent a reaction toggle for each emoji on this message
  const [lastReactionSentAt, setLastReactionSentAt] = useState<
    Record<string, number>
  >({});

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
        if (!response.ok) {
          return;
        }
        const data = await response.json();
        const grouped = (data.grouped || []) as ReactionGroup[];
        // If we have local optimistic state that is newer than the server cache,
        // prefer the local version to avoid flicker.
        setReactions((current) => {
          const currentTotal = current.reduce(
            (sum, r) => sum + r.count,
            0,
          );
          const serverTotal = grouped.reduce(
            (sum, r) => sum + r.count,
            0,
          );
          const next = serverTotal >= currentTotal ? grouped : current;
          reactionsCache.set(cacheKey, {
            data: next,
            timestamp: Date.now(),
          });
          return next;
        });
      } catch (error) {
        console.error("Error fetching reactions:", error);
      }
    },
    [projectId, message.channel_id, message.id],
  );

  const handleAddReaction = async (emoji: string) => {
    const now = Date.now();
    const lastSent = lastReactionSentAt[emoji];
    if (lastSent && now - lastSent < REACTION_DEBOUNCE_MS) {
      return;
    }
    setLastReactionSentAt((prev) => ({ ...prev, [emoji]: now }));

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
          // On hard error, immediately resync from server
          fetchReactions(true);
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
          fetchReactions(true);
        }
      }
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

  const handleCancelEdit = useCallback(() => {
    setEditContent(message.content);
    setIsEditing(false);
  }, [message.content, setIsEditing]);

  // Global Escape key to cancel edit from anywhere
  useEffect(() => {
    if (!isEditing) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleCancelEdit();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isEditing, handleCancelEdit]);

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
          teamMembers={teamMembers}
          currentUserId={userId}
          isOnline={isOnline}
          getUserPresence={getUserPresence}
          onCreateDM={onCreateDM}
        />
      </div>
    );
  }

  return (
    <ContextMenu>
    <ContextMenuTrigger asChild>
    <div
      className={cn(
        "group relative -mx-2 px-2 rounded-md transition-colors",
        isSequential ? "py-0.5" : "pt-3 pb-1 mt-1",
        isMentioned ? "bg-yellow-50/60 border-l-2 border-yellow-400" : "hover:bg-black/[0.04]",
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="flex items-start gap-3">
        {!isSequential ? (
          <UserProfilePopover
            userId={message.user_id}
            userName={userName}
            userRole={userRole}
            userAvatarUrl={message.user_avatar_url}
            teamMembers={teamMembers}
            currentUserId={userId}
            isOnline={isOnline}
            getUserPresence={getUserPresence}
          >
            <button className="relative shrink-0 rounded-lg hover:ring-2 hover:ring-gray-200 transition-all cursor-pointer">
              <Avatar className="h-10 w-10 rounded-lg">
                <AvatarImage src={message.user_avatar_url} className="rounded-lg" />
                <AvatarFallback className="rounded-lg">{getInitials(userName)}</AvatarFallback>
              </Avatar>
              <span className={cn(
                "absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white",
                isOnline(message.user_id) ? "bg-emerald-500" : "bg-gray-300"
              )} />
            </button>
          </UserProfilePopover>
        ) : (
          <div className="w-10 shrink-0 flex items-center justify-end pr-1">
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    className={cn(
                      "text-[10px] text-muted-foreground whitespace-nowrap transition-opacity duration-100 cursor-default",
                      isHovered ? "opacity-100" : "opacity-0",
                    )}
                  >
                    {shortTimestamp}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="left" className="text-xs">
                  {format(new Date(message.created_at), "EEEE, MMMM d, yyyy 'at' h:mm a")}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        )}

        <div className="flex-1 min-w-0">
          {!isSequential && (
            <div className="flex items-baseline gap-1.5 mb-0.5">
              <UserProfilePopover
                userId={message.user_id}
                userName={userName}
                userRole={userRole}
                userAvatarUrl={message.user_avatar_url}
                teamMembers={teamMembers}
                currentUserId={userId}
                isOnline={isOnline}
                getUserPresence={getUserPresence}
              >
                <button className="font-bold text-[15px] text-gray-900 hover:underline cursor-pointer">
                  {userName}
                </button>
              </UserProfilePopover>
              {userRole && (
                <Badge variant="secondary" className="text-xs h-5">
                  {userRole}
                </Badge>
              )}
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="text-xs text-muted-foreground cursor-default">{timestamp}</span>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs">
                    {format(new Date(message.created_at), "EEEE, MMMM d, yyyy 'at' h:mm a")}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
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
                      className="h-7 px-3 text-xs bg-gray-900 text-white hover:bg-gray-800"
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
                teamMembers={teamMembers}
                currentUserId={userId}
                isOnline={isOnline}
                getUserPresence={getUserPresence}
                messageType={message.type}
                voiceMetadata={message.voice_metadata}
                rawAttachments={message.attachments}
                onCreateDM={onCreateDM}
              />
              {reactions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {reactions.map((reaction) => (
                    <TooltipProvider key={reaction.emoji}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            onClick={() => handleAddReaction(reaction.emoji)}
                            className={cn(
                              "inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-sm border transition-colors",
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
                    <PopoverContent className="w-full p-0 border-0" align="start" sideOffset={4}>
                      <ChatEmojiPicker onEmojiClick={handleAddReaction} />
                    </PopoverContent>
                  </Popover>
                </div>
              )}

              {threadInfo && threadInfo.reply_count > 0 && (() => {
                const lastReplier = threadInfo.last_replier_name
                  ? teamMembers.find(m =>
                    m.full_name === threadInfo.last_replier_name ||
                    m.email?.split('@')[0] === threadInfo.last_replier_name
                  )
                  : undefined;
                const posterMember = teamMembers.find(m => m.user_id === message.user_id);

                // Deduplicate: show poster avatar + last replier avatar (if different)
                const avatars: { name: string; url?: string }[] = [];
                if (posterMember) {
                  avatars.push({
                    name: posterMember.full_name || posterMember.email?.split('@')[0] || '?',
                    url: (posterMember as any).avatar_url,
                  });
                }
                if (lastReplier && lastReplier.user_id !== message.user_id) {
                  avatars.push({
                    name: lastReplier.full_name || lastReplier.email?.split('@')[0] || '?',
                    url: (lastReplier as any).avatar_url,
                  });
                }

                return (
                  <button
                    onClick={() => onReplyInThread?.(message)}
                    className="flex items-center gap-2 mt-1 group/thread hover:bg-white rounded-lg px-2 py-1 -ml-2 border border-transparent hover:border-gray-200 hover:shadow-sm transition-all cursor-pointer w-fit max-w-full"
                  >
                    {avatars.length > 0 && (
                      <div className="flex -space-x-1.5 shrink-0">
                        {avatars.map((a, i) => (
                          <Avatar key={i} className="h-6 w-6 border-2 border-white">
                            <AvatarImage src={a.url} />
                            <AvatarFallback className="text-[9px]">{getInitials(a.name)}</AvatarFallback>
                          </Avatar>
                        ))}
                      </div>
                    )}
                    <span className="text-[13px] font-semibold text-blue-600 group-hover/thread:underline whitespace-nowrap">
                      {threadInfo.reply_count === 1 ? "1 reply" : `${threadInfo.reply_count} replies`}
                    </span>
                    <span className="text-[12px] text-muted-foreground whitespace-nowrap hidden group-hover/thread:inline">
                      View thread
                    </span>
                    {threadInfo.last_reply_at && (
                      <span className="text-[12px] text-muted-foreground whitespace-nowrap">
                        {formatDistanceToNow(new Date(threadInfo.last_reply_at), {
                          addSuffix: false,
                        })}
                      </span>
                    )}
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 opacity-0 group-hover/thread:opacity-100 shrink-0 transition-opacity" />
                  </button>
                );
              })()}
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
          {/* Quick reaction emojis */}
          <TooltipProvider delayDuration={200}>
            {([["👍", "Completed"], ["👀", "Checking now"], ["🙌", "Well done"]] as const).map(([emoji, label]) => (
              <Tooltip key={emoji}>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => handleAddReaction(emoji)}
                    className="h-7 w-7 flex items-center justify-center rounded hover:bg-gray-100 transition-colors text-base"
                  >
                    {emoji}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">{label}</TooltipContent>
              </Tooltip>
            ))}
          </TooltipProvider>

          {/* Full emoji picker */}
          <Popover
            open={reactionPickerOpen}
            onOpenChange={setReactionPickerOpen}
          >
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-gray-800"
                    >
                      <Smile className="h-4 w-4" />
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">Find another reaction</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <PopoverContent
              className="w-full p-0 border-0"
              align="center"
              sideOffset={4}
            >
              <ChatEmojiPicker onEmojiClick={handleAddReaction} />
            </PopoverContent>
          </Popover>

          {/* Reply in thread */}
          {channelCan('chat_start_threads') && (
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-gray-800"
                    onClick={() => onReplyInThread?.(message)}
                  >
                    <MessageSquare className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">Reply in thread</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          {/* More actions */}
          <DropdownMenu>
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-gray-800">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">More actions</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <DropdownMenuContent align="end" className="w-52" onKeyDown={(e) => {
              const key = e.key.toLowerCase();
              if (key === 'c') { e.preventDefault(); navigator.clipboard.writeText(message.content); toast({ title: "Copied to clipboard" }); setMoreMenuOpen(false); }
              if (key === 'p' && channelCan('chat_pin_messages')) { e.preventDefault(); handlePinMessage(); setMoreMenuOpen(false); }
              if (key === 't' && !isCreatingTask) { e.preventDefault(); onCreateTask?.(message); setMoreMenuOpen(false); }
              if (key === 'e' && isOwnMessage && !isAttachment) { e.preventDefault(); setIsEditing(true); setMoreMenuOpen(false); }
            }}>
              <DropdownMenuItem
                onClick={() => {
                  navigator.clipboard.writeText(message.content);
                  toast({ title: "Copied to clipboard" });
                }}
              >
                <Copy className="h-4 w-4 mr-2 text-gray-400" />
                <span className="flex-1">Copy text</span>
                <kbd className="ml-auto text-[10px] font-medium text-gray-400 bg-gray-100 rounded px-1.5 py-0.5">
                  C
                </kbd>
              </DropdownMenuItem>
              {channelCan("chat_pin_messages") && (
                <DropdownMenuItem onClick={handlePinMessage} disabled={pinLoading}>
                  <Pin className="h-4 w-4 mr-2 text-gray-400" />
                  {isPinned ? "Unpin message" : "Pin message"}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() => onCreateTask?.(message)}
                disabled={isCreatingTask}
              >
                {isCreatingTask ? (
                  <Loader2 className="h-4 w-4 mr-2 text-gray-400 animate-spin" />
                ) : (
                  <ListTodo className="h-4 w-4 mr-2 text-gray-400" />
                )}
                <span className="flex-1 flex items-center gap-1.5">{isCreatingTask ? "Creating task..." : <><span>Create task</span><span className="text-[9px] font-semibold text-gray-400 bg-gray-100 rounded px-1 py-px leading-tight">AI</span></>}</span>
                {!isCreatingTask && (
                  <kbd className="ml-auto text-[10px] font-medium text-gray-400 bg-gray-100 rounded px-1.5 py-0.5">T</kbd>
                )}
              </DropdownMenuItem>
              {isAttachment && (
                <>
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
                          <FolderOpen className="h-4 w-4 mr-2 text-gray-400" />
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
                    <DropdownMenuItem disabled className="text-muted-foreground">
                      <FolderOpen className="h-4 w-4 mr-2 text-gray-400" />
                      Loading attachment...
                    </DropdownMenuItem>
                  )}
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
                    {channelCan("chat_delete_own_messages") && (
                      <DropdownMenuItem
                        onClick={() => onDelete(message.id)}
                        className="text-red-600 focus:text-red-600 focus:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete message
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuGroup>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {
        showImageReview && attachmentUrl && attachmentFileName && (
          <ReviewViewer
            file={{
              id: message.id,
              name: attachmentFileName,
              type: "file",
              mime_type: isImageAttachment ? "image/*" : "video/*",
              // For images, use the proxy URL for display (handles auth/CORS),
              // but keep the original B2 URL as source for saving to Drive.
              url: isImageAttachment
                ? `/api/chat/proxy-attachment?projectId=${encodeURIComponent(
                  projectId,
                )}&url=${encodeURIComponent(attachmentUrl)}`
                : attachmentUrl,
              sourceUrlForDrive: attachmentUrl,
            }}
            projectId={projectId}
            onClose={() => setShowImageReview(false)}
            viewOnly={true}
            channelId={message.channel_id}
            messageId={message.id}
          />
        )
      }

      {
        showSaveToDrive && attachmentUrl && attachmentFileName && (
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
        )
      }

      {
        showAddToBoard && attachmentUrl && attachmentFileName && (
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
        )
      }
    </div>
    </ContextMenuTrigger>
    <ContextMenuContent
      className="min-w-[200px] rounded-xl border border-gray-200 bg-white p-1 shadow-lg"
      style={{ background: "#fff", color: "#111827" }}
    >
      <ContextMenuItem
        className="text-gray-700 hover:bg-gray-100 focus:bg-gray-100"
        style={{ color: "#374151", background: "transparent" }}
        onClick={() => {
          navigator.clipboard.writeText(message.content);
          toast({ title: "Copied to clipboard" });
        }}
      >
        <Copy className="h-4 w-4 mr-2 text-gray-400" />
        Copy text
        <kbd className="ml-auto text-[10px] font-medium text-gray-400 bg-gray-100 rounded px-1.5 py-0.5">C</kbd>
      </ContextMenuItem>
      {channelCan('chat_start_threads') && (
        <ContextMenuItem
          className="text-gray-700 hover:bg-gray-100 focus:bg-gray-100"
          style={{ color: "#374151", background: "transparent" }}
          onClick={() => onReplyInThread?.(message)}
        >
          <Reply className="h-4 w-4 mr-2 text-gray-400" />
          Reply in thread
          <kbd className="ml-auto text-[10px] font-medium text-gray-400 bg-gray-100 rounded px-1.5 py-0.5">R</kbd>
        </ContextMenuItem>
      )}
      {channelCan("chat_pin_messages") && (
        <ContextMenuItem
          className="text-gray-700 hover:bg-gray-100 focus:bg-gray-100"
          style={{ color: "#374151", background: "transparent" }}
          onClick={handlePinMessage}
          disabled={pinLoading}
        >
          <Pin className="h-4 w-4 mr-2 text-gray-400" />
          {isPinned ? "Unpin message" : "Pin message"}
        </ContextMenuItem>
      )}
      <ContextMenuItem
        className="text-gray-700 hover:bg-gray-100 focus:bg-gray-100"
        style={{ color: "#374151", background: "transparent" }}
        onClick={() => onCreateTask?.(message)}
        disabled={isCreatingTask}
      >
        <ListTodo className="h-4 w-4 mr-2 text-gray-400" />
        <span className="flex-1 flex items-center gap-1.5">
          {isCreatingTask ? "Creating task..." : <><span>Create task</span><span className="text-[9px] font-semibold text-gray-400 bg-gray-100 rounded px-1 py-px leading-tight">AI</span></>}
        </span>
        {!isCreatingTask && <kbd className="ml-auto text-[10px] font-medium text-gray-400 bg-gray-100 rounded px-1.5 py-0.5">T</kbd>}
      </ContextMenuItem>
      {isAttachment && (
        <>
          {isReviewableAttachment && attachmentUrl && (
            <ContextMenuItem
              className="text-gray-700 hover:bg-gray-100 focus:bg-gray-100"
              style={{ color: "#374151", background: "transparent" }}
              onClick={() => setShowImageReview(true)}
            >
              <MessageSquarePlus className="h-4 w-4 mr-2 text-gray-400" />
              Review {isImageAttachment ? "Image" : "Video"}
            </ContextMenuItem>
          )}
          {attachmentUrl && (
            <>
              <ContextMenuItem
                className="text-gray-700 hover:bg-gray-100 focus:bg-gray-100"
                style={{ color: "#374151", background: "transparent" }}
                onClick={() => setShowSaveToDrive(true)}
                disabled={savedToDrive}
              >
                {savedToDrive ? <CheckCircle2 className="h-4 w-4 mr-2 text-green-500" /> : <FolderOpen className="h-4 w-4 mr-2 text-gray-400" />}
                {savedToDrive ? "Saved to Drive" : "Save to Drive"}
              </ContextMenuItem>
              <ContextMenuItem
                className="text-gray-700 hover:bg-gray-100 focus:bg-gray-100"
                style={{ color: "#374151", background: "transparent" }}
                onClick={() => setShowAddToBoard(true)}
                disabled={!!addedToBoard}
              >
                {addedToBoard ? <CheckCircle2 className="h-4 w-4 mr-2 text-green-500" /> : <LayoutGrid className="h-4 w-4 mr-2 text-gray-400" />}
                {addedToBoard ? `Added to ${addedToBoard}` : "Add to Board"}
              </ContextMenuItem>
            </>
          )}
        </>
      )}
      {isOwnMessage && (
        <>
          <ContextMenuSeparator className="bg-gray-200" style={{ background: "#e5e7eb" }} />
          {!isAttachment && (
            <ContextMenuItem
              className="text-gray-700 hover:bg-gray-100 focus:bg-gray-100"
              style={{ color: "#374151", background: "transparent" }}
              onClick={() => setIsEditing(true)}
            >
              <Edit2 className="h-4 w-4 mr-2 text-gray-400" />
              Edit message
            </ContextMenuItem>
          )}
          {channelCan("chat_delete_own_messages") && (
            <ContextMenuItem
              className="text-red-600 hover:bg-red-50 focus:bg-red-50"
              style={{ color: "#dc2626", background: "transparent" }}
              onClick={() => onDelete(message.id)}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete message
            </ContextMenuItem>
          )}
        </>
      )}
    </ContextMenuContent>
    </ContextMenu>
  );
}, (prev, next) => {
  return (
    prev.message === next.message &&
    prev.isSequential === next.isSequential &&
    prev.isEditing === next.isEditing &&
    prev.isCreatingTask === next.isCreatingTask &&
    prev.isPinned === next.isPinned &&
    prev.initialReactions === next.initialReactions &&
    prev.threadInfo === next.threadInfo &&
    prev.attachmentUrls === next.attachmentUrls &&
    prev.isOwnMessage === next.isOwnMessage &&
    prev.userId === next.userId
  );
});
