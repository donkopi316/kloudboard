"use client";

import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  useMemo,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { FocusScope } from "@radix-ui/react-focus-scope";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import {
  X,
  Send,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  MoreVertical,
  Clock,
  Pencil,
  Circle,
  Square,
  ArrowRight,
  Undo2,
  Redo2,
  Check,
  Loader2,
  CheckCircle2,
  ZoomIn,
  ZoomOut,
  RotateCcw,

  SkipBack,
  SkipForward,
  MessageSquare,
  Eye,
  EyeOff,
  Download,
  Reply,
  Trash2,
  ChevronDown,
  ChevronUp,
  Keyboard,
  Command,
  MapPin,
  MousePointer,
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  Copy,
  ClipboardPaste,
  FileSpreadsheet,
  Smile,
  Globe,
  Link2,
  Music,
  FileText,
  FileIcon,
  ChevronLeft,
  Slash,
  Type,
  Sparkles,
  UserPlus,
  Mic,
  Menu,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/lib/api-client";
import { useReviewPresence } from "@/hooks/use-review-presence";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { formatDistanceToNow } from "date-fns";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { SaveToDriveModal } from "@/components/drive/save-to-drive-modal";
import { ShareReviewModal } from "@/components/drive/share-review-modal";
import { ReviewAiPanel } from "@/components/drive/review-ai-panel";
import { useAiPanel } from "@/contexts/ai-panel-context";

import { GuestReviewerPrompt } from "@/components/drive/guest-reviewer-prompt";
import {
  getFileCategory,
  getReviewLabel,
  hasAnnotationSupport,
  hasTimestampSupport,
  hasSpatialSupport,
  inferMimeTypeFromFileName,
} from "@/lib/utils/file-types";
import type { GuestReviewer } from "@/lib/types/drive.types";

const REVIEW_KLOUDIE_BUTTON_SIZE = 48;
const REVIEW_KLOUDIE_PADDING = 16;

interface DraggableReviewKloudieProps {
  containerRef: { current: HTMLDivElement | null };
  onClick: (e?: React.PointerEvent | React.MouseEvent) => void;
}

function DraggableReviewKloudie({ containerRef, onClick }: DraggableReviewKloudieProps) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const hasDragged = useRef(false);

  // Initial position – bottom-right corner of the container
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const x = rect.width - REVIEW_KLOUDIE_BUTTON_SIZE - REVIEW_KLOUDIE_PADDING;
    const y = rect.height - REVIEW_KLOUDIE_BUTTON_SIZE - REVIEW_KLOUDIE_PADDING;
    setPos({ x, y });
  }, [containerRef]);

  // Reposition on resize — always pin to bottom-right of container
  useEffect(() => {
    function handleResize() {
      const container = containerRef.current;
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      setPos({
        x: w - REVIEW_KLOUDIE_BUTTON_SIZE - REVIEW_KLOUDIE_PADDING,
        y: h - REVIEW_KLOUDIE_BUTTON_SIZE - REVIEW_KLOUDIE_PADDING,
      });
    }

    window.addEventListener("resize", handleResize);
    const container = containerRef.current;
    let observer: ResizeObserver | undefined;
    if (container) {
      observer = new ResizeObserver(handleResize);
      observer.observe(container);
    }
    return () => {
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
    };
  }, [containerRef]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!pos) return;
    e.stopPropagation(); // Prevent container from starting pan so cloud and image move independently
    hasDragged.current = false;
    dragRef.current = { startX: e.clientX, startY: e.clientY, originX: pos.x, originY: pos.y };
    if (e.target && (e.target as HTMLElement).setPointerCapture) {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: any) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;

    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      hasDragged.current = true;
    }

    const container = containerRef.current;
    if (!container) return;

    const w = container.clientWidth;
    const h = container.clientHeight;

    const nextX = Math.min(
      Math.max(REVIEW_KLOUDIE_PADDING, dragRef.current.originX + dx),
      w - REVIEW_KLOUDIE_BUTTON_SIZE - REVIEW_KLOUDIE_PADDING
    );
    const nextY = Math.min(
      Math.max(REVIEW_KLOUDIE_PADDING, dragRef.current.originY + dy),
      h - REVIEW_KLOUDIE_BUTTON_SIZE - REVIEW_KLOUDIE_PADDING
    );

    setPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;

    if (!hasDragged.current) {
      onClick(event);
    }
  };

  if (!pos) return null;

  return (
    <button
      type="button"
      data-review-kloudie
      className="absolute z-20 rounded-full shadow-lg hover:shadow-xl transition-shadow cursor-grab active:cursor-grabbing select-none touch-none"
      style={{
        left: pos.x,
        top: pos.y,
        width: REVIEW_KLOUDIE_BUTTON_SIZE,
        height: REVIEW_KLOUDIE_BUTTON_SIZE,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      <img
        src="/kloudie-white-hollow.png"
        alt="Kloudie"
        className="h-full w-full rounded-full bg-[#3478f2] p-2 pointer-events-none"
        draggable={false}
      />
    </button>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 text-[10px] font-medium bg-gray-100 border border-[#E4E7EB] rounded text-gray-500">
      {children}
    </kbd>
  );
}

function ShortcutHint({ shortcut }: { shortcut: string }) {
  const isMac = typeof window !== "undefined" && navigator.platform.includes("Mac");
  const displayShortcut = shortcut
    .replace("Ctrl", isMac ? "⌘" : "Ctrl")
    .replace("Shift", isMac ? "⇧" : "Shift")
    .replace("Alt", isMac ? "⌥" : "Alt");

  return (
    <span className="ml-2 text-gray-400">
      {displayShortcut}
    </span>
  );
}

interface ReviewComment {
  id: string;
  content: string;
  timestamp_seconds?: number;
  position_x?: number;
  position_y?: number;
  marker_width?: number;
  marker_height?: number;
  resolved: boolean;
  created_at: string;
  user_id?: string;
  reviewer_id?: string;
  parent_id?: string;
  /** Set on guest-only reviews (user_id null); used for display when reviewer is not from users table */
  guest_name?: string | null;
  guest_email?: string | null;
  voice_note_url?: string | null;
  voice_note_mime_type?: string | null;
  voice_note_duration_sec?: number | null;
  reviewer?: {
    user_id: string;
    full_name?: string;
    email?: string;
    avatar_url?: string;
  };
  annotations?: {
    id: string;
    type: string;
    color: string;
    stroke_width: number;
    points: { x: number; y: number }[];
  }[];
  replies?: ReviewComment[];
}

type UploadedVoiceMeta = {
  voice_note_url: string;
  voice_note_mime_type: string;
  voice_note_duration_sec: number | null;
};

type ReviewVoiceDraft =
  | { kind: "none" }
  | { kind: "recording" }
  | { kind: "preview"; blob: Blob; durationSec: number; previewUrl: string }
  | { kind: "uploaded"; meta: UploadedVoiceMeta };

function pickAudioMimeTypeForRecorder(): string {
  if (typeof MediaRecorder === "undefined") return "";
  if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) return "audio/webm;codecs=opus";
  if (MediaRecorder.isTypeSupported("audio/webm")) return "audio/webm";
  if (MediaRecorder.isTypeSupported("audio/mp4")) return "audio/mp4";
  return "";
}

function extensionForVoiceBlob(blob: Blob): string {
  const t = blob.type || "";
  if (t.includes("webm")) return "webm";
  if (t.includes("mp4") || t.includes("m4a")) return "m4a";
  if (t.includes("mpeg") || t.includes("mp3")) return "mp3";
  if (t.includes("wav")) return "wav";
  return "webm";
}

function formatVoicePlayerClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Auth context so private B2 voice URLs play via same-origin API (see chat image proxy). */
type VoiceNotePlaybackAuth = {
  projectId: string;
  fileId: string;
  guestMode?: boolean;
  shareToken?: string | null;
};

function resolveReviewVoicePlaybackSrc(
  rawUrl: string | null | undefined,
  auth: VoiceNotePlaybackAuth | undefined,
): string {
  const u = (rawUrl ?? "").trim();
  if (!u || !auth?.projectId || !auth.fileId) return u;

  // Check if it's a full URL or a relative storage key
  let isB2Url = false;
  try {
    const hostname = new URL(u).hostname.toLowerCase();
    isB2Url = hostname.includes("backblazeb2.com");
  } catch {
    // Not a full URL — treat as a storage key
  }

  // If it's already a playable URL (not B2, not a storage key), return as-is
  if (!isB2Url && u.startsWith("http")) return u;

  // Proxy through our API (handles both full B2 URLs and storage keys)
  if (auth.guestMode && auth.shareToken) {
    const q = new URLSearchParams({
      url: u,
      projectId: auth.projectId,
      fileId: auth.fileId,
      shareToken: auth.shareToken,
    });
    return `/api/review/guest-voice-proxy?${q.toString()}`;
  }
  return `/api/chat/proxy-attachment?projectId=${encodeURIComponent(auth.projectId)}&url=${encodeURIComponent(u)}`;
}

/**
 * MediaRecorder WebM often has no duration in file metadata, so the browser's
 * default audio UI shows 0:00 / 0:00. Use custom controls and
 * `voice_note_duration_sec` (and real metadata when present) for the timeline.
 */
function VoiceNoteInlinePlayer({
  src,
  durationSec,
  size = "default",
  className,
  playbackAuth,
}: {
  src: string;
  durationSec?: number | null;
  size?: "default" | "compact";
  className?: string;
  playbackAuth?: VoiceNotePlaybackAuth;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [mediaError, setMediaError] = useState(false);

  const playbackSrc = useMemo(
    () => resolveReviewVoicePlaybackSrc(src, playbackAuth),
    [
      src,
      playbackAuth?.projectId,
      playbackAuth?.fileId,
      playbackAuth?.guestMode,
      playbackAuth?.shareToken,
    ],
  );

  const fallbackDuration =
    durationSec != null && Number.isFinite(durationSec) && durationSec >= 0
      ? durationSec
      : null;

  const totalDuration = useMemo(() => {
    if (
      mediaDuration != null &&
      Number.isFinite(mediaDuration) &&
      mediaDuration > 0 &&
      mediaDuration !== Infinity
    ) {
      return mediaDuration;
    }
    if (fallbackDuration != null && fallbackDuration > 0) return fallbackDuration;
    return 0;
  }, [mediaDuration, fallbackDuration]);

  const readMediaDuration = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    const d = el.duration;
    if (Number.isFinite(d) && d > 0 && d !== Infinity) {
      setMediaDuration(d);
    }
  }, []);

  useEffect(() => {
    const el = audioRef.current;
    if (el) el.muted = muted;
  }, [muted]);

  useEffect(() => {
    setMediaDuration(null);
    setCurrentTime(0);
    setPlaying(false);
    setMediaError(false);
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
  }, [playbackSrc]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => setCurrentTime(el.currentTime);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    const onMeta = () => {
      readMediaDuration();
      setCurrentTime(el.currentTime);
    };
    const onErr = () => setMediaError(true);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("ended", onEnded);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("durationchange", onMeta);
    el.addEventListener("canplay", onMeta);
    el.addEventListener("error", onErr);
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("durationchange", onMeta);
      el.removeEventListener("canplay", onMeta);
      el.removeEventListener("error", onErr);
    };
  }, [playbackSrc, readMediaDuration]);

  // Use element.paused, not React `playing` — state can desync and then "Play" calls pause().
  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch((err) => {
        console.warn("[VoiceNoteInlinePlayer] play failed", err);
      });
    } else {
      el.pause();
    }
  }, []);

  /** Mouse/touch: pointerdown then click — both would toggle and cancel playback. */
  const lastToggleFromPointerAtRef = useRef(0);

  const seekPercent = useCallback(
    (pct: number) => {
      const el = audioRef.current;
      if (!el || totalDuration <= 0) return;
      el.currentTime = Math.max(0, Math.min((pct / 100) * totalDuration, totalDuration));
      setCurrentTime(el.currentTime);
    },
    [totalDuration],
  );

  const progressPct =
    totalDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / totalDuration) * 100))
      : 0;

  // Generate deterministic waveform bars from src
  const barCount = size === "compact" ? 28 : 36;
  const waveformBars = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < (playbackSrc ?? src).length; i++) {
      hash = (hash << 5) - hash + (playbackSrc ?? src).charCodeAt(i);
      hash |= 0;
    }
    const bars: number[] = [];
    for (let i = 0; i < barCount; i++) {
      hash = (hash * 16807 + 7) % 2147483647;
      bars.push(0.15 + (Math.abs(hash) % 100) / 100 * 0.85);
    }
    return bars;
  }, [playbackSrc, src, barCount]);

  return (
    <div
      data-voice-note-controls
      className={cn(
        "pointer-events-auto mb-1 w-full min-w-0 max-w-full box-border",
        className,
      )}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2 rounded-xl bg-gray-100 border border-gray-200 px-3 py-2">
        <audio
          ref={audioRef}
          src={playbackSrc || undefined}
          preload="auto"
          playsInline
          aria-hidden
          tabIndex={-1}
          className="hidden"
        />
        {/* Play/pause button */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            if (e.pointerType === "mouse" && e.button !== 0) return;
            lastToggleFromPointerAtRef.current = Date.now();
            togglePlay();
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (Date.now() - lastToggleFromPointerAtRef.current < 500) return;
            togglePlay();
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-900 text-white transition-colors hover:bg-gray-700 active:scale-95"
          aria-label={playing ? "Pause voice note" : "Play voice note"}
        >
          {playing ? <Pause className="h-3 w-3" fill="currentColor" /> : <Play className="h-3 w-3 ml-0.5" fill="currentColor" />}
        </button>
        {/* Waveform */}
        <div
          className="flex-1 flex items-center gap-[2px] cursor-pointer h-6"
          onClick={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            seekPercent(ratio * 100);
          }}
          role="slider"
          aria-label="Seek voice note"
          aria-valuenow={Math.round(progressPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          tabIndex={0}
        >
          {waveformBars.map((height, i) => {
            const barProgress = i / waveformBars.length;
            const isActive = barProgress < progressPct / 100;
            return (
              <div
                key={i}
                className={cn(
                  "rounded-full transition-colors duration-100 w-[2px]",
                  isActive ? "bg-gray-900" : "bg-gray-300",
                )}
                style={{ height: `${Math.round(height * 20)}px` }}
              />
            );
          })}
        </div>
        {/* Duration */}
        <span className="text-[11px] font-medium text-gray-500 tabular-nums shrink-0 min-w-[36px] text-right">
          {playing || currentTime > 0
            ? formatVoicePlayerClock(currentTime)
            : formatVoicePlayerClock(totalDuration)}
        </span>
      </div>
      {mediaError ? (
        <p className="mt-1 text-[10px] text-red-600" role="alert">
          Could not load this voice note. Try refreshing the page.
        </p>
      ) : null}
    </div>
  );
}

interface ReviewViewerProps {
  file: {
    id: string;
    name: string;
    type: "file" | "folder" | "doc";
    mimeType?: string;
    mime_type?: string;
    url?: string;
    /**
   * Optional original source URL to use when copying this file into Drive.
     * For example, a raw B2 chat-attachment URL, while `url` may be a proxied
     * API route used only for displaying the media in the browser.
     */
    sourceUrlForDrive?: string;
  };
  projectId: string;
  onClose: () => void;
  viewOnly?: boolean;
  onSaveToReview?: (fileId: string, fileName: string) => void;
  channelId?: string;
  messageId?: string;
  videoContext?: {
    videoId: string;
    videoTitle?: string;
  };
  /** Guest mode for external reviewers — limited tools, typically no spatial markup */
  guestMode?: boolean;
  /** Guest reviewer identity (name/email) for unauthenticated reviewers */
  guestReviewer?: GuestReviewer;
  /**
   * Share token used to authorize guest GET/POST requests (e.g. from `/share/review/:token`).
   * Required when `guestMode` is enabled without an authenticated session.
   */
  shareToken?: string;
  /** Optional callback to toggle the dashboard sidebar (burger menu) */
  onToggleSidebar?: () => void;
  /**
   * When true, render with `absolute inset-0` so the viewer fills its parent
   * (e.g. dashboard <main>) instead of the full viewport. Used by the dedicated
   * /drive/review/[fileId] route so the dashboard sidebar can stay visible.
   */
  inline?: boolean;
}

type DrawingTool = "freehand" | "circle" | "rectangle" | "arrow" | "line" | null;

const COLORS = [
  "#ec4899",
  "#f59e0b",
  "#22c55e",
  "#f97316",
];

/** Build a 32×32 pencil cursor for drawing tools (freehand, shapes).
 *  Colored tip matches the active drawing colour. Hotspot at pencil tip (bottom-left). */
function buildToolCursor(color: string): string {
  const c = color.replace("#", "%23");
  const svg = [
    `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'>`,
    // White outline for contrast
    `<path d='M6 26l1.5-5.5L22 6l4 4L11.5 24.5z' fill='white' stroke='white' stroke-width='2.5' stroke-linejoin='round'/>`,
    // Pencil body — dark gray
    `<path d='M22 6l4 4L11.5 24.5 6 26l1.5-5.5z' fill='%231f2937' stroke='%231f2937' stroke-width='1' stroke-linejoin='round'/>`,
    // Pencil tip — active colour
    `<path d='M6 26l1.5-5.5 4 4z' fill='${c}'/>`,
    // Edit line detail
    `<line x1='9' y1='19' x2='21' y2='7' stroke='white' stroke-width='1' opacity='0.4'/>`,
    `</svg>`,
  ].join("");
  return `url("data:image/svg+xml,${svg}") 6 26, crosshair`;
}

/** Build a 32×32 precision crosshair cursor for region marking.
 *  Thin lines with colored center for accuracy. */
function buildRegionCursor(color: string): string {
  const c = color.replace("#", "%23");
  const svg = [
    `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'>`,
    // White halo
    `<line x1='16' y1='2' x2='16' y2='13' stroke='white' stroke-width='2.5' stroke-linecap='round'/>`,
    `<line x1='16' y1='19' x2='16' y2='30' stroke='white' stroke-width='2.5' stroke-linecap='round'/>`,
    `<line x1='2' y1='16' x2='13' y2='16' stroke='white' stroke-width='2.5' stroke-linecap='round'/>`,
    `<line x1='19' y1='16' x2='30' y2='16' stroke='white' stroke-width='2.5' stroke-linecap='round'/>`,
    // Dark crosshair
    `<line x1='16' y1='2' x2='16' y2='13' stroke='%231f2937' stroke-width='1.2' stroke-linecap='round'/>`,
    `<line x1='16' y1='19' x2='16' y2='30' stroke='%231f2937' stroke-width='1.2' stroke-linecap='round'/>`,
    `<line x1='2' y1='16' x2='13' y2='16' stroke='%231f2937' stroke-width='1.2' stroke-linecap='round'/>`,
    `<line x1='19' y1='16' x2='30' y2='16' stroke='%231f2937' stroke-width='1.2' stroke-linecap='round'/>`,
    // Centre dot
    `<circle cx='16' cy='16' r='3' fill='white'/>`,
    `<circle cx='16' cy='16' r='2' fill='${c}'/>`,
    `</svg>`,
  ].join("");
  return `url("data:image/svg+xml,${svg}") 16 16, crosshair`;
}

/** Build a 32×32 pin/teardrop cursor for point marking.
 *  White teardrop with dark border + inner dot — matches the canvas-drawn pin. */
function buildPinCursor(): string {
  const svg = [
    `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'>`,
    // Shadow
    `<path d='M16 3C10.48 3 6 7.48 6 13c0 8 10 16 10 16s10-8 10-16c0-5.52-4.48-10-10-10z' fill='rgba(0,0,0,0.12)' transform='translate(0,1)'/>`,
    // White fill
    `<path d='M16 3C10.48 3 6 7.48 6 13c0 8 10 16 10 16s10-8 10-16c0-5.52-4.48-10-10-10z' fill='white' stroke='%23111827' stroke-width='1.5'/>`,
    // Dark inner dot
    `<circle cx='16' cy='12' r='3' fill='%23111827'/>`,
    `</svg>`,
  ].join("");
  return `url("data:image/svg+xml,${svg}") 16 28, pointer`;
}

/** Which thread ⋮ menu is open — outside-dismiss is handled explicitly because FocusScope can block Radix defaults. */
type ReviewThreadMoreMenu =
  | { scope: "comment"; commentId: string }
  | { scope: "reply"; commentId: string; replyId: string };

/** Radix / shadow roots: `document.activeElement` can stop at the host; review shortcuts need the real focused field. */
function getDeepActiveElement(root: Document | ShadowRoot = document): Element | null {
  const a = root.activeElement;
  if (!a) return null;
  if (a.shadowRoot?.activeElement) {
    return getDeepActiveElement(a.shadowRoot);
  }
  return a;
}

/** True when the URL is our proxied `/attachments/:id/file` route (each video byte range hits Next.js + Nest). */
function isProxiedVideoAttachmentFileUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const u = url.trim();
  if (u.startsWith("blob:")) return false;
  let path: string;
  try {
    path = /^https?:\/\//i.test(u) ? new URL(u).pathname : u.split("?")[0].split("#")[0];
  } catch {
    path = u.split("?")[0].split("#")[0];
  }
  return /\/attachments\/[^/]+\/file$/.test(path);
}

export function ReviewViewer({
  file,
  projectId,
  onClose,
  viewOnly = false,
  onSaveToReview,
  channelId,
  messageId,
  videoContext,
  guestMode = false,
  guestReviewer,
  shareToken,
  onToggleSidebar,
  inline = false,
}: ReviewViewerProps) {
  const { toast } = useToast();
  const { viewers: presenceViewers } = useReviewPresence(file.id, projectId, {
    shareToken,
    // Drive-file presence route only; board attachments use video attachment IDs.
    enabled: !guestMode && !videoContext?.videoId,
  });
  const rawMimeFromFile = file.mimeType || file.mime_type;
  const fileMimeType = useMemo(() => {
    const m = (rawMimeFromFile || "").trim();
    if (m && m !== "application/octet-stream") return m;
    return inferMimeTypeFromFileName(file.name) || m || "";
  }, [rawMimeFromFile, file.name]);
  const voiceNotePlaybackAuth = useMemo(
    (): VoiceNotePlaybackAuth => ({
      projectId,
      fileId: file.id,
      guestMode,
      shareToken: shareToken ?? null,
    }),
    [projectId, file.id, guestMode, shareToken],
  );
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inlineCommentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const mainReviewCommentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const reviewShellRef = useRef<HTMLDivElement>(null);

  const seekBarRef = useRef<HTMLDivElement>(null);
  const [isSeeking, setIsSeeking] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [pinComment, setPinComment] = useState("");
  const [selectedTimestamp, setSelectedTimestamp] = useState<number | null>(null);
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [guestIdentity, setGuestIdentity] = useState<GuestReviewer | null>(guestReviewer ?? null);
  const [showGuestReviewerPrompt, setShowGuestReviewerPrompt] = useState(false);
  const [pendingGuestSubmit, setPendingGuestSubmit] = useState<((identity: GuestReviewer) => Promise<void>) | null>(null);
  const pendingGuestSubmitRef = useRef<((identity: GuestReviewer) => Promise<void>) | null>(null);

  const [isDrawing, setIsDrawing] = useState(false);
  const [drawingTool, setDrawingTool] = useState<DrawingTool>(null);
  const [drawingColor, setDrawingColor] = useState(COLORS[0]);
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [currentPath, setCurrentPath] = useState<{ x: number; y: number }[]>([]);
  const [annotations, setAnnotations] = useState<{
    type: string;
    color: string;
    strokeWidth: number;
    points: { x: number; y: number }[];
  }[]>([]);
  const [annotationHistory, setAnnotationHistory] = useState<typeof annotations[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  /** Bumped by ResizeObserver on the annotation canvas so drawing stays aligned after layout changes. */
  const [canvasLayoutTick, setCanvasLayoutTick] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  // Refs so the wheel handler (which can't re-attach on every render) always reads fresh values
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  useEffect(() => { zoomRef.current = zoom; }, [zoom]);
  useEffect(() => { panRef.current = pan; }, [pan]);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  /** Track pointer-down position to distinguish click from drag on video element. */
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
  const [interactionMode, setInteractionMode] = useState<"default" | "pan">("pan");
  const [fitMode, setFitMode] = useState<"fit" | "fill" | "actual">("fit");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const {
    isOpen: showAiChat,
    toggle: toggleAiChat,
    close: closeAiChat,
    pushLayoutAiPanelSuppression,
    popLayoutAiPanelSuppression,
  } = useAiPanel();

  // One Kloudie surface: hide dashboard floater + panel while this modal is open (members only).
  useEffect(() => {
    if (guestMode) return;
    pushLayoutAiPanelSuppression();
    return () => popLayoutAiPanelSuppression();
  }, [guestMode, pushLayoutAiPanelSuppression, popLayoutAiPanelSuppression]);

  const [volume, setVolume] = useState(1);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedComments, setSelectedComments] = useState<Set<string>>(new Set());
  const [viewingAnnotations, setViewingAnnotations] = useState<{
    type: string;
    color: string;
    points: { x: number; y: number }[];
  }[] | null>(null);

  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);
  const [mainVoice, setMainVoice] = useState<ReviewVoiceDraft>({ kind: "none" });
  const [replyVoice, setReplyVoice] = useState<ReviewVoiceDraft>({ kind: "none" });
  const [voiceUploadBusy, setVoiceUploadBusy] = useState(false);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const voiceRecordStartRef = useRef<number>(0);
  const voiceRecordingTargetRef = useRef<"main" | "reply" | null>(null);
  const [voiceRecordElapsed, setVoiceRecordElapsed] = useState(0);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  /** When true, MediaRecorder `onstop` must not promote chunks to preview (abort / switch recorder). */
  const suppressVoiceRecorderOnStopRef = useRef(false);
  const [editingComment, setEditingComment] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [submittingEdit, setSubmittingEdit] = useState(false);
  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set());
  const [threadMoreMenu, setThreadMoreMenu] = useState<ReviewThreadMoreMenu | null>(null);
  const threadMoreMenuTriggerShellRef = useRef<HTMLDivElement | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showDrawingTools, setShowDrawingTools] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [showSaveToDrive, setShowSaveToDrive] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [reviewShareToken, setReviewShareToken] = useState<string | null>(null);
  const [shareLinkCopied, setShareLinkCopied] = useState(false);
  const [pendingModeSwitch, setPendingModeSwitch] = useState<(() => void) | null>(null);
  const [savingReview, setSavingReview] = useState(false);

  const [isPlacingMarker, setIsPlacingMarker] = useState(false);
  const [markerMode, setMarkerMode] = useState<"click" | "region">("click");
  const [commentMarker, setCommentMarker] = useState<{ x: number; y: number; width?: number; height?: number } | null>(null);
  const [isDrawingRegion, setIsDrawingRegion] = useState(false);
  const [regionStart, setRegionStart] = useState<{ x: number; y: number } | null>(null);
  const [isDraggingMarker, setIsDraggingMarker] = useState(false);
  const [isResizingMarker, setIsResizingMarker] = useState(false);
  const [resizeHandle, setResizeHandle] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [markerCursor, setMarkerCursor] = useState<string | null>(null);

  // Mobile viewport detection
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    if (!threadMoreMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (t.closest('[role="menu"]')) return;
      if (threadMoreMenuTriggerShellRef.current?.contains(t)) return;
      setThreadMoreMenu(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [threadMoreMenu]);

  const fitPaddingClass = fitMode === "fill" ? "p-0" : "p-2 sm:p-3";
  const [videoLoadError, setVideoLoadError] = useState<string | null>(null);
  /** Direct signed storage URL for video-attachment review — avoids hundreds of proxied Range requests (Next→Nest→B2). */
  const [videoAttachmentDirectUrl, setVideoAttachmentDirectUrl] = useState<string | null>(null);

  // Frozen video frame for annotation — when set, we show this image instead of the live video
  const [frozenFrame, setFrozenFrame] = useState<string | null>(null);
  const [annotationTimestamp, setAnnotationTimestamp] = useState<number | null>(null);

  // True when any annotation tool is active (drawing, placing marker, or existing marker)
  const isAnnotationMode = !!(drawingTool || isPlacingMarker || commentMarker || frozenFrame || showDrawingTools);

  const [commentFilter, setCommentFilter] = useState<{
    annotations: boolean;
    pins: boolean;
    regions: boolean;
    completed: boolean;
    incomplete: boolean;
  }>({ annotations: false, pins: false, regions: false, completed: false, incomplete: false });
  const [commentSort, setCommentSort] = useState<'timecode' | 'oldest' | 'newest' | 'commenter' | 'completed'>('timecode');
  const [commentSearch, setCommentSearch] = useState('');
  const [showCommentSearch, setShowCommentSearch] = useState(false);
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [sortPopoverOpen, setSortPopoverOpen] = useState(false);
  const [toolbarMoreMenuOpen, setToolbarMoreMenuOpen] = useState(false);
  const filterPopoverTriggerRef = useRef<HTMLButtonElement | null>(null);
  const filterPopoverContentRef = useRef<HTMLDivElement | null>(null);
  const sortPopoverTriggerRef = useRef<HTMLButtonElement | null>(null);
  const sortPopoverContentRef = useRef<HTMLDivElement | null>(null);
  const toolbarMoreMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const toolbarMoreMenuContentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!filterPopoverOpen && !sortPopoverOpen && !toolbarMoreMenuOpen) return;

    const isWithinPopover = (target: EventTarget | null) => {
      if (!(target instanceof Node)) return false;
      return !!(
        filterPopoverTriggerRef.current?.contains(target) ||
        filterPopoverContentRef.current?.contains(target) ||
        sortPopoverTriggerRef.current?.contains(target) ||
        sortPopoverContentRef.current?.contains(target) ||
        toolbarMoreMenuTriggerRef.current?.contains(target) ||
        toolbarMoreMenuContentRef.current?.contains(target)
      );
    };

    // Fallback close handler for environments where nested pointer handlers
    // interfere with Radix outside-click detection.
    const onPointerDownCapture = (e: PointerEvent) => {
      if (!isWithinPopover(e.target)) {
        setFilterPopoverOpen(false);
        setSortPopoverOpen(false);
        setToolbarMoreMenuOpen(false);
      }
    };

    const onFocusInCapture = (e: FocusEvent) => {
      if (!isWithinPopover(e.target)) {
        setFilterPopoverOpen(false);
        setSortPopoverOpen(false);
        setToolbarMoreMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", onPointerDownCapture, true);
    document.addEventListener("focusin", onFocusInCapture, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDownCapture, true);
      document.removeEventListener("focusin", onFocusInCapture, true);
    };
  }, [filterPopoverOpen, sortPopoverOpen, toolbarMoreMenuOpen]);

  const lastEscapeRef = useRef<number>(0);
  const [showEscapeHint, setShowEscapeHint] = useState(false);
  const escapeHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isVideo = fileMimeType?.startsWith("video/");
  const isImage = fileMimeType?.startsWith("image/");
  const isPdf = fileMimeType === "application/pdf";
  const isAudio = fileMimeType?.startsWith("audio/");
  const isText = ["text/plain", "text/csv", "text/markdown"].includes(fileMimeType || "");
  const isOfficeDoc = [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
  ].includes(fileMimeType || "");

  const hasAnnotations = hasAnnotationSupport(fileMimeType);
  const hasTimestamps = hasTimestampSupport(fileMimeType);
  const hasSpatial = hasSpatialSupport(fileMimeType);

  const audioRef = useRef<HTMLAudioElement>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textLoading, setTextLoading] = useState(false);

  // Prefer any URL that already came with the file (e.g. Drive's `file_url` / `thumbnail_url`).
  // Never reuse a fetched Drive URL for a different `file.id` — that showed the previous file's
  // bytes (e.g. .tsx) after opening another card (e.g. .txt) without remounting ReviewViewer.
  const propMediaUrl =
    (file as any).url ||
    (file as any).file_url ||
    (file as any).thumbnail_url ||
    null;

  const [fetchedDriveMedia, setFetchedDriveMedia] = useState<{
    fileId: string;
    url: string;
  } | null>(null);

  useEffect(() => {
    // Video attachment IDs are not Drive file IDs; resolving via drive/files would return the wrong object.
    if (videoContext?.videoId) {
      setFetchedDriveMedia(null);
      return;
    }
    if (propMediaUrl || !projectId || !file.id) return;
    let cancelled = false;
    const targetFileId = file.id;
    const url = `/api/projects/${projectId}/drive/files/${file.id}?url=1`;
    (async () => {
      let token: string | null = null;
      try {
        const { getAccessToken } = await import("@/lib/utils/token");
        const { createClient } = await import("@/lib/supabase/client");
        token = getAccessToken();
        if (!token) {
          const supabase = createClient();
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) token = session.access_token;
        }
      } catch {
        // ignore
      }
      const headers: HeadersInit = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const r = await fetch(url, { credentials: "include", headers });
      if (cancelled) return;
      if (r.ok) {
        const data = await r.json();
        if (data?.file?.url) {
          setFetchedDriveMedia({ fileId: targetFileId, url: data.file.url });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file.id, projectId, propMediaUrl, videoContext?.videoId]);

  const displayUrl =
    propMediaUrl ||
    (fetchedDriveMedia?.fileId === file.id ? fetchedDriveMedia.url : null);

  useEffect(() => {
    if (!videoContext?.videoId || !isVideo || !displayUrl || !isProxiedVideoAttachmentFileUrl(displayUrl)) {
      setVideoAttachmentDirectUrl(null);
      return;
    }
    let cancelled = false;
    setVideoAttachmentDirectUrl(null);
    const path = `/api/projects/${projectId}/videos/${videoContext.videoId}/attachments/${file.id}/file-url`;
    void (async () => {
      try {
        const res = await apiFetch(path, { credentials: "include" });
        if (cancelled) return;
        if (!res.ok) return;
        const data = (await res.json()) as { url?: string };
        if (cancelled) return;
        if (data?.url && typeof data.url === "string") {
          setVideoAttachmentDirectUrl(data.url);
        }
      } catch {
        /* keep proxy displayUrl */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [videoContext?.videoId, isVideo, projectId, file.id, displayUrl]);

  /** Prefer signed direct storage URL (same as Drive ?url=1); fall back to prop/proxy while resolving. */
  const videoPlaybackUrl = videoAttachmentDirectUrl ?? displayUrl;

  useEffect(() => {
    setVideoLoadError(null);
    setVideoReady(false);
  }, [file.id, displayUrl]);

  // Guest identity is needed only when `guestMode` is enabled and the visitor can comment.
  useEffect(() => {
    if (!guestMode || viewOnly) {
      setShowGuestReviewerPrompt(false);
      setPendingGuestSubmit(null);
      pendingGuestSubmitRef.current = null;
      setGuestIdentity(guestReviewer ?? null);
      return;
    }

    // If we already have an authenticated guest identity from props, use it.
    if (guestReviewer) {
      setGuestIdentity(guestReviewer);
      setShowGuestReviewerPrompt(false);
      setPendingGuestSubmit(null);
      pendingGuestSubmitRef.current = null;
      return;
    }

    if (typeof window === "undefined") return;
    if (!shareToken) return;

    const storageKey = `kloud_guest_reviewer:${shareToken}:${file.id}`;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<GuestReviewer>;
      if (typeof parsed?.name === "string" && typeof parsed?.email === "string") {
        setGuestIdentity({ name: parsed.name, email: parsed.email });
      }
    } catch {
      // ignore
    }
  }, [guestMode, viewOnly, guestReviewer, shareToken, file.id]);

  // When the reviewed file changes, reset zoom/pan so each asset opens in a sensible fit view
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setFitMode("fit");
  }, [file.id, fileMimeType]);

  const localComments = viewOnly ? comments.filter(c => c.id.startsWith("local-")) : [];
  const hasVoiceDraft =
    mainVoice.kind !== "none" || replyVoice.kind !== "none";
  const hasUnsavedChanges =
    annotations.length > 0 ||
    newComment.trim().length > 0 ||
    localComments.length > 0 ||
    hasVoiceDraft;

  const getAuthHeaders = useCallback(async (): Promise<HeadersInit> => {
    const { getAccessToken } = await import("@/lib/utils/token");
    let token: string | null = getAccessToken();
    if (!token) {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) token = session.access_token;
    }
    const headers: HeadersInit = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }, []);

  const selectDrawingTool = (tool: DrawingTool) => {
    if (tool === null) {
      setDrawingTool(null);
    } else {
      if (isVideo) {
        freezeVideoFrame();
      } else {
        pauseMedia();
      }
      // Entering a drawing mode should always exit pan/drag mode.
      setInteractionMode("default");
      setIsPanning(false);
      setDrawingTool(drawingTool === tool ? null : tool);
      setShowDrawingTools(true);
    }
  };

  const closeDrawingTools = () => {
    setShowDrawingTools(false);
    setDrawingTool(null);
  };

  const hasExistingMarkup = annotations.length > 0 || !!commentMarker;

  const clearAllMarkup = () => {
    setAnnotations([]);
    setAnnotationHistory([]);
    setHistoryIndex(-1);
    closeDrawingTools();
    setCommentMarker(null);
    setIsPlacingMarker(false);
    setPinComment("");
    unfreezeVideo();
  };

  /** Pause video/audio if currently playing — used when entering any annotation mode. */
  const pauseMedia = useCallback(() => {
    const media = videoRef.current || audioRef.current;
    if (media && !media.paused) {
      media.pause();
      setIsPlaying(false);
    }
  }, []);

  /** Capture current video frame as image and freeze it for annotation. */
  const freezeVideoFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || !isVideo) return;
    video.pause();
    setIsPlaying(false);
    setAnnotationTimestamp(video.currentTime);
    try {
      const tmp = document.createElement("canvas");
      tmp.width = video.videoWidth;
      tmp.height = video.videoHeight;
      const ctx = tmp.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0);
        setFrozenFrame(tmp.toDataURL("image/png"));
      }
    } catch {
      // Cross-origin or other capture failure — fall back to annotating over video
    }
  }, [isVideo]);

  /** Unfreeze: go back to showing the live (paused) video. */
  const unfreezeVideo = useCallback(() => {
    setFrozenFrame(null);
    setAnnotationTimestamp(null);
  }, []);

  /** Wraps a mode-switch action: if there's existing markup, shows a confirmation first. */
  const guardModeSwitch = (action: () => void) => {
    // Deselect any viewed comments
    setSelectedComments(new Set());
    setViewingAnnotations(null);
    if (isVideo) {
      freezeVideoFrame();
    } else {
      pauseMedia();
    }
    if (hasExistingMarkup) {
      setPendingModeSwitch(() => action);
    } else {
      action();
    }
  };

  const confirmModeSwitch = () => {
    if (pendingModeSwitch) {
      clearAllMarkup();
      pendingModeSwitch();
      setPendingModeSwitch(null);
    }
  };

  const cancelModeSwitch = () => {
    setPendingModeSwitch(null);
  };

  const handleClose = () => {
    if (hasUnsavedChanges) {
      setShowDiscardDialog(true);
    } else {
      onClose();
    }
  };

  const handleCommentClick = (comment: ReviewComment, e?: ReactMouseEvent<HTMLElement>) => {
    if (e) {
      const path = e.nativeEvent.composedPath();
      const hitVoicePlayer = path.some(
        (node) =>
          node instanceof Element &&
          (node.hasAttribute("data-voice-note-controls") ||
            Boolean(node.closest("[data-voice-note-controls]"))),
      );
      if (hitVoicePlayer) return;
    }
    setSelectedComments(prev => {
      const next = new Set(prev);
      if (next.has(comment.id)) {
        next.delete(comment.id);
      } else {
        // Clear active editing state but preserve other selections' visual state
        if (drawingTool || isPlacingMarker || commentMarker) {
          closeDrawingTools();
          setCommentMarker(null);
          setIsPlacingMarker(false);
          setPinComment("");
        }
        next.add(comment.id);

        // Jump to timestamp only when selecting the first comment
        if (prev.size === 0 && comment.timestamp_seconds != null) {
          const media = videoRef.current || audioRef.current;
          if (media) {
            media.currentTime = comment.timestamp_seconds;
            setCurrentTime(comment.timestamp_seconds);
            media.pause();
            setIsPlaying(false);
            setSelectedTimestamp(comment.timestamp_seconds);
          }
        }
      }

      // Aggregate annotations from all selected & visible comments
      const allAnnotations = comments
        .filter(c => next.has(c.id) && c.annotations && c.annotations.length > 0)
        .flatMap(c => c.annotations!.map(a => ({
          type: a.type,
          color: a.color,
          points: a.points,
        })));
      setViewingAnnotations(allAnnotations.length > 0 ? allAnnotations : null);

      return next;
    });
  };

  const isMac = typeof window !== "undefined" && navigator.platform.includes("Mac");
  const modKey = isMac ? "⌘" : "Ctrl";

  const clampZoom = (value: number) => Math.min(5, Math.max(0.25, value));

  const setZoomClamped = (updater: (z: number) => number) => {
    setZoom((prev) => clampZoom(updater(prev)));
    setCommentMarker(null);
    setPinComment("");
  };

  const handleZoomIn = () => {
    setZoomClamped((z) => z * 1.5);
  };

  const handleZoomOut = () => {
    setZoomClamped((z) => z / 1.5);
  };

  const computeBaseZoom = (
    intrinsicWidth: number,
    intrinsicHeight: number,
    containerWidth: number,
    containerHeight: number,
    mode: "fit" | "fill" | "actual"
  ) => {
    if (!intrinsicWidth || !intrinsicHeight || !containerWidth || !containerHeight) return 1;
    if (mode === "actual") return 1;

    const scaleX = containerWidth / intrinsicWidth;
    const scaleY = containerHeight / intrinsicHeight;
    const base = mode === "fill" ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);

    return clampZoom(base);
  };

  const handleResetView = () => {
    setPan({ x: 0, y: 0 });
    setZoom(1);
  };

  const handlePanStart = (e: React.MouseEvent) => {
    // Explicit pan mode so users can intentionally switch between drawing and dragging
    if (interactionMode !== "pan") return;
    if (drawingTool || isPlacingMarker || commentMarker) return;
    // Don't start pan when interaction started on the draggable Kloudie button (they move independently)
    if (e.target instanceof HTMLElement && e.target.closest("[data-review-kloudie]")) return;
    setIsPanning(true);
    setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handlePanMove = (e: React.MouseEvent) => {
    if (!isPanning || drawingTool || isPlacingMarker) return;
    setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
  };

  const handlePanEnd = () => {
    setIsPanning(false);
  };

  // Wheel zoom: use non-passive listener so preventDefault() works.
  // Zoom towards cursor position for natural scroll/pinch behavior.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!isImage && !isVideo) return;
      const t = e.target;
      if (t instanceof Element) {
        if (
          t.closest(
            'textarea, input, select, [contenteditable="true"], [data-review-inline-comment], [data-review-comment-composer]'
          )
        ) {
          return;
        }
      }
      e.preventDefault();

      // Line-mode (mouse wheel): ~100 per notch.
      // Pixel-mode (trackpad): dampen slightly so pinch gestures stay controllable.
      let dy = e.deltaY;
      if (e.deltaMode === WheelEvent.DOM_DELTA_PIXEL) {
        dy *= 0.6;
      }
      const ZOOM_SENSITIVITY = 0.003;
      const factor = Math.exp(-dy * ZOOM_SENSITIVITY);

      const oldZ = zoomRef.current;
      const oldPan = panRef.current;
      const newZ = Math.min(5, Math.max(0.25, oldZ * factor));
      if (newZ === oldZ) return;
      const ratio = newZ / oldZ;

      // Zoom anchor at cursor position relative to container center
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left - rect.width / 2;
      const cy = e.clientY - rect.top - rect.height / 2;
      const newPanX = cx - ratio * (cx - oldPan.x);
      const newPanY = cy - ratio * (cy - oldPan.y);

      setPan({ x: newPanX, y: newPanY });
      setZoom(newZ);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [isImage, isVideo]);

  const clearCommentSelection = useCallback(() => {
    setSelectedComments(new Set());
    setViewingAnnotations(null);
    setSelectedTimestamp(null);
  }, []);

  const skipBackward = () => {
    const media = videoRef.current || audioRef.current;
    if (media) {
      media.currentTime = Math.max(0, media.currentTime - 5);
      setCurrentTime(media.currentTime);
      clearCommentSelection();
    }
  };

  const skipForward = () => {
    const media = videoRef.current || audioRef.current;
    if (media) {
      media.currentTime = Math.min(duration, media.currentTime + 5);
      setCurrentTime(media.currentTime);
      clearCommentSelection();
    }
  };

  const cyclePlaybackSpeed = () => {
    const speeds = [0.5, 1, 1.5, 2];
    const currentIndex = speeds.indexOf(playbackSpeed);
    const nextIndex = (currentIndex + 1) % speeds.length;
    setPlaybackSpeed(speeds[nextIndex]);
    const media = videoRef.current || audioRef.current;
    if (media) {
      media.playbackRate = speeds[nextIndex];
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const handleDownload = async () => {
    if (!displayUrl) return;
    try {
      const res = await fetch(displayUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(blobUrl);
    } catch {
      // Fallback: open in new tab
      window.open(displayUrl, "_blank");
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isUndoRedoHotkey =
        (e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y");

      const t = e.target;
      const isEditableTarget =
        t instanceof HTMLInputElement ||
        t instanceof HTMLTextAreaElement ||
        t instanceof HTMLSelectElement ||
        (t instanceof HTMLElement && t.isContentEditable);

      const ae =
        typeof document !== "undefined"
          ? getDeepActiveElement()
          : null;
      const focusInsideReviewComposer =
        ae instanceof HTMLElement && !!ae.closest("[data-review-comment-composer]");
      const focusInsideInlineComment =
        ae instanceof HTMLElement && !!ae.closest("[data-review-inline-comment]");

      // Let native undo/redo run in real text fields (not when focus is only on a toolbar button).
      if (isUndoRedoHotkey && isEditableTarget) return;

      if (
        (isEditableTarget || focusInsideReviewComposer || focusInsideInlineComment) &&
        !isUndoRedoHotkey
      )
        return;

      switch (e.key) {
        case " ":
          e.preventDefault();
          togglePlayPause();
          break;
        case "ArrowLeft":
          skipBackward();
          break;
        case "ArrowRight":
          skipForward();
          break;
        case "m":
          toggleMute();
          break;
        case "f":
          if (!e.ctrlKey && !e.metaKey) {
            if (hasAnnotations && !guestMode) selectDrawingTool("freehand");
            else toggleFullscreen();
          }
          break;
        case "c":
          if (!e.ctrlKey && !e.metaKey && hasAnnotations && !guestMode) {
            selectDrawingTool("circle");
          }
          break;
        case "r":
          if (!e.ctrlKey && !e.metaKey && hasAnnotations && !guestMode) {
            selectDrawingTool("rectangle");
          }
          break;
        case "a":
          if (!e.ctrlKey && !e.metaKey && hasAnnotations && !guestMode) {
            selectDrawingTool("arrow");
          }
          break;
        case "l":
          if (hasAnnotations && !guestMode) selectDrawingTool("line");
          break;
        case "Escape":
          if (showDiscardDialog) {
            setShowDiscardDialog(false);
          } else if (commentMarker) {
            // Clear the current marking but keep the tool selected
            setCommentMarker(null);
            setIsPlacingMarker(true);
            setPinComment("");
          } else if (annotations.length > 0) {
            // Clear annotations but keep the drawing tool selected
            setAnnotations([]);
            setAnnotationHistory([]);
            setHistoryIndex(-1);
          } else if (isPlacingMarker) {
            // Now deselect the tool
            setIsPlacingMarker(false);
            unfreezeVideo();
          } else if (showDrawingTools) {
            closeDrawingTools();
            unfreezeVideo();
          } else if (drawingTool) {
            setDrawingTool(null);
          } else if (frozenFrame) {
            unfreezeVideo();
          } else if (hasUnsavedChanges) {
            setShowDiscardDialog(true);
          } else {
            const now = Date.now();
            if (now - lastEscapeRef.current < 2000) {
              setShowEscapeHint(false);
              if (escapeHintTimerRef.current) clearTimeout(escapeHintTimerRef.current);
              onClose();
            } else {
              lastEscapeRef.current = now;
              setShowEscapeHint(true);
              if (escapeHintTimerRef.current) clearTimeout(escapeHintTimerRef.current);
              escapeHintTimerRef.current = setTimeout(() => setShowEscapeHint(false), 2000);
            }
          }
          break;
        case "z":
        case "Z":
          if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
            e.preventDefault();
            handleRedo();
          } else if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            handleUndo();
          }
          break;
        case "y":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            handleRedo();
          }
          break;
        case "+":
        case "=":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            handleZoomIn();
          }
          break;
        case "-":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            handleZoomOut();
          }
          break;
        case "0":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            handleResetView();
          }
          break;
        case "?":
          setShowShortcuts(true);
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasAnnotations, drawingTool, isPlaying, isMuted, historyIndex, annotationHistory]);

  useEffect(() => {
    return () => {
      if (escapeHintTimerRef.current) clearTimeout(escapeHintTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = "You have unsaved annotations. Are you sure you want to leave?";
        return e.returnValue;
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const enrichCommentsWithUsers = useCallback(async (reviews: ReviewComment[]): Promise<ReviewComment[]> => {
    // Collect all user_ids that need resolution (top-level and replies)
    const collectIds = (items: ReviewComment[]): string[] => {
      const ids: string[] = [];
      for (const item of items) {
        const uid = item.user_id || item.reviewer_id || item.reviewer?.user_id;
        if (uid && (!item.reviewer?.full_name || item.reviewer.full_name === "Unknown")) {
          ids.push(uid);
        }
        if (item.replies?.length) {
          ids.push(...collectIds(item.replies));
        }
      }
      return ids;
    };

    const userIds = [...new Set(collectIds(reviews))];
    if (userIds.length === 0) return reviews;

    try {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data: users } = await supabase
        .from("users")
        .select("id, full_name, email, avatar_url")
        .in("id", userIds);

      if (!users?.length) return reviews;

      const userMap = new Map(users.map((u: any) => [u.id, u]));

      const enrich = (items: ReviewComment[]): ReviewComment[] =>
        items.map((item) => {
          const uid = item.user_id || item.reviewer_id || item.reviewer?.user_id;
          const user = uid ? userMap.get(uid) : null;
          const guestName = item.guest_name?.trim();
          const guestEmail = item.guest_email?.trim();
          const fullName =
            guestName ||
            (item.reviewer?.full_name && item.reviewer.full_name !== "Unknown" ? item.reviewer.full_name : null) ||
            user?.full_name ||
            undefined;
          const email = guestEmail || item.reviewer?.email || user?.email || undefined;
          return {
            ...item,
            reviewer: {
              user_id: uid || item.reviewer?.user_id || "",
              full_name: fullName,
              email,
              avatar_url: item.reviewer?.avatar_url || user?.avatar_url || undefined,
            },
            replies: item.replies?.length ? enrich(item.replies) : item.replies,
          };
        });

      return enrich(reviews);
    } catch (err) {
      console.warn("Could not enrich reviewer data:", err);
      return reviews;
    }
  }, []);

  const nestReplies = useCallback((flat: ReviewComment[]): ReviewComment[] => {
    const map = new Map<string, ReviewComment>();
    const roots: ReviewComment[] = [];
    for (const item of flat) {
      map.set(item.id, { ...item, replies: item.replies || [] });
    }
    for (const item of map.values()) {
      if (item.parent_id && map.has(item.parent_id)) {
        map.get(item.parent_id)!.replies!.push(item);
      } else if (!item.parent_id) {
        roots.push(item);
      }
    }
    return roots;
  }, []);

  const reviewsListUrl = useMemo(() => {
    if (videoContext?.videoId) {
      return `/api/projects/${projectId}/videos/${videoContext.videoId}/attachments/${file.id}/reviews`;
    }
    if (guestMode) {
      return `/api/projects/${projectId}/drive/files/${file.id}/reviews/guest`;
    }
    return `/api/projects/${projectId}/drive/files/${file.id}/reviews`;
  }, [projectId, videoContext?.videoId, file.id, guestMode]);

  const reviewsSubmitUrl = useMemo(() => {
    if (videoContext?.videoId) {
      return `/api/projects/${projectId}/videos/${videoContext.videoId}/attachments/${file.id}/reviews`;
    }
    if (guestMode) {
      return `/api/projects/${projectId}/drive/files/${file.id}/reviews/guest`;
    }
    return `/api/projects/${projectId}/drive/files/${file.id}/reviews`;
  }, [projectId, videoContext?.videoId, file.id, guestMode]);

  const reviewItemUrl = useCallback(
    (reviewId: string) =>
      videoContext?.videoId
        ? `/api/projects/${projectId}/videos/${videoContext.videoId}/attachments/${file.id}/reviews/${reviewId}`
        : `/api/projects/${projectId}/drive/files/${file.id}/reviews/${reviewId}`,
    [projectId, videoContext?.videoId, file.id],
  );

  const reviewsVoiceUploadUrl = useMemo(() => {
    if (videoContext?.videoId) {
      return `/api/projects/${projectId}/videos/${videoContext.videoId}/attachments/${file.id}/reviews/voice`;
    }
    if (guestMode) {
      return `/api/projects/${projectId}/drive/files/${file.id}/reviews/guest/voice`;
    }
    return `/api/projects/${projectId}/drive/files/${file.id}/reviews/voice`;
  }, [projectId, videoContext?.videoId, file.id, guestMode]);

  const guestVoiceHeaders = useMemo(
    () =>
      guestMode && !videoContext?.videoId
        ? { "x-review-share-token": shareToken ?? "" }
        : undefined,
    [guestMode, videoContext?.videoId, shareToken],
  );

  const cleanupVoiceStream = useCallback(() => {
    const rec = voiceRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      suppressVoiceRecorderOnStopRef.current = true;
      try {
        rec.stop();
      } catch {
        suppressVoiceRecorderOnStopRef.current = false;
      }
    }
    voiceStreamRef.current?.getTracks().forEach((t) => t.stop());
    voiceStreamRef.current = null;
    voiceRecorderRef.current = null;
    voiceChunksRef.current = [];
    voiceRecordingTargetRef.current = null;
  }, []);

  useEffect(() => () => cleanupVoiceStream(), [cleanupVoiceStream]);

  const uploadVoiceBlobToServer = useCallback(
    async (blob: Blob, durationSec: number): Promise<UploadedVoiceMeta> => {
      const form = new FormData();
      form.append("file", blob, `voice.${extensionForVoiceBlob(blob)}`);
      form.append("duration_sec", String(Math.round(durationSec * 1000) / 1000));
      const headers = new Headers();
      if (guestVoiceHeaders?.["x-review-share-token"]) {
        headers.set("x-review-share-token", guestVoiceHeaders["x-review-share-token"]);
      }
      const res = await apiFetch(reviewsVoiceUploadUrl, {
        method: "POST",
        credentials: "include",
        headers,
        body: form,
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const msg =
          (errJson as { message?: string }).message || res.statusText || "Voice upload failed";
        throw new Error(msg);
      }
      const data = (await res.json()) as UploadedVoiceMeta & { voice_note_duration_sec?: number };
      const fromServer =
        data.voice_note_duration_sec != null &&
          Number.isFinite(Number(data.voice_note_duration_sec))
          ? Number(data.voice_note_duration_sec)
          : null;
      const roundedClient = Math.round(durationSec * 1000) / 1000;
      // Keep client-measured length when the origin omits it (multipart body quirks) or WebM has no meta.
      const voice_note_duration_sec =
        fromServer != null
          ? fromServer
          : Number.isFinite(roundedClient) && roundedClient >= 0
            ? roundedClient
            : null;
      return {
        voice_note_url: data.voice_note_url,
        voice_note_mime_type: data.voice_note_mime_type,
        voice_note_duration_sec,
      };
    },
    [reviewsVoiceUploadUrl, guestVoiceHeaders],
  );

  const startVoiceRecording = useCallback(
    async (target: "main" | "reply") => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        toast({ title: "Microphone not available", variant: "destructive" });
        return;
      }
      // Pause playback immediately so the review timeline matches the moment recording starts
      // (before awaiting the mic — avoids continued playback during permission prompts).
      const media = videoRef.current || audioRef.current;
      if (media && !media.paused) media.pause();
      cleanupVoiceStream();
      if (target === "main") {
        setMainVoice((p) => {
          if (p.kind === "preview") URL.revokeObjectURL(p.previewUrl);
          return { kind: "none" };
        });
      } else {
        setReplyVoice((p) => {
          if (p.kind === "preview") URL.revokeObjectURL(p.previewUrl);
          return { kind: "none" };
        });
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        voiceStreamRef.current = stream;
        const mime = pickAudioMimeTypeForRecorder();
        const options = mime ? { mimeType: mime } : undefined;
        const rec = new MediaRecorder(stream, options);
        voiceRecorderRef.current = rec;
        voiceChunksRef.current = [];
        voiceRecordStartRef.current = Date.now();
        voiceRecordingTargetRef.current = target;
        rec.ondataavailable = (e) => {
          if (e.data.size > 0) voiceChunksRef.current.push(e.data);
        };
        rec.onerror = () => {
          if (voiceTimerRef.current) { clearInterval(voiceTimerRef.current); voiceTimerRef.current = null; }
          toast({ title: "Recording error", variant: "destructive" });
          cleanupVoiceStream();
          if (target === "main") setMainVoice({ kind: "none" });
          else setReplyVoice({ kind: "none" });
        };
        rec.onstop = () => {
          if (suppressVoiceRecorderOnStopRef.current) {
            suppressVoiceRecorderOnStopRef.current = false;
            voiceStreamRef.current?.getTracks().forEach((x) => x.stop());
            voiceStreamRef.current = null;
            voiceRecorderRef.current = null;
            voiceChunksRef.current = [];
            voiceRecordingTargetRef.current = null;
            return;
          }
          const t = voiceRecordingTargetRef.current;
          const rawChunks = [...voiceChunksRef.current];
          voiceRecordingTargetRef.current = null;
          voiceStreamRef.current?.getTracks().forEach((x) => x.stop());
          voiceStreamRef.current = null;
          voiceRecorderRef.current = null;
          voiceChunksRef.current = [];
          const blobType = rec.mimeType || mime || "audio/webm";
          const blob = new Blob(rawChunks, { type: blobType });
          const durationSec = Math.max(0, (Date.now() - voiceRecordStartRef.current) / 1000);
          if (!blob.size || !t) return;
          const previewUrl = URL.createObjectURL(blob);
          const draft: ReviewVoiceDraft = { kind: "preview", blob, durationSec, previewUrl };
          if (t === "main") setMainVoice(draft);
          else setReplyVoice(draft);
        };
        rec.start();
        setVoiceRecordElapsed(0);
        voiceTimerRef.current = setInterval(() => {
          setVoiceRecordElapsed(Math.floor((Date.now() - voiceRecordStartRef.current) / 1000));
        }, 500);
        if (target === "main") setMainVoice({ kind: "recording" });
        else setReplyVoice({ kind: "recording" });
      } catch (e) {
        cleanupVoiceStream();
        const denied = e instanceof DOMException && e.name === "NotAllowedError";
        toast({
          title: denied ? "Microphone permission denied" : "Could not start recording",
          variant: "destructive",
        });
      }
    },
    [cleanupVoiceStream, toast],
  );

  const stopVoiceRecording = useCallback(() => {
    if (voiceTimerRef.current) { clearInterval(voiceTimerRef.current); voiceTimerRef.current = null; }
    const r = voiceRecorderRef.current;
    if (r && r.state !== "inactive") r.stop();
  }, []);

  const clearMainVoice = useCallback(() => {
    setMainVoice((prev) => {
      if (prev.kind === "preview") URL.revokeObjectURL(prev.previewUrl);
      return { kind: "none" };
    });
  }, []);

  const clearReplyVoice = useCallback(() => {
    setReplyVoice((prev) => {
      if (prev.kind === "preview") URL.revokeObjectURL(prev.previewUrl);
      return { kind: "none" };
    });
  }, []);

  const attachMainVoice = useCallback(async () => {
    if (mainVoice.kind !== "preview") return;
    setVoiceUploadBusy(true);
    try {
      const meta = await uploadVoiceBlobToServer(mainVoice.blob, mainVoice.durationSec);
      URL.revokeObjectURL(mainVoice.previewUrl);
      setMainVoice({ kind: "uploaded", meta });
    } catch (e) {
      const description = e instanceof Error ? e.message : "Voice upload failed";
      toast({ title: "Upload failed", description, variant: "destructive" });
    } finally {
      setVoiceUploadBusy(false);
    }
  }, [mainVoice, uploadVoiceBlobToServer, toast]);

  const attachReplyVoice = useCallback(async () => {
    if (replyVoice.kind !== "preview") return;
    setVoiceUploadBusy(true);
    try {
      const meta = await uploadVoiceBlobToServer(replyVoice.blob, replyVoice.durationSec);
      URL.revokeObjectURL(replyVoice.previewUrl);
      setReplyVoice({ kind: "uploaded", meta });
    } catch (e) {
      const description = e instanceof Error ? e.message : "Voice upload failed";
      toast({ title: "Upload failed", description, variant: "destructive" });
    } finally {
      setVoiceUploadBusy(false);
    }
  }, [replyVoice, uploadVoiceBlobToServer, toast]);

  const resolveMainVoiceMeta = useCallback(async (): Promise<UploadedVoiceMeta | null> => {
    if (mainVoice.kind === "uploaded") return mainVoice.meta;
    if (mainVoice.kind !== "preview") return null;
    try {
      setVoiceUploadBusy(true);
      const meta = await uploadVoiceBlobToServer(mainVoice.blob, mainVoice.durationSec);
      URL.revokeObjectURL(mainVoice.previewUrl);
      setMainVoice({ kind: "uploaded", meta });
      return meta;
    } catch (e) {
      const description = e instanceof Error ? e.message : "Voice upload failed";
      toast({ title: "Upload failed", description, variant: "destructive" });
      return null;
    } finally {
      setVoiceUploadBusy(false);
    }
  }, [mainVoice, uploadVoiceBlobToServer, toast]);

  const resolveReplyVoiceMeta = useCallback(async (): Promise<UploadedVoiceMeta | null> => {
    if (replyVoice.kind === "uploaded") return replyVoice.meta;
    if (replyVoice.kind !== "preview") return null;
    try {
      setVoiceUploadBusy(true);
      const meta = await uploadVoiceBlobToServer(replyVoice.blob, replyVoice.durationSec);
      URL.revokeObjectURL(replyVoice.previewUrl);
      setReplyVoice({ kind: "uploaded", meta });
      return meta;
    } catch (e) {
      const description = e instanceof Error ? e.message : "Voice upload failed";
      toast({ title: "Upload failed", description, variant: "destructive" });
      return null;
    } finally {
      setVoiceUploadBusy(false);
    }
  }, [replyVoice, uploadVoiceBlobToServer, toast]);

  const fetchReviews = useCallback(async () => {
    if (viewOnly) {
      setLoading(false);
      return;
    }
    try {
      const guestHeaders =
        guestMode && !videoContext?.videoId
          ? { "x-review-share-token": shareToken ?? "" }
          : undefined;
      const response = await apiFetch(
        reviewsListUrl,
        { method: "GET", credentials: "include", headers: guestHeaders }
      );
      if (response.ok) {
        const data = await response.json();
        const reviews = data.reviews || [];
        const nested = nestReplies(reviews);
        const enriched = await enrichCommentsWithUsers(nested);
        setComments(enriched);
      } else if (response.status === 404) {
        setComments([]);
      } else {
        console.warn("Error fetching reviews:", response.status, response.statusText);
        setComments([]);
      }
    } catch (error) {
      console.error("Error fetching reviews:", error);
      setComments([]);
    } finally {
      setLoading(false);
    }
  }, [reviewsListUrl, viewOnly, guestMode, shareToken, videoContext?.videoId, nestReplies, enrichCommentsWithUsers]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  // Load or auto-create review share token for inline link preview
  useEffect(() => {
    if (guestMode || viewOnly || videoContext?.videoId) return;
    (async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(`/api/projects/${projectId}/drive/files/${file.id}`, {
          credentials: "include",
          headers,
        });
        if (!res.ok) return;
        const { file: doc } = await res.json();

        if (doc?.share_token) {
          setReviewShareToken(doc.share_token);
          return;
        }

        // Auto-generate a share token so the link is always available
        const token = `rv-${file.id.slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        const patchHeaders = await getAuthHeaders();
        (patchHeaders as Record<string, string>)["Content-Type"] = "application/json";
        const patchRes = await fetch(`/api/projects/${projectId}/drive/files/${file.id}`, {
          method: "PATCH",
          credentials: "include",
          headers: patchHeaders,
          body: JSON.stringify({
            share_mode: "private",
            share_token: token,
          }),
        });
        if (patchRes.ok) {
          setReviewShareToken(token);
        }
      } catch {
        // non-critical, ignore
      }
    })();
  }, [projectId, file.id, guestMode, viewOnly, videoContext?.videoId, getAuthHeaders]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let rafId: number;
    const tick = () => {
      setCurrentTime(video.currentTime);
      rafId = requestAnimationFrame(tick);
    };

    const handleLoadedMetadata = () => setDuration(video.duration);
    const handlePlay = () => { setIsPlaying(true); rafId = requestAnimationFrame(tick); };
    const handlePause = () => { setIsPlaying(false); cancelAnimationFrame(rafId); setCurrentTime(video.currentTime); };

    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    if (!video.paused) { rafId = requestAnimationFrame(tick); }

    return () => {
      cancelAnimationFrame(rafId);
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    let rafId: number;
    const tick = () => {
      setCurrentTime(audio.currentTime);
      rafId = requestAnimationFrame(tick);
    };

    const handleLoadedMetadata = () => setDuration(audio.duration);
    const handlePlay = () => { setIsPlaying(true); rafId = requestAnimationFrame(tick); };
    const handlePause = () => { setIsPlaying(false); cancelAnimationFrame(rafId); setCurrentTime(audio.currentTime); };

    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    if (!audio.paused) { rafId = requestAnimationFrame(tick); }

    return () => {
      cancelAnimationFrame(rafId);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
    };
  }, [displayUrl]);

  useEffect(() => {
    if (!isText || !displayUrl) return;
    let cancelled = false;
    setTextLoading(true);
    (async () => {
      try {
        const res = await fetch(displayUrl);
        if (cancelled) return;
        const contentLength = res.headers.get("content-length");
        if (contentLength && parseInt(contentLength) > 1_000_000) {
          setTextContent("File too large to preview (> 1 MB)");
        } else {
          const text = await res.text();
          if (!cancelled) {
            if (text.length > 1_000_000) {
              setTextContent(text.slice(0, 1_000_000) + "\n\n... (truncated, file too large)");
            } else {
              setTextContent(text);
            }
          }
        }
      } catch {
        if (!cancelled) setTextContent("Failed to load file content");
      } finally {
        if (!cancelled) setTextLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isText, displayUrl]);

  const getCanvasCoordinates = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    };
  };

  const getResizeHandle = (coords: { x: number; y: number }): string | null => {
    if (!commentMarker || !commentMarker.width || !commentMarker.height) return null;
    const threshold = 3;
    const { x, y, width, height } = commentMarker;
    const corners: [string, number, number][] = [
      ["tl", x, y],
      ["tr", x + width, y],
      ["bl", x, y + height],
      ["br", x + width, y + height],
    ];
    for (const [handle, cx, cy] of corners) {
      if (Math.abs(coords.x - cx) < threshold && Math.abs(coords.y - cy) < threshold) {
        return handle;
      }
    }
    return null;
  };

  const isInsideMarker = (coords: { x: number; y: number }): boolean => {
    if (!commentMarker) return false;
    if (commentMarker.width && commentMarker.height) {
      return (
        coords.x >= commentMarker.x &&
        coords.x <= commentMarker.x + commentMarker.width &&
        coords.y >= commentMarker.y &&
        coords.y <= commentMarker.y + commentMarker.height
      );
    }
    const dx = coords.x - commentMarker.x;
    const dy = coords.y - commentMarker.y;
    return Math.sqrt(dx * dx + dy * dy) < 3;
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    // If we're purely in pan mode with no active tools or markers, let the
    // container handler receive the event so users can drag to reposition.
    if (
      interactionMode === "pan" &&
      !drawingTool &&
      !isPlacingMarker &&
      !commentMarker
    ) {
      return;
    }

    // For all annotation / marker interactions, keep the event local to the
    // canvas so we don't accidentally start a pan as well.
    e.stopPropagation();

    // If there's an existing marker, check for drag/resize first — even in placing mode
    if (commentMarker && !drawingTool) {
      const coords = getCanvasCoordinates(e);
      const handle = getResizeHandle(coords);
      if (handle) {
        setIsResizingMarker(true);
        setResizeHandle(handle);
        return;
      }
      if (isInsideMarker(coords)) {
        setIsDraggingMarker(true);
        setMarkerCursor("grabbing");
        setDragOffset({ x: coords.x - commentMarker.x, y: coords.y - commentMarker.y });
        return;
      }
    }

    if (isPlacingMarker) {
      const coords = getCanvasCoordinates(e);
      if (markerMode === "click") {
        setCommentMarker({ x: coords.x, y: coords.y });
        setPinComment("");
        // Mutually exclusive: clear annotations
        setAnnotations([]);
        setAnnotationHistory([]);
        setHistoryIndex(-1);
        closeDrawingTools();
      } else if (markerMode === "region") {
        setCommentMarker(null);
        setPinComment("");
        setIsDrawingRegion(true);
        setRegionStart(coords);
      }
      return;
    }

    // If no tool is active, treat a click as starting a new point marker so
    // users can always drop a pin comment anywhere on the canvas.
    if (!drawingTool && !commentMarker && hasAnnotations && !guestMode) {
      const coords = getCanvasCoordinates(e);
      setIsPlacingMarker(true);
      setMarkerMode("click");
      setCommentMarker({ x: coords.x, y: coords.y });
      setPinComment("");
      setAnnotations([]);
      setAnnotationHistory([]);
      setHistoryIndex(-1);
      closeDrawingTools();
      return;
    }

    if (!drawingTool) return;
    setIsDrawing(true);
    const coords = getCanvasCoordinates(e);
    setCurrentPath([coords]);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    if (isDraggingMarker && commentMarker) {
      const coords = getCanvasCoordinates(e);
      const newX = Math.max(0, Math.min(100 - (commentMarker.width || 0), coords.x - dragOffset.x));
      const newY = Math.max(0, Math.min(100 - (commentMarker.height || 0), coords.y - dragOffset.y));
      setCommentMarker({ ...commentMarker, x: newX, y: newY });
      return;
    }

    if (isResizingMarker && commentMarker && commentMarker.width != null && commentMarker.height != null && resizeHandle) {
      const coords = getCanvasCoordinates(e);
      const cx = Math.max(0, Math.min(100, coords.x));
      const cy = Math.max(0, Math.min(100, coords.y));

      let anchorX: number, anchorY: number;
      if (resizeHandle === "tl") { anchorX = commentMarker.x + commentMarker.width; anchorY = commentMarker.y + commentMarker.height; }
      else if (resizeHandle === "tr") { anchorX = commentMarker.x; anchorY = commentMarker.y + commentMarker.height; }
      else if (resizeHandle === "bl") { anchorX = commentMarker.x + commentMarker.width; anchorY = commentMarker.y; }
      else { anchorX = commentMarker.x; anchorY = commentMarker.y; }

      const newX = Math.min(cx, anchorX);
      const newY = Math.min(cy, anchorY);
      const newW = Math.abs(cx - anchorX);
      const newH = Math.abs(cy - anchorY);
      setCommentMarker({ x: newX, y: newY, width: newW, height: newH });
      return;
    }

    // Update cursor when hovering over a placed marker
    if (commentMarker && !drawingTool) {
      const coords = getCanvasCoordinates(e);
      const handle = getResizeHandle(coords);
      if (handle) {
        setMarkerCursor(handle === "tl" || handle === "br" ? "nwse-resize" : "nesw-resize");
      } else if (isInsideMarker(coords)) {
        setMarkerCursor(isDraggingMarker ? "grabbing" : "grab");
      } else {
        setMarkerCursor(null);
      }
    }


    if (isDrawingRegion && regionStart) {
      const coords = getCanvasCoordinates(e);
      const width = Math.abs(coords.x - regionStart.x);
      const height = Math.abs(coords.y - regionStart.y);
      const x = Math.min(coords.x, regionStart.x);
      const y = Math.min(coords.y, regionStart.y);
      // Only set the marker once the region has meaningful size (avoids rendering 0-size artifacts)
      if (width >= 1 && height >= 1) {
        setCommentMarker({ x, y, width, height });
      }
      return;
    }

    if (!isDrawing || !drawingTool) return;
    const coords = getCanvasCoordinates(e);
    setCurrentPath((prev) => [...prev, coords]);
  };

  const handleCanvasMouseUp = () => {
    if (isDraggingMarker || isResizingMarker) {
      setIsDraggingMarker(false);
      setIsResizingMarker(false);
      setResizeHandle(null);
      setMarkerCursor("grab");
      return;
    }

    if (isDrawingRegion) {
      setIsDrawingRegion(false);
      setRegionStart(null);
      // If the drawn region is too small (just a click), discard it
      if (!commentMarker || !commentMarker.width || !commentMarker.height ||
        (commentMarker.width < 1 && commentMarker.height < 1)) {
        setCommentMarker(null);
        // Stay in placing mode so user can try again
        return;
      }
      // Stay in placing mode so user can immediately redraw
      // Mutually exclusive: clear annotations
      setAnnotations([]);
      setAnnotationHistory([]);
      setHistoryIndex(-1);
      closeDrawingTools();
      return;
    }

    if (!isDrawing || !drawingTool || currentPath.length === 0) return;
    setIsDrawing(false);

    // Mutually exclusive: clear marker when drawing
    if (commentMarker) {
      setCommentMarker(null);
      setIsPlacingMarker(false);
    }

    {
      const newAnnotation = {
        type: drawingTool,
        color: drawingColor,
        strokeWidth: strokeWidth,
        points: currentPath,
      };
      const newAnnotations = [...annotations, newAnnotation];
      setAnnotations(newAnnotations);

      const newHistory = annotationHistory.slice(0, historyIndex + 1);
      newHistory.push(newAnnotations);
      setAnnotationHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);
    }
    setCurrentPath([]);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      setHistoryIndex(historyIndex - 1);
      setAnnotations(annotationHistory[historyIndex - 1]);
    } else if (historyIndex === 0) {
      setHistoryIndex(-1);
      setAnnotations([]);
    }
  };

  const handleRedo = () => {
    if (historyIndex < annotationHistory.length - 1) {
      setHistoryIndex(historyIndex + 1);
      setAnnotations(annotationHistory[historyIndex + 1]);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    // Match the canvas element's layout box — same as getCanvasCoordinates (getBoundingClientRect).
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (cw <= 0 || ch <= 0) return;

    canvas.width = cw * dpr;
    canvas.height = ch * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, cw, ch);

    const drawAnnotation = (ann: { type: string; color: string; strokeWidth?: number; points: { x: number; y: number }[] }) => {
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = ann.strokeWidth || 5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (ann.type === "freehand" && ann.points.length > 0) {
        ctx.beginPath();
        const startX = (ann.points[0].x / 100) * cw;
        const startY = (ann.points[0].y / 100) * ch;
        ctx.moveTo(startX, startY);
        ann.points.forEach((p) => {
          ctx.lineTo((p.x / 100) * cw, (p.y / 100) * ch);
        });
        ctx.stroke();
      } else if (ann.type === "circle" && ann.points.length >= 2) {
        const start = ann.points[0];
        const end = ann.points[ann.points.length - 1];
        const centerX = ((start.x + end.x) / 2 / 100) * cw;
        const centerY = ((start.y + end.y) / 2 / 100) * ch;
        const radiusX = (Math.abs(end.x - start.x) / 2 / 100) * cw;
        const radiusY = (Math.abs(end.y - start.y) / 2 / 100) * ch;
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, 2 * Math.PI);
        ctx.stroke();
      } else if (ann.type === "rectangle" && ann.points.length >= 2) {
        const start = ann.points[0];
        const end = ann.points[ann.points.length - 1];
        const x = (Math.min(start.x, end.x) / 100) * cw;
        const y = (Math.min(start.y, end.y) / 100) * ch;
        const w = (Math.abs(end.x - start.x) / 100) * cw;
        const h = (Math.abs(end.y - start.y) / 100) * ch;
        const r = Math.min(12, Math.min(Math.abs(w), Math.abs(h)) / 4);
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
        ctx.stroke();
      } else if (ann.type === "line" && ann.points.length >= 2) {
        const start = ann.points[0];
        const end = ann.points[ann.points.length - 1];
        ctx.beginPath();
        ctx.moveTo((start.x / 100) * cw, (start.y / 100) * ch);
        ctx.lineTo((end.x / 100) * cw, (end.y / 100) * ch);
        ctx.stroke();
      } else if (ann.type === "arrow" && ann.points.length >= 2) {
        const start = ann.points[0];
        const end = ann.points[ann.points.length - 1];
        const sx = (start.x / 100) * cw;
        const sy = (start.y / 100) * ch;
        const ex = (end.x / 100) * cw;
        const ey = (end.y / 100) * ch;

        const dx = ex - sx;
        const dy = ey - sy;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 2) return;

        const angle = Math.atan2(dy, dx);
        const perpX = Math.cos(angle + Math.PI / 2);
        const perpY = Math.sin(angle + Math.PI / 2);

        // Tapered shaft: starts at a point, widens toward head
        const tailWidth = Math.max(len * 0.005, 0.5);
        const neckWidth = Math.max(len * 0.06, 5);
        const headWidth = Math.max(len * 0.14, 14);
        const headLength = Math.max(len * 0.22, 18);

        const neckX = ex - headLength * Math.cos(angle);
        const neckY = ey - headLength * Math.sin(angle);

        ctx.fillStyle = ann.color;
        ctx.beginPath();
        // Tail point (nearly a point)
        ctx.moveTo(sx + perpX * tailWidth, sy + perpY * tailWidth);
        // Taper out to neck
        ctx.lineTo(neckX + perpX * neckWidth, neckY + perpY * neckWidth);
        // Head flare out
        ctx.lineTo(neckX + perpX * headWidth, neckY + perpY * headWidth);
        // Tip
        ctx.lineTo(ex, ey);
        // Head flare other side
        ctx.lineTo(neckX - perpX * headWidth, neckY - perpY * headWidth);
        // Taper back to neck
        ctx.lineTo(neckX - perpX * neckWidth, neckY - perpY * neckWidth);
        // Back to tail point
        ctx.lineTo(sx - perpX * tailWidth, sy - perpY * tailWidth);
        ctx.closePath();
        ctx.fill();
      }
    };

    if (viewingAnnotations && viewingAnnotations.length > 0) {
      viewingAnnotations.forEach(drawAnnotation);
    }

    annotations.forEach(drawAnnotation);

    if (isDrawing && currentPath.length > 0) {
      drawAnnotation({
        type: drawingTool || "freehand",
        color: drawingColor,
        strokeWidth: strokeWidth,
        points: currentPath,
      });
    }

    const drawPinMarker = (x: number, y: number, color: string, _shadowColor: string) => {
      ctx.save();
      const pinW = 24;
      const pinH = 32;
      // Pin tip is at (x, y), so offset upward
      ctx.translate(x, y);

      // Shadow
      ctx.shadowColor = "rgba(0,0,0,0.18)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;

      // Teardrop body — white fill with colored border
      ctx.beginPath();
      const r = pinW / 2;
      ctx.moveTo(0, 0); // tip
      ctx.bezierCurveTo(-r * 0.9, -pinH * 0.4, -r, -pinH * 0.65, -r, -pinH * 0.55);
      ctx.arc(0, -pinH * 0.55, r, Math.PI, 0, false);
      ctx.bezierCurveTo(r, -pinH * 0.65, r * 0.9, -pinH * 0.4, 0, 0);
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      // Colored border stroke on the teardrop
      ctx.shadowColor = "transparent";
      ctx.lineWidth = 2;
      ctx.strokeStyle = color;
      ctx.stroke();

      // Colored inner circle
      ctx.beginPath();
      ctx.arc(0, -pinH * 0.55, r * 0.35, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();

      ctx.restore();
    };

    const drawRegionMarker = (x: number, y: number, w: number, h: number, color: string, fillAlpha: number) => {
      ctx.save();

      // Filled region
      ctx.fillStyle = color.replace("1)", `${fillAlpha})`);
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fill();

      // Dashed border
      ctx.strokeStyle = color.replace("1)", "0.7)");
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.stroke();
      ctx.setLineDash([]);

      // Corner handles — draw as perfect circles
      const handleRadius = 5;
      const handleStrokeColor = color.replace("1)", "0.8)");
      for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
        ctx.save();
        ctx.setLineDash([]);
        ctx.lineWidth = 1.5;
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = handleStrokeColor;
        ctx.beginPath();
        ctx.arc(cx, cy, handleRadius, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    };

    if (commentMarker) {
      if (commentMarker.width && commentMarker.height) {
        const x = (commentMarker.x / 100) * cw;
        const y = (commentMarker.y / 100) * ch;
        const w = (commentMarker.width / 100) * cw;
        const h = (commentMarker.height / 100) * ch;
        drawRegionMarker(x, y, w, h, "rgba(59, 130, 246, 1)", 0.08);
      } else if (markerMode !== "region" && !isDrawingRegion) {
        const x = (commentMarker.x / 100) * cw;
        const y = (commentMarker.y / 100) * ch;
        drawPinMarker(x, y, "#111827", "");
      }
    }

    if (selectedComments.size > 0) {
      comments
        .filter(c => selectedComments.has(c.id) && c.position_x != null && c.position_y != null)
        .forEach(c => {
          const x = ((c.position_x || 0) / 100) * cw;
          const y = ((c.position_y || 0) / 100) * ch;

          if (c.marker_width && c.marker_height) {
            const w = (c.marker_width / 100) * cw;
            const h = (c.marker_height / 100) * ch;
            drawRegionMarker(x, y, w, h, "rgba(139, 92, 246, 1)", 0.1);
          } else {
            drawPinMarker(x, y, "#111827", "");
          }
        });
    }
  }, [
    annotations,
    currentPath,
    isDrawing,
    drawingTool,
    drawingColor,
    strokeWidth,
    viewingAnnotations,
    commentMarker,
    comments,
    selectedComments,
    markerMode,
    isDrawingRegion,
    canvasLayoutTick,
    zoom,
    pan,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || (!isImage && !isVideo) || !displayUrl) return;
    const ro = new ResizeObserver(() => {
      setCanvasLayoutTick((t) => t + 1);
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [isImage, isVideo, displayUrl]);

  useEffect(() => {
    if (!commentMarker) return;
    const showPinInline =
      !commentMarker.width && !commentMarker.height && !isDrawingRegion && markerMode !== "region";
    const showRegionInline = !!(commentMarker.width && commentMarker.height) && !isDrawingRegion;
    if (!showPinInline && !showRegionInline) return;

    let cancelled = false;
    const outer = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!cancelled) {
          inlineCommentTextareaRef.current?.focus({ preventScroll: true });
        }
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(outer);
    };
  }, [commentMarker, isDrawingRegion, markerMode]);

  const intentionalPlayRef = useRef(false);

  const togglePlayPause = () => {
    const media = videoRef.current || audioRef.current;
    if (!media) return;

    if (isPlaying) {
      media.pause();
    } else {
      // Playing cancels any active annotation and comment selection
      if (isAnnotationMode) {
        clearAllMarkup();
      }
      clearCommentSelection();
      intentionalPlayRef.current = true;
      media.play();
    }
  };

  const toggleMute = () => {
    const media = videoRef.current || audioRef.current;
    if (!media) return;
    media.muted = !media.muted;
    setIsMuted(!isMuted);
  };

  const seekToPosition = useCallback((clientX: number) => {
    const media = videoRef.current || audioRef.current;
    const bar = seekBarRef.current;
    if (!media || !bar) return;
    const rect = bar.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    media.currentTime = pos * duration;
    setCurrentTime(pos * duration);
    clearCommentSelection();
  }, [duration, clearCommentSelection]);

  const handleSeekMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsSeeking(true);
    seekToPosition(e.clientX);

    const handleMouseMove = (ev: MouseEvent) => seekToPosition(ev.clientX);
    const handleMouseUp = (ev: MouseEvent) => {
      seekToPosition(ev.clientX);
      setIsSeeking(false);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  }, [seekToPosition]);

  const jumpToTimestamp = (timestamp: number) => {
    const media = videoRef.current || audioRef.current;
    if (!media) return;
    if (isAnnotationMode) clearAllMarkup();
    media.currentTime = timestamp;
    setCurrentTime(timestamp);
    media.pause();
    setIsPlaying(false);
    setSelectedTimestamp(timestamp);
  };

  const handleAddComment = async (contentOverride?: string) => {
    const commentText = contentOverride ?? newComment;
    const mainVoiceSendable =
      mainVoice.kind === "uploaded" || mainVoice.kind === "preview";
    if (
      !commentText.trim() &&
      annotations.length === 0 &&
      !commentMarker &&
      !mainVoiceSendable
    ) {
      return;
    }
    if (viewOnly && mainVoice.kind !== "none") {
      toast({
        title: "Voice notes need a saved file",
        description: "Save to Drive first to post voice comments.",
        variant: "destructive",
      });
      return;
    }

    // Use the frozen annotation timestamp if set, otherwise live currentTime
    const ts = annotationTimestamp ?? currentTime;

    const submit = async (guest?: GuestReviewer) => {
      setSubmitting(true);
      try {
        if (viewOnly) {
          const localComment: ReviewComment = {
            id: `local-${Date.now()}`,
            content:
              commentText.trim() ||
              (annotations.length > 0
                ? "Added annotations"
                : commentMarker
                  ? (commentMarker.width && commentMarker.height)
                    ? "Marked region"
                    : "Marked location"
                  : ""),
            timestamp_seconds: hasTimestamps ? ts : undefined,
            position_x: commentMarker?.x,
            position_y: commentMarker?.y,
            marker_width: commentMarker?.width,
            marker_height: commentMarker?.height,
            resolved: false,
            created_at: new Date().toISOString(),
            annotations:
              annotations.length > 0
                ? annotations.map((a) => ({
                  id: `ann-${Date.now()}-${Math.random()}`,
                  type: a.type,
                  color: a.color,
                  stroke_width: 3,
                  points: a.points,
                }))
                : undefined,
          };
          setComments((prev) => [...prev, localComment]);
          setNewComment("");
          setPinComment("");
          clearMainVoice();
          setAnnotations([]);
          setAnnotationHistory([]);
          setHistoryIndex(-1);
          setDrawingTool(null);
          setShowDrawingTools(false);
          setCommentMarker(null);
          setIsPlacingMarker(false);
          unfreezeVideo();
          toast({
            title: "Annotation added",
            description:
              "Note: This is a preview only and won't be saved. Save the file to Drive first to persist reviews.",
          });
          return;
        }

        const isGuest = guestMode;
        let voiceMeta: UploadedVoiceMeta | null = null;
        if (mainVoice.kind === "uploaded") {
          voiceMeta = mainVoice.meta;
        } else if (mainVoice.kind === "preview") {
          voiceMeta = await resolveMainVoiceMeta();
        }
        if (!voiceMeta && mainVoice.kind === "recording") {
          setSubmitting(false);
          return;
        }

        const contentValue =
          commentText.trim() ||
          (annotations.length > 0
            ? "Added annotations"
            : commentMarker
              ? (commentMarker.width && commentMarker.height)
                ? "Marked region"
                : "Marked location"
              : "");
        if (!contentValue && !voiceMeta) {
          toast({
            title: "Error",
            description: "Please enter comment text, add a voice note, or add a marker.",
            variant: "destructive",
          });
          setSubmitting(false);
          return;
        }
        const response = await apiFetch(
          reviewsSubmitUrl,
          {
            method: "POST",
            credentials: "include",
            headers:
              isGuest && !videoContext?.videoId
                ? { "x-review-share-token": shareToken ?? "" }
                : undefined,
            body: JSON.stringify({
              ...(isGuest && guest ? { guest: { name: guest.name.trim(), email: guest.email.trim().toLowerCase() } } : {}),
              content: contentValue,
              timestamp_seconds: hasTimestamps ? ts : null,
              position_x: commentMarker?.x,
              position_y: commentMarker?.y,
              marker_width: commentMarker?.width,
              marker_height: commentMarker?.height,
              annotations:
                annotations.length > 0
                  ? annotations.map((a) => ({
                    type: a.type,
                    color: a.color,
                    strokeWidth: 3,
                    points: a.points,
                  }))
                  : undefined,
              ...(voiceMeta
                ? {
                  voice_note_url: voiceMeta.voice_note_url,
                  voice_note_mime_type: voiceMeta.voice_note_mime_type,
                  ...(voiceMeta.voice_note_duration_sec != null
                    ? { voice_note_duration_sec: voiceMeta.voice_note_duration_sec }
                    : {}),
                }
                : {}),
            }),
          }
        );

        if (!response.ok) {
          const errBody = await response.json().catch(() => ({}));
          const msg = (errBody as { message?: string }).message || response.statusText || "Failed to add comment";
          throw new Error(msg);
        }

        const data = await response.json();
        const [enrichedReview] = await enrichCommentsWithUsers([data.review]);
        setComments((prev) => [...prev, enrichedReview]);
        setNewComment("");
        setPinComment("");
        clearMainVoice();
        setAnnotations([]);
        setAnnotationHistory([]);
        setHistoryIndex(-1);
        // Clear the current marker for this comment but keep the active tool/mode
        // so users can smoothly add another annotation without re-selecting it.
        setCommentMarker(null);
        unfreezeVideo();

        toast({
          title: "Comment added",
          description: "Your review has been saved",
        });
      } catch (error) {
        console.error("Error adding comment:", error);
        const description = error instanceof Error ? error.message : "Failed to add comment";
        toast({
          title: "Error",
          description,
          variant: "destructive",
        });
      } finally {
        setSubmitting(false);
      }
    };

    if (guestMode && !viewOnly) {
      const hasValidGuest =
        guestIdentity &&
        typeof guestIdentity.name === "string" &&
        guestIdentity.name.trim() !== "" &&
        typeof guestIdentity.email === "string" &&
        guestIdentity.email.trim() !== "" &&
        guestIdentity.email.includes("@");
      if (!hasValidGuest) {
        const callback = async (identity: GuestReviewer) => {
          await submit(identity);
        };
        setPendingGuestSubmit(callback);
        pendingGuestSubmitRef.current = callback;
        setShowGuestReviewerPrompt(true);
        return;
      }
      await submit(guestIdentity);
      return;
    }

    await submit();
  };

  const handleToggleResolve = async (commentId: string) => {
    const comment = comments.find((c) => c.id === commentId);
    if (!comment) return;
    const newResolved = !comment.resolved;

    setComments((prev) =>
      prev.map((c) => (c.id === commentId ? { ...c, resolved: newResolved } : c))
    );
    try {
      const response = await apiFetch(
        reviewItemUrl(commentId),
        {
          method: "PATCH",
          credentials: "include",
          body: JSON.stringify({ resolved: newResolved }),
        }
      );
      if (!response.ok) throw new Error("Failed to update");
      toast({ title: newResolved ? "Comment resolved" : "Comment reopened" });
    } catch (error) {
      console.error("Error updating comment:", error);
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, resolved: !newResolved } : c))
      );
      toast({ title: "Error", description: "Failed to update comment", variant: "destructive" });
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    const prevComments = comments;
    setComments((prev) => prev.filter((c) => c.id !== commentId));
    try {
      const response = await apiFetch(
        reviewItemUrl(commentId),
        { method: "DELETE", credentials: "include" }
      );
      if (!response.ok) throw new Error("Failed to delete");
      toast({ title: "Comment deleted" });
    } catch (error) {
      console.error("Error deleting comment:", error);
      setComments(prevComments);
      toast({ title: "Error", description: "Failed to delete comment", variant: "destructive" });
    }
  };

  const startEditComment = (comment: ReviewComment) => {
    if (comment.voice_note_url) {
      toast({
        title: "Voice notes can’t be edited",
        description: "Delete the comment and add a new one, or post a text reply.",
      });
      return;
    }
    setEditingComment(comment.id);
    setEditContent(comment.content);
  };

  const cancelEditComment = () => {
    setEditingComment(null);
    setEditContent("");
  };

  const handleEditComment = async (commentId: string) => {
    if (!editContent.trim()) return;

    const prevComments = comments;
    setComments((prev) =>
      prev.map((c) => (c.id === commentId ? { ...c, content: editContent.trim() } : c))
    );
    setEditingComment(null);
    setSubmittingEdit(true);

    try {
      const response = await apiFetch(
        reviewItemUrl(commentId),
        {
          method: "PATCH",
          credentials: "include",
          body: JSON.stringify({ content: editContent.trim() }),
        }
      );
      if (!response.ok) throw new Error("Failed to edit");
      toast({ title: "Comment updated" });
    } catch (error) {
      console.error("Error editing comment:", error);
      setComments(prevComments);
      toast({ title: "Error", description: "Failed to update comment", variant: "destructive" });
    } finally {
      setSubmittingEdit(false);
      setEditContent("");
    }
  };

  const handleReply = async (parentId: string) => {
    const replyVoiceSendable =
      replyVoice.kind === "uploaded" || replyVoice.kind === "preview";
    if (!replyContent.trim() && !replyVoiceSendable) return;

    const submitReply = async (guest?: GuestReviewer) => {
      setSubmittingReply(true);
      try {
        const isGuest = guestMode;
        let voiceMeta: UploadedVoiceMeta | null = null;
        if (replyVoice.kind === "uploaded") {
          voiceMeta = replyVoice.meta;
        } else if (replyVoice.kind === "preview") {
          voiceMeta = await resolveReplyVoiceMeta();
        }
        if (!voiceMeta && replyVoice.kind === "recording") {
          setSubmittingReply(false);
          return;
        }
        const replyText = replyContent.trim();
        if (!replyText && !voiceMeta) {
          setSubmittingReply(false);
          return;
        }
        const response = await apiFetch(
          reviewsSubmitUrl,
          {
            method: "POST",
            credentials: "include",
            headers:
              isGuest && !videoContext?.videoId
                ? { "x-review-share-token": shareToken ?? "" }
                : undefined,
            body: JSON.stringify({
              ...(isGuest && guest
                ? { guest: { name: guest.name.trim(), email: guest.email.trim().toLowerCase() } }
                : {}),
              content: replyText,
              parent_id: parentId,
              ...(voiceMeta
                ? {
                  voice_note_url: voiceMeta.voice_note_url,
                  voice_note_mime_type: voiceMeta.voice_note_mime_type,
                  ...(voiceMeta.voice_note_duration_sec != null
                    ? { voice_note_duration_sec: voiceMeta.voice_note_duration_sec }
                    : {}),
                }
                : {}),
            }),
          }
        );

        if (!response.ok) {
          const errBody = await response.json().catch(() => ({}));
          const msg = (errBody as { message?: string }).message || response.statusText || "Failed to add reply";
          throw new Error(msg);
        }

        const data = await response.json();
        const [enrichedReply] = await enrichCommentsWithUsers([data.review]);

        setComments((prev) =>
          prev.map((c) => {
            if (c.id === parentId) {
              return {
                ...c,
                replies: [...(c.replies || []), enrichedReply],
              };
            }
            return c;
          })
        );

        setReplyContent("");
        clearReplyVoice();
        setReplyingTo(null);

        setExpandedComments((prev) => new Set([...prev, parentId]));

        toast({
          title: "Reply added",
          description: "Your reply has been posted",
        });
      } catch (error) {
        console.error("Error adding reply:", error);
        const description = error instanceof Error ? error.message : "Failed to add reply";
        toast({
          title: "Error",
          description,
          variant: "destructive",
        });
      } finally {
        setSubmittingReply(false);
      }
    };

    if (guestMode && !viewOnly) {
      const hasValidGuest =
        guestIdentity &&
        typeof guestIdentity.name === "string" &&
        guestIdentity.name.trim() !== "" &&
        typeof guestIdentity.email === "string" &&
        guestIdentity.email.trim() !== "" &&
        guestIdentity.email.includes("@");
      if (!hasValidGuest) {
        const callback = async (identity: GuestReviewer) => {
          await submitReply(identity);
        };
        setPendingGuestSubmit(callback);
        pendingGuestSubmitRef.current = callback;
        setShowGuestReviewerPrompt(true);
        return;
      }
      await submitReply(guestIdentity);
      return;
    }

    await submitReply();
  };

  const handleGuestReviewerSubmit = async (reviewer: GuestReviewer) => {
    const name = typeof reviewer.name === "string" ? reviewer.name.trim() : "";
    const email = typeof reviewer.email === "string" ? reviewer.email.trim().toLowerCase() : "";
    if (!name || !email || !email.includes("@")) {
      toast({
        title: "Error",
        description: "Please enter your name and a valid email.",
        variant: "destructive",
      });
      return;
    }
    const validReviewer: GuestReviewer = { name, email };

    if (typeof window !== "undefined" && shareToken) {
      const storageKey = `kloud_guest_reviewer:${shareToken}:${file.id}`;
      try {
        localStorage.setItem(storageKey, JSON.stringify(validReviewer));
      } catch {
        // ignore storage failures
      }
    }

    setGuestIdentity(validReviewer);
    setShowGuestReviewerPrompt(false);

    const action = pendingGuestSubmitRef.current;
    setPendingGuestSubmit(null);
    pendingGuestSubmitRef.current = null;
    if (typeof action === "function") {
      await action(validReviewer);
    }
  };

  const [editingReply, setEditingReply] = useState<string | null>(null);
  const [editReplyContent, setEditReplyContent] = useState("");
  const [submittingEditReply, setSubmittingEditReply] = useState(false);

  const startEditReply = (reply: ReviewComment) => {
    if (reply.voice_note_url) {
      toast({
        title: "Voice notes can’t be edited",
        description: "Delete the reply and add a new one.",
      });
      return;
    }
    setEditingReply(reply.id);
    setEditReplyContent(reply.content);
  };

  const cancelEditReply = () => {
    setEditingReply(null);
    setEditReplyContent("");
  };

  const handleEditReply = async (parentId: string, replyId: string) => {
    if (!editReplyContent.trim()) return;

    const prevComments = comments;
    setComments((prev) =>
      prev.map((c) =>
        c.id === parentId
          ? { ...c, replies: c.replies?.map((r) => (r.id === replyId ? { ...r, content: editReplyContent.trim() } : r)) }
          : c
      )
    );
    setEditingReply(null);
    setSubmittingEditReply(true);

    try {
      const response = await apiFetch(
        reviewItemUrl(replyId),
        {
          method: "PATCH",
          credentials: "include",
          body: JSON.stringify({ content: editReplyContent.trim() }),
        }
      );
      if (!response.ok) throw new Error("Failed to edit");
      toast({ title: "Reply updated" });
    } catch (error) {
      console.error("Error editing reply:", error);
      setComments(prevComments);
      toast({ title: "Error", description: "Failed to update reply", variant: "destructive" });
    } finally {
      setSubmittingEditReply(false);
      setEditReplyContent("");
    }
  };

  const handleDeleteReply = async (parentId: string, replyId: string) => {
    const prevComments = comments;
    setComments((prev) =>
      prev.map((c) =>
        c.id === parentId
          ? { ...c, replies: c.replies?.filter((r) => r.id !== replyId) }
          : c
      )
    );
    try {
      const response = await apiFetch(
        reviewItemUrl(replyId),
        { method: "DELETE", credentials: "include" }
      );
      if (!response.ok) throw new Error("Failed to delete");
      toast({ title: "Reply deleted" });
    } catch (error) {
      console.error("Error deleting reply:", error);
      setComments(prevComments);
      toast({ title: "Error", description: "Failed to delete reply", variant: "destructive" });
    }
  };

  const toggleCommentExpanded = (commentId: string) => {
    setExpandedComments((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) {
        next.delete(commentId);
      } else {
        next.add(commentId);
      }
      return next;
    });
  };

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    }
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const getReviewerName = (comment: ReviewComment) => {
    return (
      comment.reviewer?.full_name ||
      comment.reviewer?.email?.split("@")[0] ||
      (comment.guest_name && comment.guest_name.trim()) ||
      (comment.guest_email && comment.guest_email.split("@")[0]) ||
      "Unknown"
    );
  };

  const getReviewerInitial = (comment: ReviewComment) => {
    const name = getReviewerName(comment);
    return name.charAt(0).toUpperCase();
  };

  const handleCopyComments = () => {
    const text = filteredComments
      .map((c, i) => {
        const time = c.timestamp_seconds != null ? ` [${formatTime(c.timestamp_seconds)}]` : '';
        const status = c.resolved ? ' (Resolved)' : '';
        return `#${i + 1} ${getReviewerName(c)}${time}${status}\n${c.content}`;
      })
      .join('\n\n');
    navigator.clipboard.writeText(text);
    toast({ title: "Comments copied to clipboard" });
  };

  const handlePasteComment = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setNewComment(prev => prev + text);
    } catch {
      toast({ title: "Unable to read clipboard", variant: "destructive" });
    }
  };

  const handleExportComments = () => {
    const rows = [['#', 'Author', 'Timecode', 'Content', 'Status', 'Date']];
    filteredComments.forEach((c, i) => {
      rows.push([
        String(i + 1),
        getReviewerName(c),
        c.timestamp_seconds != null ? formatTime(c.timestamp_seconds) : '',
        `"${c.content.replace(/"/g, '""')}"`,
        c.resolved ? 'Resolved' : 'Open',
        new Date(c.created_at).toLocaleString(),
      ]);
    });
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${file.name.replace(/\.[^.]+$/, '')}-comments.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Comments exported as CSV" });
  };

  const hasActiveFilters = commentFilter.annotations || commentFilter.pins || commentFilter.regions || commentFilter.completed || commentFilter.incomplete;

  const filteredComments = useMemo(() => {
    let result = [...comments];

    // Search filter
    if (commentSearch.trim()) {
      const q = commentSearch.toLowerCase();
      result = result.filter(c =>
        c.content.toLowerCase().includes(q) ||
        getReviewerName(c).toLowerCase().includes(q)
      );
    }

    // Checkbox filters
    if (commentFilter.annotations) {
      result = result.filter(c => c.annotations && c.annotations.length > 0);
    }
    if (commentFilter.pins) {
      result = result.filter(c => c.position_x != null && c.position_y != null && (!c.marker_width || !c.marker_height));
    }
    if (commentFilter.regions) {
      result = result.filter(c => c.position_x != null && c.position_y != null && c.marker_width && c.marker_height);
    }
    if (commentFilter.completed && !commentFilter.incomplete) {
      result = result.filter(c => c.resolved);
    }
    if (commentFilter.incomplete && !commentFilter.completed) {
      result = result.filter(c => !c.resolved);
    }

    // Sort
    switch (commentSort) {
      case 'oldest':
        result.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        break;
      case 'newest':
        result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        break;
      case 'commenter':
        result.sort((a, b) => getReviewerName(a).localeCompare(getReviewerName(b)));
        break;
      case 'completed':
        result.sort((a, b) => (a.resolved === b.resolved ? 0 : a.resolved ? -1 : 1));
        break;
      case 'timecode':
      default:
        result.sort((a, b) => (a.timestamp_seconds ?? 0) - (b.timestamp_seconds ?? 0));
        break;
    }

    return result;
  }, [comments, commentSearch, commentFilter, commentSort]);

  // Never leave the main composer stuck non-interactive: submitting only gates Send, not typing.
  useLayoutEffect(() => {
    setSubmitting(false);
  }, [file.id]);

  // Radix Dialog uses aria-hidden or `inert` on body children outside DialogContent. Portaled ReviewViewer
  // is a sibling, so the subtree can be marked inert — clicks paint but never focus inputs. Strip blockers
  // on our host chain and watch for Radix re-applying them.
  useLayoutEffect(() => {
    const stripStack = () => {
      let el: HTMLElement | null = reviewShellRef.current;
      while (el && el !== document.body) {
        el.removeAttribute("aria-hidden");
        el.removeAttribute("data-aria-hidden");
        el.removeAttribute("inert");
        el.removeAttribute("data-inert-ed");
        el = el.parentElement;
      }
    };
    stripStack();
    const t = window.setTimeout(stripStack, 0);
    const r = requestAnimationFrame(stripStack);

    const shell = reviewShellRef.current;
    const observers: MutationObserver[] = [];
    if (shell && typeof MutationObserver !== "undefined") {
      let node: HTMLElement | null = shell;
      while (node && node !== document.body) {
        const obs = new MutationObserver(() => {
          stripStack();
        });
        obs.observe(node, {
          attributes: true,
          attributeFilter: ["inert", "aria-hidden", "data-aria-hidden", "data-inert-ed"],
        });
        observers.push(obs);
        node = node.parentElement;
      }
    }

    return () => {
      window.clearTimeout(t);
      cancelAnimationFrame(r);
      observers.forEach((o) => o.disconnect());
    };
  }, [file.id]);

  return (
    <TooltipProvider delayDuration={300}>
      {/*
        Nested FocusScope pauses the parent modal's trapped scope (e.g. VideoDetailModal Dialog).
        ReviewViewer is often portaled to document.body, outside DialogContent, so without this
        Radix would immediately refocus the card and the comment textarea could never hold focus.
      */}
      <FocusScope asChild onMountAutoFocus={(e: Event) => e.preventDefault()}>
        <div
          ref={reviewShellRef}
          className={cn(
            "z-100 flex bg-white",
            // `inline` mode is used by the dedicated /drive/review/[fileId]
            // route so the dashboard sidebar stays togglable. Modal usage
            // (board cards, attachments) keeps the full-viewport overlay.
            inline ? "absolute inset-0" : "fixed inset-0",
            isMobile ? "p-0" : "p-2 sm:p-3",
          )}
        >
          {/* Escape hint */}
          {showEscapeHint && (
            <div className="absolute top-6 left-1/2 -translate-x-1/2 z-110 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex items-center gap-2 rounded-lg bg-gray-900 px-3.5 py-2 text-sm text-white shadow-lg">
                <kbd className="rounded bg-white/20 px-1.5 py-0.5 text-xs font-medium">Esc</kbd>
                Press again to close
              </div>
            </div>
          )}
          {/* Main content card */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-[#E4E7EB] bg-white shadow-2xl ring-1 ring-black/6">
            <div className="flex items-center justify-between border-b border-[#E4E7EB] bg-white px-4 py-3 sm:px-5">
              <div className="flex items-center gap-3 min-w-0">
                {onToggleSidebar && (
                  <button
                    type="button"
                    onClick={onToggleSidebar}
                    className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-gray-100 transition-colors shrink-0"
                    title="Toggle sidebar"
                  >
                    <Menu className="h-4 w-4 text-gray-500" />
                  </button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleClose}
                  className={cn(
                    "shrink-0",
                    hasUnsavedChanges
                      ? "text-red-500 hover:text-red-600 hover:bg-red-50"
                      : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                  )}
                >
                  <X className="h-5 w-5" />
                </Button>
                <div className="shrink-0">
                  <h2 className={cn("text-sm font-semibold truncate text-gray-900", isMobile ? "max-w-[150px]" : "max-w-[300px]")}>{file.name}</h2>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    {getReviewLabel(fileMimeType)}
                    {zoom !== 1 && ` · ${Math.round(zoom * 100)}%`}
                  </p>
                </div>

                {/* Presence indicators */}
                {presenceViewers.length > 0 && (
                  <>
                    <div className="h-5 w-px bg-gray-200 shrink-0" />
                    <div className="flex items-center -space-x-2 shrink-0">
                      {presenceViewers.slice(0, 5).map((v) => (
                        <Tooltip key={v.user_id}>
                          <TooltipTrigger asChild>
                            <div>
                              <Avatar className="h-7 w-7 border-2 border-white">
                                <AvatarImage src={v.avatar_url} />
                                <AvatarFallback className="bg-gray-200 text-[9px] font-medium text-gray-600">
                                  {v.full_name?.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() || "?"}
                                </AvatarFallback>
                              </Avatar>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>{v.full_name}</TooltipContent>
                        </Tooltip>
                      ))}
                      {presenceViewers.length > 5 && (
                        <div className="h-7 w-7 rounded-full bg-gray-100 border-2 border-white flex items-center justify-center text-[10px] font-medium text-gray-600">
                          +{presenceViewers.length - 5}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Share review — link preview + copy + settings (hidden on mobile; N/A for board attachments) */}
                {!guestMode && !viewOnly && !isMobile && !videoContext?.videoId && (
                  <>
                    <div className="h-5 w-px bg-gray-200 shrink-0" />
                    <div className="flex items-center h-8 rounded-lg border border-[#E4E7EB] overflow-hidden shrink-0">
                      {/* Link preview */}
                      <div className="flex items-center gap-1.5 px-2.5 h-full min-w-0 max-w-[300px]">
                        <Link2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                        {reviewShareToken ? (
                          <span className="text-xs text-gray-500 truncate">
                            {typeof window !== "undefined" ? `${window.location.host}/share/review/${reviewShareToken}` : ""}
                          </span>
                        ) : (
                          <span className="h-3 w-32 rounded bg-gray-100 animate-pulse" />
                        )}
                      </div>
                      <div className="w-px h-4 bg-[#E4E7EB]" />
                      {/* Copy button */}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            onClick={() => {
                              if (!reviewShareToken) return;
                              const url = `${window.location.origin}/share/review/${reviewShareToken}`;
                              navigator.clipboard.writeText(url);
                              setShareLinkCopied(true);
                              setTimeout(() => setShareLinkCopied(false), 2000);
                            }}
                            disabled={!reviewShareToken}
                            className="flex items-center justify-center w-8 h-full hover:bg-gray-50 transition-colors disabled:opacity-40"
                          >
                            {shareLinkCopied ? (
                              <Check className="h-3.5 w-3.5 text-green-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5 text-gray-400" />
                            )}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Copy link</TooltipContent>
                      </Tooltip>
                      <div className="w-px h-4 bg-[#E4E7EB]" />
                      {/* Share settings */}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            onClick={() => setShowShareModal(true)}
                            className="flex items-center justify-center w-8 h-full hover:bg-gray-50 transition-colors"
                          >
                            <UserPlus className="h-3.5 w-3.5 text-gray-500" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Share settings</TooltipContent>
                      </Tooltip>
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={handleDownload}
                      className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Download</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={toggleFullscreen}
                      className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                    >
                      {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                      className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                    >
                      <MessageSquare className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{sidebarCollapsed ? "Show Comments" : "Hide Comments"}</TooltipContent>
                </Tooltip>

                {viewOnly && hasUnsavedChanges && (
                  <Button
                    onClick={() => setShowSaveToDrive(true)}
                    size="sm"
                    variant="outline"
                    className="gap-2 border-[#E4E7EB] text-gray-900 hover:bg-gray-100"
                  >
                    <Check className="h-4 w-4" />
                    Save Review
                  </Button>
                )}

                <Dialog open={showDiscardDialog} onOpenChange={setShowDiscardDialog}>
                  <DialogContent className="max-w-md">
                    <DialogHeader>
                      <DialogTitle>
                        {viewOnly ? "Save your review?" : "Discard unsaved changes?"}
                      </DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-muted-foreground py-2">
                      You have{" "}
                      {[
                        annotations.length > 0
                          ? `${annotations.length} annotation${annotations.length !== 1 ? "s" : ""}`
                          : null,
                        newComment.trim() ? "a comment draft" : null,
                        mainVoice.kind !== "none" ? "a voice note draft" : null,
                      ]
                        .filter(Boolean)
                        .join(", ") || "unsaved changes"}
                      {viewOnly
                        ? ". Save to Drive to keep your review and share it with your team."
                        : " that will be lost."}
                    </p>
                    <div className="flex justify-end gap-2 pt-2">
                      <Button
                        variant="destructive"
                        onClick={() => {
                          setShowDiscardDialog(false);
                          setAnnotations([]);
                          setNewComment("");
                          clearMainVoice();
                          setAnnotationHistory([]);
                          setHistoryIndex(-1);
                          onClose();
                        }}
                      >
                        Discard
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setShowDiscardDialog(false)}
                      >
                        Continue editing
                      </Button>
                      {viewOnly && (
                        <Button
                          onClick={() => {
                            setShowDiscardDialog(false);
                            setShowSaveToDrive(true);
                          }}
                        >
                          Save to Drive
                        </Button>
                      )}
                    </div>
                  </DialogContent>
                </Dialog>

                {/* Mode switch confirmation modal */}
                <AlertDialog open={!!pendingModeSwitch} onOpenChange={(open) => { if (!open) cancelModeSwitch(); }}>
                  <AlertDialogContent className="max-w-sm">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Discard current markup?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Switching tools will discard your unsaved annotations. This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel onClick={cancelModeSwitch}>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        className="bg-red-600 text-white hover:bg-red-700"
                        onClick={confirmModeSwitch}
                      >
                        Discard
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>

            <div className="flex flex-1 min-h-0 min-w-0">
              {/* Canvas below sidebar in stacking order: transform creates a context that can steal hits. */}
              <div className="relative z-0 isolate min-w-0 flex flex-1 flex-col">
                <div
                  ref={containerRef}
                  className={cn(
                    "relative flex-1 overflow-hidden bg-white",
                    interactionMode === "pan" && !drawingTool && !isPlacingMarker && !commentMarker && "cursor-grab",
                    isPanning && "cursor-grabbing"
                  )}
                  onMouseDown={handlePanStart}
                  onMouseMove={handlePanMove}
                  onMouseUp={handlePanEnd}
                  onMouseLeave={handlePanEnd}
                >
                  <div
                    className={cn(
                      "absolute inset-0 flex min-h-0 min-w-0 items-center justify-center overflow-hidden",
                      fitPaddingClass
                    )}
                  >
                    <div
                      className={cn(
                        "relative flex h-full w-full min-h-0 min-w-0 max-h-full max-w-full items-center justify-center overflow-hidden",
                        !isPanning && "transition-transform duration-100"
                      )}
                      style={{
                        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                        transformOrigin: "center center",
                      }}
                    >
                      {(!displayUrl && !isText) && (
                        <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
                          <div className="flex flex-col items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-gray-200 animate-pulse" />
                            <span className="text-sm text-gray-400">Loading asset...</span>
                          </div>
                        </div>
                      )}
                      {isVideo && displayUrl && videoPlaybackUrl && (
                        <div className="relative flex h-full w-full min-h-0 min-w-0 items-center justify-center overflow-hidden">
                          {/* Skeleton overlay while video loads */}
                          {!videoReady && !videoLoadError && (
                            <div className="absolute inset-0 z-10 flex items-center justify-center bg-gray-100">
                              <div className="flex flex-col items-center gap-3">
                                <div className="h-12 w-12 rounded-full bg-gray-200 flex items-center justify-center">
                                  <Play className="h-5 w-5 text-gray-400 ml-0.5" />
                                </div>
                                <span className="text-sm text-gray-400">Loading video...</span>
                              </div>
                            </div>
                          )}
                          {/* Video — fill bounded box so object-* scales inside viewport (max-h/w on flex + intrinsic size used to overflow). */}
                          <video
                            ref={videoRef}
                            src={`${videoPlaybackUrl}#t=0.001`}
                            playsInline
                            preload="metadata"
                            className={cn(
                              "rounded-md shadow-lg ring-1 ring-black/5",
                              fitMode === "fill"
                                ? "h-full w-full min-h-0 min-w-0 object-cover"
                                : fitMode === "actual"
                                  ? "max-h-full max-w-full w-auto h-auto object-contain"
                                  : "max-h-full max-w-full w-auto h-auto object-contain",
                              isAnnotationMode && "pointer-events-none",
                              !videoReady && "invisible"
                            )}
                            onLoadedMetadata={(e) => {
                              setVideoLoadError(null);
                              setVideoReady(true);
                              const video = e.currentTarget;
                              if (!video.videoWidth || !video.videoHeight) return;
                              // CSS max-h-full/max-w-full object-contain handles initial fit.
                              // Zoom starts at 1 (= "fit to screen"); user can zoom from there.
                              setPan({ x: 0, y: 0 });
                              setZoom(1);
                            }}
                            onError={() => {
                              setVideoLoadError(
                                "This file could not be played here. Your browser may not support the codec, or the file failed to load. Try downloading it, or use an H.264/AAC MP4 for web playback.",
                              );
                            }}
                            onPointerDown={(e) => { pointerDownPos.current = { x: e.clientX, y: e.clientY }; }}
                            onClick={(e) => {
                              if (isAnnotationMode) return;
                              const down = pointerDownPos.current;
                              if (down) {
                                const dx = e.clientX - down.x;
                                const dy = e.clientY - down.y;
                                if (dx * dx + dy * dy > 25) return; // dragged > 5px — skip toggle
                              }
                              togglePlayPause();
                            }}
                            onPlay={() => {
                              // Safety: prevent video from playing during annotation mode
                              // (unless play was intentionally triggered via the play button)
                              if (intentionalPlayRef.current) {
                                intentionalPlayRef.current = false;
                                return;
                              }
                              if (isAnnotationMode && videoRef.current) {
                                videoRef.current.pause();
                              }
                            }}
                          />
                          {/* Frozen frame overlays the paused video when annotating */}
                          {frozenFrame && (
                            <div className="absolute inset-0 z-5 pointer-events-none flex items-center justify-center">
                              <img
                                src={frozenFrame}
                                alt="Video frame"
                                className={cn(
                                  "select-none rounded-md",
                                  fitMode === "fill"
                                    ? "h-full w-full min-h-0 min-w-0 object-cover"
                                    : fitMode === "actual"
                                      ? "max-h-full max-w-full w-auto h-auto object-contain"
                                      : "max-h-full max-w-full w-auto h-auto object-contain"
                                )}
                                draggable={false}
                              />
                            </div>
                          )}
                          {/* Click-blocking overlay when annotation tools are active but canvas has pointer-events-none */}
                          {isAnnotationMode && (
                            <div className="absolute inset-0 z-6" />
                          )}
                          {/* Annotation canvas — always rendered, pointer-events toggled by tool state */}
                          {(
                            <canvas
                              ref={canvasRef}
                              className="absolute inset-0 z-10 h-full w-full"
                              style={{
                                cursor: drawingTool
                                  ? buildToolCursor(drawingColor)
                                  : markerCursor
                                    ? markerCursor
                                    : isPlacingMarker && markerMode === "click"
                                      ? buildPinCursor()
                                      : isPlacingMarker && markerMode === "region"
                                        ? buildRegionCursor(drawingColor)
                                        : undefined,
                                pointerEvents: interactionMode === "pan" && !drawingTool && !isPlacingMarker && !commentMarker ? "none" : undefined,
                              }}
                              draggable={false}
                              onDragStart={(e) => e.preventDefault()}
                              onMouseDown={handleCanvasMouseDown}
                              onMouseMove={handleCanvasMouseMove}
                              onMouseUp={handleCanvasMouseUp}
                              onMouseLeave={handleCanvasMouseUp}
                            />
                          )}
                          {/* Inline pin comment popup for video */}
                          {commentMarker && !commentMarker.width && !commentMarker.height && !isDrawingRegion && markerMode !== "region" && (() => {
                            const flipH = commentMarker.x > 70;
                            const flipV = commentMarker.y > 75;
                            return (
                              <div
                                className="absolute z-20 pointer-events-auto origin-top-left"
                                style={{
                                  left: `${commentMarker.x}%`,
                                  top: `${commentMarker.y}%`,
                                  transform: `scale(${1 / zoom})`,
                                }}
                              >
                                {/* Comment input card (canvas draws the map pin) */}
                                <div
                                  data-review-inline-comment
                                  className="absolute w-[280px] bg-white rounded-xl shadow-[0_8px_30px_-4px_rgba(0,0,0,0.15),0_0_0_1px_rgba(0,0,0,0.06)] overflow-hidden"
                                  style={{
                                    ...(flipH ? { right: 4, left: "auto" } : { left: 20 }),
                                    ...(flipV ? { bottom: 4, top: "auto" } : { top: 4 }),
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  onMouseDown={(e) => e.stopPropagation()}
                                >
                                  <div className="px-3.5 pt-3 pb-1.5 flex items-center gap-2">
                                    <MapPin className="h-3.5 w-3.5 text-gray-400" />
                                    <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wide">Pin comment</span>
                                  </div>
                                  <div className="px-3.5 pb-2">
                                    <Textarea
                                      ref={inlineCommentTextareaRef}
                                      placeholder="Write a comment..."
                                      value={pinComment}
                                      onChange={(e) => setPinComment(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                          e.preventDefault();
                                          handleAddComment(pinComment);
                                        }
                                        if (e.key === "Escape") {
                                          e.stopPropagation();
                                          setCommentMarker(null);
                                          setPinComment("");
                                          setIsPlacingMarker(false);
                                        }
                                      }}
                                      autoFocus
                                      rows={3}
                                      className="w-full max-h-32 resize-none overflow-y-auto border-none shadow-none bg-transparent text-[13px] text-gray-900 placeholder:text-gray-400 p-0 focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0 min-h-0 leading-relaxed"
                                    />
                                  </div>
                                  <div className="px-3 py-2.5 border-t border-[#E4E7EB] bg-gray-50/50 flex items-center justify-end gap-2">
                                    <button
                                      className="h-7 px-2.5 text-[12px] font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
                                      onClick={() => {
                                        setCommentMarker(null);
                                        setPinComment("");
                                        setIsPlacingMarker(false);
                                      }}
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      className="h-7 px-3 flex items-center gap-1.5 rounded-md bg-gray-900 hover:bg-gray-800 text-white text-[12px] font-medium transition-colors disabled:opacity-40"
                                      onClick={() => handleAddComment(pinComment)}
                                      disabled={submitting}
                                    >
                                      {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                                      Send
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                          {/* Region marker overlay + comment box for video */}
                          {commentMarker && !!commentMarker.width && !!commentMarker.height && !isDrawingRegion && (() => {
                            const regionRight = commentMarker.x + commentMarker.width;
                            const regionBottom = commentMarker.y + commentMarker.height;
                            const flipH = regionRight > 70;
                            const flipV = regionBottom > 75;
                            return (
                              <div
                                className="absolute z-20 pointer-events-auto"
                                style={{
                                  left: flipH ? `${commentMarker.x}%` : `${regionRight}%`,
                                  top: flipV ? `${commentMarker.y}%` : `${commentMarker.y}%`,
                                  transform: `scale(${1 / zoom})`,
                                }}
                              >
                                <div
                                  data-review-inline-comment
                                  className="absolute w-[280px] bg-white rounded-xl shadow-[0_8px_30px_-4px_rgba(0,0,0,0.15),0_0_0_1px_rgba(0,0,0,0.06)] overflow-hidden"
                                  style={{
                                    ...(flipH ? { right: 4, left: "auto" } : { left: 8 }),
                                    ...(flipV ? { bottom: 4, top: "auto" } : { top: 4 }),
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  onMouseDown={(e) => e.stopPropagation()}
                                >
                                  <div className="px-3.5 pt-3 pb-1.5 flex items-center gap-2">
                                    <Square className="h-3.5 w-3.5 text-gray-400" />
                                    <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wide">Region comment</span>
                                  </div>
                                  <div className="px-3.5 pb-2">
                                    <Textarea
                                      ref={inlineCommentTextareaRef}
                                      placeholder="Write a comment..."
                                      value={pinComment}
                                      onChange={(e) => setPinComment(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                          e.preventDefault();
                                          handleAddComment(pinComment);
                                        }
                                        if (e.key === "Escape") {
                                          e.stopPropagation();
                                          setCommentMarker(null);
                                          setPinComment("");
                                          setIsPlacingMarker(false);
                                        }
                                      }}
                                      autoFocus
                                      rows={3}
                                      className="w-full max-h-32 resize-none overflow-y-auto border-none shadow-none bg-transparent text-[13px] text-gray-900 placeholder:text-gray-400 p-0 focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0 min-h-0 leading-relaxed"
                                    />
                                  </div>
                                  <div className="px-3 py-2.5 border-t border-[#E4E7EB] bg-gray-50/50 flex items-center justify-end gap-2">
                                    <button
                                      className="h-7 px-2.5 text-[12px] font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
                                      onClick={() => {
                                        setCommentMarker(null);
                                        setPinComment("");
                                        setIsPlacingMarker(false);
                                      }}
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      className="h-7 px-3 flex items-center gap-1.5 rounded-md bg-gray-900 hover:bg-gray-800 text-white text-[12px] font-medium transition-colors disabled:opacity-40"
                                      onClick={() => handleAddComment(pinComment)}
                                      disabled={submitting}
                                    >
                                      {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                                      Send
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                          {videoLoadError && (
                            <div className="pointer-events-auto absolute inset-0 z-[28] flex flex-col items-center justify-center gap-4 rounded-md bg-white/95 p-6 text-center shadow-inner ring-1 ring-gray-200 backdrop-blur-sm">
                              <p className="max-w-sm text-sm text-gray-900">{videoLoadError}</p>
                              <Button size="sm" className="gap-2" onClick={handleDownload}>
                                <Download className="h-4 w-4" />
                                Download
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                      {isImage && displayUrl && (
                        <>
                          {/* Frame canvas: padded container gives extra space around the image for general/frame comments. */}
                          <div
                            className={cn(
                              "relative bg-white/90 rounded-2xl shadow-2xl",
                              fitMode === "fill" ? "p-0 overflow-hidden" : fitPaddingClass
                            )}
                          >
                            <img
                              ref={imageRef}
                              src={displayUrl}
                              alt={file.name}
                              className={cn(
                                "select-none",
                                fitMode === "fill"
                                  ? "h-full w-full object-cover"
                                  : "max-h-full max-w-full object-contain"
                              )}
                              draggable={false}
                              onLoad={() => {
                                // CSS max-h-full/max-w-full object-contain handles initial fit.
                                // Zoom starts at 1 (= "fit to screen"); user can zoom from there.
                                setPan({ x: 0, y: 0 });
                                setZoom(1);
                              }}
                            />
                            {(
                              <canvas
                                ref={canvasRef}
                                className="absolute inset-0 h-full w-full"
                                style={{
                                  cursor: drawingTool
                                    ? buildToolCursor(drawingColor)
                                    : markerCursor
                                      ? markerCursor
                                      : isPlacingMarker && markerMode === "click"
                                        ? buildPinCursor()
                                        : isPlacingMarker && markerMode === "region"
                                          ? buildRegionCursor(drawingColor)
                                          : undefined,
                                  pointerEvents: interactionMode === "pan" && !drawingTool && !isPlacingMarker && !commentMarker ? "none" : undefined,
                                }}
                                draggable={false}
                                onDragStart={(e) => e.preventDefault()}
                                onMouseDown={handleCanvasMouseDown}
                                onMouseMove={handleCanvasMouseMove}
                                onMouseUp={handleCanvasMouseUp}
                                onMouseLeave={handleCanvasMouseUp}
                              />
                            )}
                          </div>
                          {/* Inline pin comment popup */}
                          {commentMarker && !commentMarker.width && !commentMarker.height && !isDrawingRegion && markerMode !== "region" && (() => {
                            const flipH = commentMarker.x > 70;
                            const flipV = commentMarker.y > 75;
                            return (
                              <div
                                className="absolute z-20 pointer-events-auto origin-top-left"
                                style={{
                                  left: `${commentMarker.x}%`,
                                  top: `${commentMarker.y}%`,
                                  transform: `scale(${1 / zoom})`,
                                }}
                              >
                                {/* Comment input card (canvas draws the map pin) */}
                                <div
                                  data-review-inline-comment
                                  className="absolute w-[280px] bg-white rounded-xl shadow-[0_8px_30px_-4px_rgba(0,0,0,0.15),0_0_0_1px_rgba(0,0,0,0.06)] overflow-hidden"
                                  style={{
                                    ...(flipH ? { right: 4, left: "auto" } : { left: 20 }),
                                    ...(flipV ? { bottom: 4, top: "auto" } : { top: 4 }),
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  onMouseDown={(e) => e.stopPropagation()}
                                >
                                  <div className="px-3.5 pt-3 pb-1.5 flex items-center gap-2">
                                    <MapPin className="h-3.5 w-3.5 text-gray-400" />
                                    <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wide">Pin comment</span>
                                  </div>
                                  <div className="px-3.5 pb-2">
                                    <Textarea
                                      ref={inlineCommentTextareaRef}
                                      placeholder="Write a comment..."
                                      value={pinComment}
                                      onChange={(e) => setPinComment(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                          e.preventDefault();
                                          handleAddComment(pinComment);
                                        }
                                        if (e.key === "Escape") {
                                          e.stopPropagation();
                                          setCommentMarker(null);
                                          setPinComment("");
                                          setIsPlacingMarker(false);
                                        }
                                      }}
                                      autoFocus
                                      rows={3}
                                      className="w-full max-h-32 resize-none overflow-y-auto border-none shadow-none bg-transparent text-[13px] text-gray-900 placeholder:text-gray-400 p-0 focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0 min-h-0 leading-relaxed"
                                    />
                                  </div>
                                  <div className="px-3 py-2.5 border-t border-[#E4E7EB] bg-gray-50/50 flex items-center justify-end gap-2">
                                    <button
                                      className="h-7 px-2.5 text-[12px] font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
                                      onClick={() => {
                                        setCommentMarker(null);
                                        setPinComment("");
                                        setIsPlacingMarker(false);
                                      }}
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      className="h-7 px-3 flex items-center gap-1.5 rounded-md bg-gray-900 hover:bg-gray-800 text-white text-[12px] font-medium transition-colors disabled:opacity-40"
                                      onClick={() => handleAddComment(pinComment)}
                                      disabled={submitting}
                                    >
                                      {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                                      Send
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                          {/* Region marker overlay + comment box for image */}
                          {commentMarker && !!commentMarker.width && !!commentMarker.height && !isDrawingRegion && (() => {
                            const regionRight = commentMarker.x + commentMarker.width;
                            const regionBottom = commentMarker.y + commentMarker.height;
                            const flipH = regionRight > 70;
                            const flipV = regionBottom > 75;
                            return (
                              <div
                                className="absolute z-20 pointer-events-auto"
                                style={{
                                  left: flipH ? `${commentMarker.x}%` : `${regionRight}%`,
                                  top: flipV ? `${commentMarker.y}%` : `${commentMarker.y}%`,
                                  transform: `scale(${1 / zoom})`,
                                }}
                              >
                                <div
                                  data-review-inline-comment
                                  className="absolute w-[280px] bg-white rounded-xl shadow-[0_8px_30px_-4px_rgba(0,0,0,0.15),0_0_0_1px_rgba(0,0,0,0.06)] overflow-hidden"
                                  style={{
                                    ...(flipH ? { right: 4, left: "auto" } : { left: 8 }),
                                    ...(flipV ? { bottom: 4, top: "auto" } : { top: 4 }),
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  onMouseDown={(e) => e.stopPropagation()}
                                >
                                  <div className="px-3.5 pt-3 pb-1.5 flex items-center gap-2">
                                    <Square className="h-3.5 w-3.5 text-gray-400" />
                                    <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wide">Region comment</span>
                                  </div>
                                  <div className="px-3.5 pb-2">
                                    <Textarea
                                      ref={inlineCommentTextareaRef}
                                      placeholder="Write a comment..."
                                      value={pinComment}
                                      onChange={(e) => setPinComment(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                          e.preventDefault();
                                          handleAddComment(pinComment);
                                        }
                                        if (e.key === "Escape") {
                                          e.stopPropagation();
                                          setCommentMarker(null);
                                          setPinComment("");
                                          setIsPlacingMarker(false);
                                        }
                                      }}
                                      autoFocus
                                      rows={3}
                                      className="w-full max-h-32 resize-none overflow-y-auto border-none shadow-none bg-transparent text-[13px] text-gray-900 placeholder:text-gray-400 p-0 focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0 min-h-0 leading-relaxed"
                                    />
                                  </div>
                                  <div className="px-3 py-2.5 border-t border-[#E4E7EB] bg-gray-50/50 flex items-center justify-end gap-2">
                                    <button
                                      className="h-7 px-2.5 text-[12px] font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
                                      onClick={() => {
                                        setCommentMarker(null);
                                        setPinComment("");
                                        setIsPlacingMarker(false);
                                      }}
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      className="h-7 px-3 flex items-center gap-1.5 rounded-md bg-gray-900 hover:bg-gray-800 text-white text-[12px] font-medium transition-colors disabled:opacity-40"
                                      onClick={() => handleAddComment(pinComment)}
                                      disabled={submitting}
                                    >
                                      {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                                      Send
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </>
                      )}
                      {isAudio && displayUrl && (
                        <div className="flex flex-col items-center justify-center gap-6">
                          <div className="h-40 w-40 rounded-2xl bg-linear-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-2xl">
                            <Music className="h-16 w-16 text-white" />
                          </div>
                          <p className="text-gray-500 text-sm font-medium">{file.name}</p>
                          <audio ref={audioRef} src={displayUrl} />
                        </div>
                      )}
                      {isOfficeDoc && (
                        <div className="flex flex-col items-center justify-center gap-4">
                          <FileSpreadsheet className="h-20 w-20 text-gray-400" />
                          <p className="text-gray-500 text-sm">{file.name}</p>
                          <Button variant="outline" onClick={handleDownload} className="border-[#E4E7EB] text-gray-900 hover:bg-gray-100">
                            <Download className="h-4 w-4 mr-2" /> Download to view
                          </Button>
                        </div>
                      )}
                      {!isVideo && !isImage && !isAudio && !isPdf && !isText && !isOfficeDoc && displayUrl && (
                        <div className="flex flex-col items-center justify-center gap-4">
                          <FileIcon className="h-20 w-20 text-gray-400" />
                          <p className="text-gray-500 text-sm">{file.name}</p>
                          <Button variant="outline" onClick={handleDownload} className="border-[#E4E7EB] text-gray-900 hover:bg-gray-100">
                            <Download className="h-4 w-4 mr-2" /> Download to view
                          </Button>
                        </div>
                      )}
                    </div>

                    {isPdf && displayUrl && (
                      <div className="absolute inset-0 p-4">
                        <iframe src={displayUrl} className="w-full h-full rounded-lg bg-white" title={file.name} />
                      </div>
                    )}

                    {isText && (
                      <div className="absolute inset-0 p-4 overflow-auto">
                        <pre className="w-full min-h-full rounded-lg bg-white p-6 text-sm font-mono whitespace-pre-wrap border">
                          {textLoading ? "Loading..." : textContent || "Empty file"}
                        </pre>
                      </div>
                    )}


                    {zoom !== 1 && (
                      <div className="absolute bottom-4 left-4 bg-white/90 text-gray-600 text-xs px-3 py-1.5 rounded-full border border-[#E4E7EB] shadow-sm">
                        {Math.round(zoom * 100)}% • Scroll to zoom, drag to pan
                      </div>
                    )}

                    {!guestMode && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <DraggableReviewKloudie containerRef={containerRef} onClick={toggleAiChat} />
                        </TooltipTrigger>
                        <TooltipContent side="left" className="text-xs">Kloudie AI</TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                </div>

                {/* Unified Bottom Controls Bar */}
                {(hasTimestamps || hasAnnotations || isImage) && (
                  <div className="relative flex min-w-0 flex-col border-t border-gray-200 bg-white">
                    {/* Seek bar - video/audio only */}
                    {hasTimestamps && (
                      <div
                        ref={seekBarRef}
                        className="group relative h-[3px] cursor-pointer bg-gray-200 hover:h-[5px] transition-all"
                        onMouseDown={handleSeekMouseDown}
                      >
                        <div
                          className="absolute h-full bg-gray-900"
                          style={{ width: `${(currentTime / duration) * 100}%` }}
                        />

                        {comments.filter(c => c.timestamp_seconds != null).map((comment) => (
                          <div
                            key={comment.id}
                            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-pointer z-1"
                            style={{ left: `${((comment.timestamp_seconds || 0) / duration) * 100}%` }}
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCommentClick(comment);
                            }}
                          >
                            <div
                              className={cn(
                                "h-2.5 w-2.5 rounded-full shadow-sm transition-transform hover:scale-150",
                                comment.resolved ? "bg-emerald-500" : "bg-amber-500",
                                selectedComments.has(comment.id) && (
                                  comment.resolved
                                    ? "scale-150 ring-2 ring-emerald-500/30"
                                    : "scale-150 ring-2 ring-amber-500/30"
                                )
                              )}
                            />
                          </div>
                        ))}

                        <div
                          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-md border border-gray-300 opacity-0 group-hover:opacity-100 transition-opacity"
                          style={{ left: `${(currentTime / duration) * 100}%` }}
                        />
                      </div>
                    )}

                    {/* Controls row — playback + time + zoom only (draw tools get their own row) */}
                    <div className="relative flex min-w-0 items-center justify-between gap-2 px-2 py-1.5 sm:px-4">
                      {/* Left: Playback controls + speed */}
                      <div className="flex items-center gap-0.5">
                        {hasTimestamps && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={togglePlayPause}
                              className="h-8 w-8 text-gray-700 hover:text-gray-900 hover:bg-gray-100"
                            >
                              {isPlaying ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4" fill="currentColor" />}
                            </Button>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={skipBackward}
                                  className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                                >
                                  <SkipBack className="h-3.5 w-3.5" fill="currentColor" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Back 5s</TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={skipForward}
                                  className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                                >
                                  <SkipForward className="h-3.5 w-3.5" fill="currentColor" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Forward 5s</TooltipContent>
                            </Tooltip>

                            <div className="h-4 w-px bg-gray-200 mx-1" />

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={toggleMute}
                                  className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                                >
                                  {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>{isMuted ? "Unmute" : "Mute"}</TooltipContent>
                            </Tooltip>

                            <div className="h-4 w-px bg-gray-200 mx-1" />

                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-gray-500 hover:text-gray-900 hover:bg-gray-100 text-xs px-2 gap-1"
                                >
                                  {playbackSpeed}x
                                  <ChevronDown className="h-3 w-3 text-gray-400" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="start" className="w-32 bg-white border-[#E4E7EB]">
                                {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((speed) => (
                                  <DropdownMenuItem
                                    key={speed}
                                    className="flex items-center gap-2 text-xs"
                                    onClick={() => {
                                      setPlaybackSpeed(speed);
                                      const media = videoRef.current || audioRef.current;
                                      if (media) media.playbackRate = speed;
                                    }}
                                  >
                                    <Check className={cn("h-3 w-3", playbackSpeed === speed ? "opacity-100" : "opacity-0")} />
                                    {speed}x
                                  </DropdownMenuItem>
                                ))}
                              </DropdownMenuContent>
                            </DropdownMenu>

                            <div className="h-4 w-px bg-gray-200 mx-1" />

                            <span className="text-xs text-gray-500 tabular-nums px-1">
                              {formatTime(currentTime)} <span className="text-gray-300">/</span> {formatTime(duration)}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Right: Zoom + fullscreen */}
                      <div className="flex items-center gap-0.5 ml-auto">
                        {/* Zoom controls */}
                        {(isImage || isVideo) && (
                          <>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={handleZoomOut}
                                  className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                                >
                                  <ZoomOut className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Zoom Out</TooltipContent>
                            </Tooltip>

                            <span className="text-[11px] text-gray-400 font-medium w-10 text-center tabular-nums">
                              {Math.round(zoom * 100)}%
                            </span>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={handleZoomIn}
                                  className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                                >
                                  <ZoomIn className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Zoom In</TooltipContent>
                            </Tooltip>

                            <div className="h-4 w-px bg-gray-200 mx-1" />

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={handleResetView}
                                  className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Reset View</TooltipContent>
                            </Tooltip>
                          </>
                        )}

                        {/* Fullscreen */}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={toggleFullscreen}
                              className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                            >
                              {isFullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</TooltipContent>
                        </Tooltip>

                      </div>
                    </div>

                    {/* Full-width draw toolbar — avoids clipping colors/tools in narrow modals */}
                    {hasAnnotations && showDrawingTools && (
                      <div className="flex min-w-0 flex-wrap items-center justify-center gap-x-2 gap-y-2 border-t border-[#E4E7EB] bg-gray-50/60 px-2 py-2 sm:px-3 sm:py-2.5 [scrollbar-width:thin]">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() => closeDrawingTools()}
                              className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-700 transition-all"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>Close</TooltipContent>
                        </Tooltip>

                        <span className="hidden text-[11px] text-gray-400 md:inline shrink-0">
                          {drawingTool ? "Click and drag to draw on the image." : "Click the image to drop a pin comment."}
                        </span>

                        <div className="h-5 w-px shrink-0 bg-gray-200 hidden sm:block" />

                        <div className="flex shrink-0 items-center gap-0.5">
                          {([
                            { tool: "arrow" as const, icon: <ArrowRight className="h-3.5 w-3.5 -rotate-45" />, label: "Arrow", kbd: "A" },
                            { tool: "line" as const, icon: <Slash className="h-3.5 w-3.5" />, label: "Line", kbd: "L" },
                            { tool: "rectangle" as const, icon: <Square className="h-3.5 w-3.5" />, label: "Rectangle", kbd: "R" },
                            { tool: "freehand" as const, icon: <Pencil className="h-3.5 w-3.5" />, label: "Freehand", kbd: "F" },
                          ]).map(({ tool, icon, label, kbd }) => (
                            <Tooltip key={tool}>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  onClick={() => selectDrawingTool(tool)}
                                  className={cn(
                                    "h-7 w-7 shrink-0 rounded-md flex items-center justify-center transition-all",
                                    drawingTool === tool
                                      ? "bg-gray-200 text-gray-900"
                                      : "text-gray-400 hover:text-gray-700 hover:bg-gray-100"
                                  )}
                                >
                                  {icon}
                                </button>
                              </TooltipTrigger>
                              <TooltipContent className="flex items-center gap-2">{label} <Kbd>{kbd}</Kbd></TooltipContent>
                            </Tooltip>
                          ))}
                        </div>

                        <div className="h-5 w-px shrink-0 bg-gray-200" />

                        <div className="flex shrink-0 flex-wrap items-center justify-center gap-1">
                          {COLORS.map((color) => (
                            <div
                              key={color}
                              role="button"
                              tabIndex={0}
                              onClick={() => setDrawingColor(color)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setDrawingColor(color);
                                }
                              }}
                              className={cn(
                                "h-5 w-5 shrink-0 rounded-full transition-all hover:cursor-pointer",
                                drawingColor === color
                                  ? "outline-2 outline-gray-900 outline-offset-2"
                                  : "hover:scale-110"
                              )}
                              style={{ backgroundColor: color }}
                            />
                          ))}
                        </div>

                        <div className="h-5 w-px shrink-0 bg-gray-200" />

                        <div className="flex shrink-0 items-center gap-0.5">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={handleUndo}
                                disabled={historyIndex < 0}
                                className="h-7 w-7 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-25 disabled:pointer-events-none transition-all"
                              >
                                <Undo2 className="h-3.5 w-3.5" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent className="flex items-center gap-1">Undo <Kbd>{modKey}</Kbd><Kbd>Z</Kbd></TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={handleRedo}
                                disabled={historyIndex >= annotationHistory.length - 1}
                                className="h-7 w-7 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-25 disabled:pointer-events-none transition-all"
                              >
                                <Redo2 className="h-3.5 w-3.5" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent className="flex items-center gap-1">Redo <Kbd>{modKey}</Kbd><Kbd>{isMac ? "⇧" : "Shift"}</Kbd><Kbd>Z</Kbd></TooltipContent>
                          </Tooltip>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Mobile floating comments button */}
              {isMobile && sidebarCollapsed && (
                <button
                  className="fixed bottom-20 right-4 z-50 h-12 w-12 rounded-full bg-gray-900 text-white shadow-lg flex items-center justify-center"
                  onClick={() => setSidebarCollapsed(false)}
                >
                  <MessageSquare className="h-5 w-5" />
                  {comments.length > 0 && (
                    <span className="absolute -top-1 -right-1 h-5 min-w-[20px] rounded-full bg-amber-500 text-[10px] font-bold text-white flex items-center justify-center px-1">
                      {comments.length}
                    </span>
                  )}
                </button>
              )}

              {/* Desktop sidebar — hidden on mobile (Sheet used instead). z-100 so it stays above canvas hit-testing. */}
              <div
                data-review-sidebar
                className={cn(
                  "order-first relative z-100 flex min-h-0 min-w-0 flex-col border-r border-gray-200 bg-white transition-all duration-300",
                  isMobile ? "hidden" : sidebarCollapsed ? "w-0 overflow-hidden border-r-0" : "w-[min(300px,32vw)] min-w-[280px] max-w-[440px] shrink-0"
                )}
              >
                {/* Header */}
                <div className="border-b border-border px-4 py-3 sm:px-5 sm:py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[13px] font-medium tracking-tight text-gray-900">Comments</h3>
                      <span className="text-[11px] text-gray-400 bg-gray-100/80 rounded-full px-2 py-0.5 min-w-[22px] text-center font-medium tabular-nums">
                        {comments.length}
                      </span>
                    </div>
                    {comments.some(c => !c.resolved) && (
                      <span className="text-[11px] font-medium text-amber-600 bg-amber-50 rounded-full px-2 py-0.5">
                        {comments.filter(c => !c.resolved).length} open
                      </span>
                    )}
                  </div>
                </div>

                {/* Toolbar Row */}
                <div className="border-b border-[#E4E7EB] px-4 py-2 flex items-center justify-between">
                  <span className="text-[11px] text-gray-400 font-medium">
                    {selectedComments.size > 0
                      ? (
                        <button
                          className="text-primary hover:text-primary/80 transition-colors"
                          onClick={() => { setSelectedComments(new Set()); setViewingAnnotations(null); }}
                        >
                          Clear selection ({selectedComments.size})
                        </button>
                      )
                      : hasActiveFilters || commentSearch.trim()
                        ? `${filteredComments.length} of ${comments.length}`
                        : 'All comments'}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {/* Filter */}
                    <Popover
                      modal
                      open={filterPopoverOpen}
                      onOpenChange={(open) => {
                        setFilterPopoverOpen(open);
                        if (open) {
                          setSortPopoverOpen(false);
                          setToolbarMoreMenuOpen(false);
                          setShowCommentSearch(false);
                          setCommentSearch('');
                        }
                      }}
                    >
                      <PopoverTrigger asChild>
                        <button
                          ref={filterPopoverTriggerRef}
                          className={cn(
                            "h-7 w-7 rounded-lg flex items-center justify-center transition-colors",
                            hasActiveFilters ? "text-primary bg-primary/10" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                          )}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        ref={filterPopoverContentRef}
                        align="end"
                        sideOffset={8}
                        onInteractOutside={() => setFilterPopoverOpen(false)}
                        onEscapeKeyDown={() => setFilterPopoverOpen(false)}
                        className="z-240 w-56 space-y-2.5 rounded-2xl border border-gray-400 bg-gray-100 p-3 shadow-[0_24px_50px_rgba(15,23,42,0.20),0_8px_18px_rgba(15,23,42,0.12)] ring-1 ring-gray-300"
                      >
                        <p className="text-xs font-medium text-gray-700">Filter by</p>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <Checkbox
                            checked={commentFilter.annotations}
                            onCheckedChange={(v) => setCommentFilter(prev => ({ ...prev, annotations: !!v }))}
                          />
                          <span className="text-xs text-gray-500">Annotations</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <Checkbox
                            checked={commentFilter.pins}
                            onCheckedChange={(v) => setCommentFilter(prev => ({ ...prev, pins: !!v }))}
                          />
                          <span className="text-xs text-gray-500">Pins</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <Checkbox
                            checked={commentFilter.regions}
                            onCheckedChange={(v) => setCommentFilter(prev => ({ ...prev, regions: !!v }))}
                          />
                          <span className="text-xs text-gray-500">Regions</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <Checkbox
                            checked={commentFilter.completed}
                            onCheckedChange={(v) => setCommentFilter(prev => ({ ...prev, completed: !!v }))}
                          />
                          <span className="text-xs text-gray-500">Completed</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <Checkbox
                            checked={commentFilter.incomplete}
                            onCheckedChange={(v) => setCommentFilter(prev => ({ ...prev, incomplete: !!v }))}
                          />
                          <span className="text-xs text-gray-500">Incomplete</span>
                        </label>
                        {hasActiveFilters && (
                          <button
                            className="text-[11px] text-primary hover:underline mt-1"
                            onClick={() => setCommentFilter({ annotations: false, pins: false, regions: false, completed: false, incomplete: false })}
                          >
                            Clear filters
                          </button>
                        )}
                      </PopoverContent>
                    </Popover>

                    {/* Sort */}
                    <Popover
                      modal
                      open={sortPopoverOpen}
                      onOpenChange={(open) => {
                        setSortPopoverOpen(open);
                        if (open) {
                          setFilterPopoverOpen(false);
                          setToolbarMoreMenuOpen(false);
                        }
                      }}
                    >
                      <PopoverTrigger asChild>
                        <button
                          ref={sortPopoverTriggerRef}
                          className={cn(
                            "h-7 w-7 rounded-lg flex items-center justify-center transition-colors",
                            commentSort !== 'timecode' ? "text-primary bg-primary/10" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                          )}
                        >
                          <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        ref={sortPopoverContentRef}
                        align="end"
                        sideOffset={8}
                        onInteractOutside={() => setSortPopoverOpen(false)}
                        onEscapeKeyDown={() => setSortPopoverOpen(false)}
                        className="z-240 w-44 rounded-xl border border-gray-400 bg-gray-100 p-1.5 shadow-[0_20px_42px_rgba(15,23,42,0.18),0_6px_14px_rgba(15,23,42,0.10)] ring-1 ring-gray-300"
                      >
                        {([
                          { value: 'timecode' as const, label: 'Timecode' },
                          { value: 'oldest' as const, label: 'Oldest' },
                          { value: 'newest' as const, label: 'Newest' },
                          { value: 'commenter' as const, label: 'Commenter' },
                          { value: 'completed' as const, label: 'Completed' },
                        ]).map(opt => (
                          <button
                            key={opt.value}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-gray-700 rounded hover:bg-gray-100 transition-colors"
                            onClick={() => { setCommentSort(opt.value); setSortPopoverOpen(false); }}
                          >
                            <Check className={cn("h-3 w-3", commentSort === opt.value ? "opacity-100" : "opacity-0")} />
                            {opt.label}
                          </button>
                        ))}
                      </PopoverContent>
                    </Popover>

                    {/* Search */}
                    <button
                      className={cn(
                        "h-7 w-7 rounded-lg flex items-center justify-center transition-colors",
                        showCommentSearch ? "text-primary bg-primary/10" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                      )}
                      onClick={() => {
                        setFilterPopoverOpen(false);
                        setSortPopoverOpen(false);
                        setToolbarMoreMenuOpen(false);
                        setShowCommentSearch(!showCommentSearch);
                        if (showCommentSearch) setCommentSearch('');
                      }}
                    >
                      <Search className="h-3.5 w-3.5" />
                    </button>

                    {/* More menu */}
                    <DropdownMenu
                      open={toolbarMoreMenuOpen}
                      onOpenChange={(open) => {
                        setToolbarMoreMenuOpen(open);
                        if (open) {
                          setFilterPopoverOpen(false);
                          setSortPopoverOpen(false);
                          setShowCommentSearch(false);
                          setCommentSearch('');
                        }
                      }}
                    >
                      <DropdownMenuTrigger asChild>
                        <button
                          ref={toolbarMoreMenuTriggerRef}
                          className="h-7 w-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        ref={toolbarMoreMenuContentRef}
                        align="end"
                        onInteractOutside={() => setToolbarMoreMenuOpen(false)}
                        onEscapeKeyDown={() => setToolbarMoreMenuOpen(false)}
                        className="w-48 bg-white border-[#E4E7EB]"
                      >
                        {!guestMode && (
                          <>
                            <DropdownMenuItem onClick={handleCopyComments}>
                              <Copy className="h-4 w-4 mr-2" />
                              Copy Comments
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={handleExportComments}>
                              <FileSpreadsheet className="h-4 w-4 mr-2" />
                              Export as CSV
                            </DropdownMenuItem>
                          </>
                        )}
                        {guestMode && (
                          <DropdownMenuItem onClick={handleCopyComments}>
                            <Copy className="h-4 w-4 mr-2" />
                            Copy Comments
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Inline Search Bar */}
                {showCommentSearch && (
                  <div className="border-b border-[#E4E7EB] px-4 py-2.5 flex items-center gap-2">
                    <Search className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                    <input
                      type="text"
                      value={commentSearch}
                      onChange={(e) => setCommentSearch(e.target.value)}
                      placeholder="Search comments..."
                      className="flex-1 text-xs bg-transparent outline-none placeholder:text-gray-400 text-gray-700"
                      autoFocus
                    />
                    <button
                      className="text-[11px] text-gray-400 hover:text-gray-700 shrink-0"
                      onClick={() => {
                        setShowCommentSearch(false);
                        setCommentSearch('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {/* Comment List */}
                <ScrollArea className="flex-1 min-w-0">
                  <div className="min-w-0 p-3 space-y-2">
                    {loading ? (
                      /* Skeleton loading - card style */
                      <div className="space-y-2">
                        {[0, 1, 2].map((i) => (
                          <div key={i} className="rounded-lg border border-[#E4E7EB] p-3 space-y-2.5 animate-pulse">
                            <div className="flex items-center gap-2">
                              <div className="h-6 w-6 rounded-full bg-gray-100 shrink-0" />
                              <div className="h-3 w-20 rounded bg-gray-100" />
                              <div className="h-3 w-12 rounded bg-gray-50 ml-auto" />
                            </div>
                            <div className="space-y-1.5">
                              <div className="h-3 w-full rounded bg-gray-50" />
                              <div className="h-3 w-3/4 rounded bg-gray-50" />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : filteredComments.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
                        <div className="rounded-2xl bg-gray-50 p-4 mb-4">
                          <MessageSquare className="h-7 w-7 text-gray-300" />
                        </div>
                        {hasActiveFilters || commentSearch.trim() ? (
                          <>
                            <p className="text-sm font-medium text-gray-900 mb-1.5">No matching comments</p>
                            <p className="text-xs text-gray-400 leading-relaxed max-w-[200px]">Try adjusting your filters or search terms</p>
                          </>
                        ) : (
                          <>
                            <p className="text-sm font-medium text-gray-900 mb-1.5">No comments yet</p>
                            <p className="text-xs text-gray-400 leading-relaxed max-w-[200px]">
                              {hasAnnotations
                                ? "Draw on the media or leave a comment to start reviewing"
                                : hasTimestamps
                                  ? "Leave a comment at any point in the timeline"
                                  : "Leave a comment to start the review"}
                            </p>
                          </>
                        )}
                      </div>
                    ) : (
                      filteredComments.map((comment, index) => {
                        const commentNumber = comments.indexOf(comment) + 1;
                        return (
                          <div
                            key={comment.id}
                            className={cn(
                              "group relative rounded-lg border border-[#E4E7EB] transition-all cursor-pointer",
                              selectedComments.has(comment.id)
                                ? "border-primary/40 ring-1 ring-primary/20 bg-primary/6"
                                : "bg-white hover:bg-gray-50",
                              comment.resolved && "opacity-60"
                            )}
                            onClick={(e) => handleCommentClick(comment, e)}
                          >
                            {selectedComments.has(comment.id) && (
                              <div className="absolute top-2 right-2 h-4 w-4 rounded-full bg-primary flex items-center justify-center z-10">
                                <Check className="h-2.5 w-2.5 text-white" />
                              </div>
                            )}
                            <div className="min-w-0 p-3">
                              {/* Row 1: Avatar + Name + Time ... #N + Globe */}
                              <div className="flex items-center gap-2 mb-1.5 min-w-0">
                                <Avatar className="h-7 w-7">
                                  <AvatarImage src={comment.reviewer?.avatar_url} />
                                  <AvatarFallback className="bg-gray-200 text-[10px] font-medium text-gray-700">
                                    {getReviewerInitial(comment)}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="text-[13px] font-medium text-gray-900 leading-none truncate min-w-0">
                                  {getReviewerName(comment)}
                                </span>
                                <span className="text-[11px] text-gray-400 leading-none shrink-0">
                                  {formatDistanceToNow(new Date(comment.created_at), { addSuffix: true })}
                                </span>
                                <div className="ml-auto flex items-center gap-1 shrink-0">
                                  <span className="text-[11px] text-gray-400 font-mono">#{commentNumber}</span>
                                  <Globe className="h-3 w-3 text-gray-400" />
                                </div>
                              </div>

                              {/* Row 2: Timecode pill (if video) */}
                              {comment.timestamp_seconds != null && (
                                <div className="mb-1.5">
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-0.5 rounded-full bg-[#FF6B35]/15 px-1.5 py-0.5 text-[10px] font-medium leading-none text-[#FF6B35] transition-colors hover:bg-[#FF6B35]/25"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      jumpToTimestamp(comment.timestamp_seconds!);
                                    }}
                                  >
                                    <Clock className="h-2 w-2 shrink-0" />
                                    {formatTime(comment.timestamp_seconds)}
                                  </button>
                                </div>
                              )}

                              {/* Row 3: Content + annotation badge */}
                              <div className="min-w-0 text-[13px] text-gray-700 leading-relaxed mb-2">
                                {editingComment === comment.id ? (
                                  <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                                    <Textarea
                                      value={editContent}
                                      onChange={(e) => setEditContent(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                          e.preventDefault();
                                          handleEditComment(comment.id);
                                        }
                                        if (e.key === "Escape") cancelEditComment();
                                      }}
                                      rows={2}
                                      className="resize-none rounded-lg border border-[#E4E7EB] bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                      autoFocus
                                    />
                                    <div className="flex items-center gap-1.5 justify-end">
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 text-xs text-gray-400"
                                        onClick={cancelEditComment}
                                      >
                                        Cancel
                                      </Button>
                                      <Button
                                        size="sm"
                                        className="h-7 text-xs gap-1"
                                        onClick={() => handleEditComment(comment.id)}
                                        disabled={!editContent.trim() || submittingEdit}
                                      >
                                        {submittingEdit && <Loader2 className="h-3 w-3 animate-spin" />}
                                        Save
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    {comment.voice_note_url ? (
                                      <VoiceNoteInlinePlayer
                                        src={comment.voice_note_url}
                                        durationSec={comment.voice_note_duration_sec}
                                        playbackAuth={voiceNotePlaybackAuth}
                                      />
                                    ) : null}
                                    {comment.content.trim() ? (
                                      <span className="whitespace-pre-wrap break-words">{comment.content}</span>
                                    ) : null}
                                    <span className="inline-flex items-center gap-1 ml-1.5 align-middle">
                                      {comment.position_x != null && comment.position_y != null && (!comment.marker_width || !comment.marker_height) && (
                                        <span
                                          className={cn(
                                            "inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium leading-none",
                                            selectedComments.has(comment.id)
                                              ? "bg-orange-500 text-white"
                                              : "bg-orange-50 text-orange-600"
                                          )}
                                        >
                                          <MapPin className="h-2 w-2 shrink-0" />
                                          Pin
                                        </span>
                                      )}
                                      {comment.position_x != null && comment.position_y != null && comment.marker_width && comment.marker_height && (
                                        <span
                                          className={cn(
                                            "inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium leading-none",
                                            selectedComments.has(comment.id)
                                              ? "bg-blue-500 text-white"
                                              : "bg-blue-50 text-blue-600"
                                          )}
                                        >
                                          <Square className="h-2 w-2 shrink-0" />
                                          Region
                                        </span>
                                      )}
                                      {comment.annotations && comment.annotations.length > 0 && (
                                        <span
                                          className={cn(
                                            "inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium leading-none",
                                            selectedComments.has(comment.id)
                                              ? "bg-purple-500 text-white"
                                              : "bg-purple-50 text-purple-600"
                                          )}
                                        >
                                          <Pencil className="h-2 w-2 shrink-0" />
                                          Drawing
                                        </span>
                                      )}
                                    </span>
                                  </>
                                )}
                              </div>

                              {/* Row 4: Reply link + reply count ... hover actions */}
                              <div className="flex items-center">
                                <button
                                  className="text-[11px] text-gray-400 hover:text-primary transition-colors"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setReplyingTo(comment.id);
                                  }}
                                >
                                  Reply
                                </button>
                                {comment.replies && comment.replies.length > 0 && (
                                  <button
                                    className="ml-2 text-[11px] text-gray-400 hover:text-gray-700 flex items-center gap-0.5"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleCommentExpanded(comment.id);
                                    }}
                                  >
                                    {comment.replies.length} {comment.replies.length === 1 ? 'reply' : 'replies'}
                                    {expandedComments.has(comment.id) ? (
                                      <ChevronUp className="h-3 w-3" />
                                    ) : (
                                      <ChevronDown className="h-3 w-3" />
                                    )}
                                  </button>
                                )}

                                {/* Hover actions */}
                                <div className="ml-auto flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                  {/* Emoji placeholder */}
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <button
                                        className="h-6 w-6 rounded flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toast({ title: "Reactions coming soon" });
                                        }}
                                      >
                                        <Smile className="h-3.5 w-3.5" />
                                      </button>
                                    </TooltipTrigger>
                                    <TooltipContent>Coming soon</TooltipContent>
                                  </Tooltip>

                                  {/* Comment more-menu */}
                                  <DropdownMenu
                                    open={
                                      threadMoreMenu?.scope === "comment" &&
                                      threadMoreMenu.commentId === comment.id
                                    }
                                    onOpenChange={(open) => {
                                      if (open) {
                                        setThreadMoreMenu({ scope: "comment", commentId: comment.id });
                                      } else {
                                        setThreadMoreMenu((prev) =>
                                          prev?.scope === "comment" && prev.commentId === comment.id
                                            ? null
                                            : prev,
                                        );
                                      }
                                    }}
                                  >
                                    <div
                                      className="inline-flex"
                                      ref={(el) => {
                                        if (
                                          threadMoreMenu?.scope === "comment" &&
                                          threadMoreMenu.commentId === comment.id
                                        ) {
                                          threadMoreMenuTriggerShellRef.current = el;
                                        }
                                      }}
                                    >
                                      <DropdownMenuTrigger asChild>
                                        <button
                                          className="h-6 w-6 rounded flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <MoreVertical className="h-3.5 w-3.5" />
                                        </button>
                                      </DropdownMenuTrigger>
                                    </div>
                                    <DropdownMenuContent align="end" className="w-44 bg-white border-[#E4E7EB]">
                                      <DropdownMenuItem onClick={() => setReplyingTo(comment.id)}>
                                        <Reply className="h-4 w-4 mr-2" />
                                        Reply
                                      </DropdownMenuItem>
                                      {!guestMode && !comment.voice_note_url && (
                                        <DropdownMenuItem onClick={() => startEditComment(comment)}>
                                          <Pencil className="h-4 w-4 mr-2" />
                                          Edit
                                        </DropdownMenuItem>
                                      )}
                                      <DropdownMenuItem onClick={() => {
                                        navigator.clipboard.writeText(`${window.location.href}#comment-${comment.id}`);
                                        toast({ title: "Link copied" });
                                      }}>
                                        <Link2 className="h-4 w-4 mr-2" />
                                        Copy Link
                                      </DropdownMenuItem>
                                      {!guestMode && (
                                          <DropdownMenuItem
                                            onClick={() => handleDeleteComment(comment.id)}
                                            className="text-destructive focus:text-destructive"
                                          >
                                            <Trash2 className="h-4 w-4 mr-2" />
                                            Delete
                                          </DropdownMenuItem>
                                      )}
                                    </DropdownMenuContent>
                                  </DropdownMenu>

                                  {/* Resolve checkmark — hidden for guest reviewers */}
                                  {!guestMode && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          className={cn(
                                            "h-6 w-6 rounded flex items-center justify-center transition-colors",
                                            comment.resolved
                                              ? "text-green-400 bg-green-500/20"
                                              : "text-gray-400 hover:text-green-400 hover:bg-green-500/20"
                                          )}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleToggleResolve(comment.id);
                                          }}
                                        >
                                          {comment.resolved ? (
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                          ) : (
                                            <Check className="h-3.5 w-3.5" />
                                          )}
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>{comment.resolved ? "Reopen" : "Resolve"}</TooltipContent>
                                    </Tooltip>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Thread Replies (inside card) */}
                            {comment.replies && comment.replies.length > 0 && expandedComments.has(comment.id) && (
                              <div className="border-t border-[#E4E7EB] px-3 py-2 space-y-2">
                                {comment.replies.map((reply) => (
                                  <div key={reply.id} className="group/reply flex gap-2">
                                    <Avatar className="h-5 w-5 shrink-0 mt-0.5">
                                      <AvatarImage src={reply.reviewer?.avatar_url} />
                                      <AvatarFallback className="bg-gray-200 text-[9px] font-medium text-gray-700">
                                        {getReviewerInitial(reply)}
                                      </AvatarFallback>
                                    </Avatar>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[12px] font-medium text-gray-700 truncate">{getReviewerName(reply)}</span>
                                        <span className="text-[11px] text-gray-400 shrink-0">
                                          {formatDistanceToNow(new Date(reply.created_at), { addSuffix: true })}
                                        </span>
                                        <div className="ml-auto opacity-0 group-hover/reply:opacity-100 transition-opacity">
                                          <DropdownMenu
                                            open={
                                              threadMoreMenu?.scope === "reply" &&
                                              threadMoreMenu.commentId === comment.id &&
                                              threadMoreMenu.replyId === reply.id
                                            }
                                            onOpenChange={(open) => {
                                              if (open) {
                                                setThreadMoreMenu({
                                                  scope: "reply",
                                                  commentId: comment.id,
                                                  replyId: reply.id,
                                                });
                                              } else {
                                                setThreadMoreMenu((prev) =>
                                                  prev?.scope === "reply" &&
                                                    prev.commentId === comment.id &&
                                                    prev.replyId === reply.id
                                                    ? null
                                                    : prev,
                                                );
                                              }
                                            }}
                                          >
                                            <div
                                              className="inline-flex"
                                              ref={(el) => {
                                                if (
                                                  threadMoreMenu?.scope === "reply" &&
                                                  threadMoreMenu.commentId === comment.id &&
                                                  threadMoreMenu.replyId === reply.id
                                                ) {
                                                  threadMoreMenuTriggerShellRef.current = el;
                                                }
                                              }}
                                            >
                                              <DropdownMenuTrigger asChild>
                                                <button
                                                  className="h-5 w-5 rounded flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                                                  onClick={(e) => e.stopPropagation()}
                                                >
                                                  <MoreVertical className="h-3 w-3" />
                                                </button>
                                              </DropdownMenuTrigger>
                                            </div>
                                            <DropdownMenuContent align="end" className="w-36 bg-white border-[#E4E7EB]">
                                              {!reply.voice_note_url && (
                                                <DropdownMenuItem onClick={() => startEditReply(reply)}>
                                                  <Pencil className="h-4 w-4 mr-2" />
                                                  Edit
                                                </DropdownMenuItem>
                                              )}
                                              <DropdownMenuItem
                                                onClick={() => handleDeleteReply(comment.id, reply.id)}
                                                className="text-destructive focus:text-destructive"
                                              >
                                                <Trash2 className="h-4 w-4 mr-2" />
                                                Delete
                                              </DropdownMenuItem>
                                            </DropdownMenuContent>
                                          </DropdownMenu>
                                        </div>
                                      </div>
                                      {editingReply === reply.id ? (
                                        <div className="space-y-1.5 mt-1" onClick={(e) => e.stopPropagation()}>
                                          <Textarea
                                            value={editReplyContent}
                                            onChange={(e) => setEditReplyContent(e.target.value)}
                                            onKeyDown={(e) => {
                                              if (e.key === "Enter" && !e.shiftKey) {
                                                e.preventDefault();
                                                handleEditReply(comment.id, reply.id);
                                              }
                                              if (e.key === "Escape") cancelEditReply();
                                            }}
                                            rows={2}
                                            className="resize-none rounded-lg border border-[#E4E7EB] bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                            autoFocus
                                          />
                                          <div className="flex items-center gap-1.5 justify-end">
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              className="h-6 text-xs text-gray-400"
                                              onClick={cancelEditReply}
                                            >
                                              Cancel
                                            </Button>
                                            <Button
                                              size="sm"
                                              className="h-6 text-xs gap-1"
                                              onClick={() => handleEditReply(comment.id, reply.id)}
                                              disabled={!editReplyContent.trim() || submittingEditReply}
                                            >
                                              {submittingEditReply && <Loader2 className="h-3 w-3 animate-spin" />}
                                              Save
                                            </Button>
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="min-w-0 text-[13px] text-gray-600 mt-0.5 space-y-1.5">
                                          {reply.voice_note_url ? (
                                            <VoiceNoteInlinePlayer
                                              src={reply.voice_note_url}
                                              durationSec={reply.voice_note_duration_sec}
                                              size="compact"
                                              playbackAuth={voiceNotePlaybackAuth}
                                            />
                                          ) : null}
                                          {reply.content.trim() ? (
                                            <p className="whitespace-pre-wrap break-words">{reply.content}</p>
                                          ) : null}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Reply input (inside card) */}
                            {replyingTo === comment.id && (
                              <div className="border-t border-[#E4E7EB] p-3 space-y-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {replyVoice.kind === "none" && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                          type="button"
                                          className={cn(
                                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#E4E7EB] text-gray-500 hover:bg-gray-50",
                                            voiceUploadBusy && "pointer-events-none opacity-50",
                                          )}
                                          onClick={() => void startVoiceRecording("reply")}
                                          disabled={voiceUploadBusy || submittingReply}
                                        >
                                          <Mic className="h-3 w-3" />
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent>Record voice note</TooltipContent>
                                    </Tooltip>
                                  )}
                                  {replyVoice.kind === "recording" && (
                                    <>
                                      <div className="flex items-center gap-1">
                                        <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                                        <span className="text-[10px] font-medium text-red-600 tabular-nums">
                                          {Math.floor(voiceRecordElapsed / 60)}:{String(voiceRecordElapsed % 60).padStart(2, "0")}
                                        </span>
                                      </div>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 text-[10px] px-2 border-red-200 text-red-600 hover:bg-red-50"
                                        onClick={stopVoiceRecording}
                                      >
                                        Stop
                                      </Button>
                                    </>
                                  )}
                                  {replyVoice.kind === "preview" && (
                                    <>
                                      <audio
                                        src={replyVoice.previewUrl}
                                        controls
                                        className="h-7 max-w-[min(100%,180px)]"
                                      />
                                      <Button
                                        type="button"
                                        size="sm"
                                        className="h-7 text-[10px] px-2"
                                        onClick={() => void attachReplyVoice()}
                                        disabled={voiceUploadBusy}
                                      >
                                        {voiceUploadBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : "Attach"}
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 text-[10px] px-2"
                                        onClick={clearReplyVoice}
                                      >
                                        Discard
                                      </Button>
                                    </>
                                  )}
                                  {replyVoice.kind === "uploaded" && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">
                                      <Mic className="h-2.5 w-2.5 shrink-0" />
                                      Voice attached
                                      <button
                                        type="button"
                                        className="text-primary/70 hover:text-primary"
                                        onClick={clearReplyVoice}
                                        aria-label="Remove voice note"
                                      >
                                        <X className="h-2.5 w-2.5" />
                                      </button>
                                    </span>
                                  )}
                                </div>
                                <div className="flex gap-1.5 items-end">
                                  <Textarea
                                    placeholder="Write a reply..."
                                    value={replyContent}
                                    onChange={(e) => setReplyContent(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" && !e.shiftKey) {
                                        e.preventDefault();
                                        handleReply(comment.id);
                                      }
                                      if (e.key === "Escape") {
                                        setReplyingTo(null);
                                        setReplyContent("");
                                        clearReplyVoice();
                                      }
                                    }}
                                    disabled={submittingReply}
                                    rows={2}
                                    className="flex-1 min-h-8 max-h-28 resize-y text-xs bg-white border-[#E4E7EB] text-gray-900 placeholder:text-gray-400"
                                    autoFocus
                                  />
                                  <Button
                                    size="icon"
                                    onClick={() => handleReply(comment.id)}
                                    disabled={
                                      (!replyContent.trim() &&
                                        replyVoice.kind !== "uploaded" &&
                                        replyVoice.kind !== "preview") ||
                                      submittingReply ||
                                      replyVoice.kind === "recording"
                                    }
                                    className="h-8 w-8 shrink-0"
                                  >
                                    {submittingReply ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Send className="h-3 w-3" />
                                    )}
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => {
                                      setReplyingTo(null);
                                      setReplyContent("");
                                      clearReplyVoice();
                                    }}
                                    className="h-8 w-8 shrink-0 text-gray-400 hover:text-gray-700"
                                  >
                                    <X className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </ScrollArea>

                {/* Annotation timestamp badge for video */}
                {annotationTimestamp !== null && (
                  <div className="px-3 pb-1.5">
                    <div className="flex items-center gap-1 rounded-lg border border-[#FF6B35]/20 bg-[#FF6B35]/10 px-2 py-1 text-[11px] font-medium text-[#FF6B35]">
                      <Clock className="h-2.5 w-2.5 shrink-0" />
                      <span className="min-w-0 truncate">Annotating at {formatTime(annotationTimestamp)}</span>
                    </div>
                  </div>
                )}

                {/* Comment Input Footer — compact annotation chrome (~⅓ narrower) + inset so nothing clips */}
                <div
                  className="relative z-30 mt-auto shrink-0 px-3 pb-3 pt-0 isolate pointer-events-auto"
                  data-review-comment-composer
                  onPointerDown={(e) => {
                    if (e.pointerType === "mouse" && e.button !== 0) return;
                    const el = e.target as HTMLElement;
                    if (el.closest?.('button, a, audio, textarea, input, select, [role="slider"]')) return;
                    const ta = mainReviewCommentTextareaRef.current;
                    if (!ta || ta.disabled) return;
                    closeDrawingTools();
                    e.preventDefault();
                    e.stopPropagation();
                    ta.focus({ preventScroll: true });
                  }}
                >
                  <div className="rounded-2xl border border-[#E4E7EB] bg-white shadow-sm overflow-x-hidden">
                    {/* Active markup badges */}
                    {(annotations.length > 0 || (commentMarker && !!commentMarker.width && !!commentMarker.height)) && (
                      <div className="flex items-center gap-1 px-2.5 pt-2 flex-wrap sm:px-3 sm:pt-2.5">
                        {commentMarker && !!commentMarker.width && !!commentMarker.height && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-600">
                            <Square className="h-2 w-2 shrink-0" />
                            Region
                            <button
                              type="button"
                              onClick={() => {
                                setCommentMarker(null);
                                setIsPlacingMarker(true);
                              }}
                              className="ml-0.5 text-blue-400 hover:text-blue-700 transition-colors inline-flex"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </span>
                        )}
                        {annotations.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-600">
                            <Pencil className="h-2 w-2 shrink-0" />
                            {annotations.length} annotation{annotations.length !== 1 && "s"}
                            <button
                              type="button"
                              onClick={handleUndo}
                              disabled={historyIndex < 0}
                              title="Undo"
                              aria-label="Undo"
                              className={cn(
                                "ml-0.5 inline-flex items-center justify-center text-blue-400 hover:text-blue-700 transition-colors",
                                historyIndex < 0 && "pointer-events-none opacity-40"
                              )}
                            >
                              <Undo2 className="h-2.5 w-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAnnotations([]);
                                setAnnotationHistory([]);
                                setHistoryIndex(-1);
                              }}
                              className="ml-0.5 text-blue-400 hover:text-blue-700 transition-colors inline-flex"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </span>
                        )}
                      </div>
                    )}

                    {/* Textarea — keep above tool row; voice row sits below so typing stays unobstructed */}
                    <Textarea
                      ref={mainReviewCommentTextareaRef}
                      placeholder="Add a comment..."
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        closeDrawingTools();
                        queueMicrotask(() => {
                          const ta = mainReviewCommentTextareaRef.current;
                          if (ta && !ta.disabled) ta.focus({ preventScroll: true });
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          if (!submitting) handleAddComment();
                        }
                      }}
                      rows={3}
                      autoComplete="off"
                      className="relative z-[1] min-h-[4.5rem] resize-none border-none shadow-none bg-transparent px-3.5 py-3 text-sm text-gray-900 placeholder:text-gray-400 focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:ring-offset-0"
                    />

                    {showGuestReviewerPrompt && guestMode && !viewOnly && (
                      <div className="px-3 pb-2">
                        <GuestReviewerPrompt
                          variant="inline"
                          fileName={file.name}
                          canComment={!viewOnly}
                          onCancel={() => {
                            setShowGuestReviewerPrompt(false);
                            setPendingGuestSubmit(null);
                            pendingGuestSubmitRef.current = null;
                          }}
                          onSubmit={(reviewer) => void handleGuestReviewerSubmit(reviewer)}
                        />
                      </div>
                    )}

                    {/* Voice preview on its own row — keeps Attach/Discard + tool row inside the card */}
                    {!viewOnly && mainVoice.kind === "preview" && (
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5 border-t border-[#E4E7EB]/60 px-2.5 py-2 sm:px-3">
                        <audio
                          src={mainVoice.previewUrl}
                          controls
                          className="h-8 min-h-8 min-w-0 w-full max-w-full sm:w-auto sm:max-w-[min(100%,240px)]"
                        />
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 shrink-0 text-xs"
                            onClick={() => void attachMainVoice()}
                            disabled={voiceUploadBusy}
                          >
                            {voiceUploadBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : "Attach"}
                          </Button>
                          <Button type="button" size="sm" variant="ghost" className="h-7 shrink-0 text-xs" onClick={clearMainVoice}>
                            Discard
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Mic / recording / uploaded voice, scrollable tools, Clear/Send */}
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-2 px-2 pb-2.5 pt-0 sm:px-2.5">
                      {!viewOnly && mainVoice.kind !== "preview" && (
                        <div className="flex shrink-0 items-center gap-1.5 border-r border-[#E4E7EB]/80 pr-1.5 sm:pr-2">
                          {mainVoice.kind === "none" && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  className={cn(
                                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#E4E7EB] text-gray-500 hover:bg-gray-50",
                                    voiceUploadBusy && "pointer-events-none opacity-50",
                                  )}
                                  onClick={() => void startVoiceRecording("main")}
                                  disabled={voiceUploadBusy || submitting}
                                >
                                  <Mic className="h-3.5 w-3.5" />
                                </button>
                              </TooltipTrigger>
                              <TooltipContent>Record voice note</TooltipContent>
                            </Tooltip>
                          )}
                          {mainVoice.kind === "recording" && (
                            <>
                              <div className="flex items-center gap-1.5 whitespace-nowrap">
                                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                                <span className="text-[11px] font-medium text-red-600 tabular-nums">
                                  {Math.floor(voiceRecordElapsed / 60)}:{String(voiceRecordElapsed % 60).padStart(2, "0")}
                                </span>
                                {hasTimestamps && (
                                  <span className="text-[10px] text-gray-400 font-mono">
                                    @ {formatTime(currentTime)}
                                  </span>
                                )}
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 shrink-0 text-xs border-red-200 text-red-600 hover:bg-red-50"
                                onClick={stopVoiceRecording}
                              >
                                Stop
                              </Button>
                            </>
                          )}
                          {mainVoice.kind === "uploaded" && (
                            <span className="inline-flex max-w-[min(100%,200px)] items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] text-primary sm:max-w-none">
                              <Mic className="h-3 w-3 shrink-0" />
                              <span className="truncate">Voice attached</span>
                              <button
                                type="button"
                                className="ml-0.5 shrink-0 text-primary/70 hover:text-primary"
                                onClick={clearMainVoice}
                                aria-label="Remove voice note"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          )}
                        </div>
                      )}
                      <div className="flex min-h-[28px] min-w-0 flex-1 items-center gap-0.5 overflow-x-auto overflow-y-visible py-0.5 pl-1 [scrollbar-width:thin] sm:min-h-[30px] sm:gap-1">
                        {/* Annotation tools */}
                        {hasAnnotations && (
                          <>
                            {!guestMode && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button
                                    type="button"
                                    className={cn(
                                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-all sm:h-[22px] sm:w-[22px]",
                                      showDrawingTools || drawingTool
                                        ? "bg-gray-900 text-white shadow-sm hover:bg-gray-700"
                                        : "text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                                    )}
                                    onClick={() => {
                                      if (showDrawingTools) {
                                        closeDrawingTools();
                                      } else {
                                        guardModeSwitch(() => {
                                          setInteractionMode("default");
                                          setIsPlacingMarker(false);
                                          setCommentMarker(null);
                                          setShowDrawingTools(true);
                                          if (!drawingTool) setDrawingTool("freehand");
                                        });
                                      }
                                    }}
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent>Draw</TooltipContent>
                              </Tooltip>
                            )}

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  className={cn(
                                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-all sm:h-[22px] sm:w-[22px]",
                                    interactionMode === "pan" && !drawingTool && !isPlacingMarker
                                      ? "bg-gray-900 text-white shadow-sm hover:bg-gray-700"
                                      : "text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                                  )}
                                  onClick={() => {
                                    guardModeSwitch(() => {
                                      const nextMode = interactionMode === "pan" ? "default" : "pan";
                                      setInteractionMode(nextMode);
                                      if (nextMode === "pan") {
                                        closeDrawingTools();
                                        setIsPlacingMarker(false);
                                        setCommentMarker(null);
                                      } else {
                                        setIsPanning(false);
                                        setPanStart({ x: 0, y: 0 });
                                      }
                                    });
                                  }}
                                >
                                  <MousePointer className="h-3 w-3" />
                                </button>
                              </TooltipTrigger>
                              <TooltipContent>Drag / Reposition</TooltipContent>
                            </Tooltip>
                            {!guestMode && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button
                                    type="button"
                                    className={cn(
                                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-all sm:h-[22px] sm:w-[22px]",
                                      ((isPlacingMarker && markerMode === "region") ||
                                        (commentMarker && commentMarker.width))
                                        ? "bg-gray-900 text-white shadow-sm hover:bg-gray-700"
                                        : "text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                                    )}
                                    onClick={() => {
                                      if (isPlacingMarker && markerMode === "region") {
                                        setIsPlacingMarker(false);
                                        setCommentMarker(null);
                                      } else {
                                        guardModeSwitch(() => {
                                          closeDrawingTools();
                                          setInteractionMode("default");
                                          setIsPanning(false);
                                          setCommentMarker(null);
                                          setPinComment("");
                                          setIsPlacingMarker(false);
                                          setMarkerMode("region");
                                        });
                                      }
                                    }}
                                  >
                                    <Square className="h-3 w-3" />
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent>Mark Region</TooltipContent>
                              </Tooltip>
                            )}

                            {!guestMode && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button
                                    type="button"
                                    className={cn(
                                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-all sm:h-[22px] sm:w-[22px]",
                                      ((isPlacingMarker && markerMode === "click") ||
                                        (commentMarker && !commentMarker.width && markerMode === "click"))
                                        ? "bg-gray-900 text-white shadow-sm hover:bg-gray-700"
                                        : "text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                                    )}
                                    onClick={() => {
                                      if (isPlacingMarker && markerMode === "click") {
                                        setIsPlacingMarker(false);
                                        setCommentMarker(null);
                                      } else {
                                        guardModeSwitch(() => {
                                          closeDrawingTools();
                                          setInteractionMode("default");
                                          setIsPanning(false);
                                          setCommentMarker(null);
                                          setPinComment("");
                                          setIsPlacingMarker(false);
                                          setMarkerMode("click");
                                        });
                                      }
                                    }}
                                  >
                                    <MapPin className="h-3 w-3" />
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent>Mark Point</TooltipContent>
                              </Tooltip>
                            )}
                          </>
                        )}

                      </div>

                      {hasTimestamps && (
                        <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500 sm:text-[11px] sm:px-2 sm:py-1">
                          <Clock className="h-2 w-2 shrink-0 sm:h-2.5 sm:w-2.5" />
                          <span className="whitespace-nowrap tabular-nums">
                            {formatTime(annotationTimestamp ?? currentTime)}
                          </span>
                        </div>
                      )}

                      <div className="ml-auto flex shrink-0 items-center justify-end gap-1 sm:justify-start sm:gap-1.5">
                        {(newComment.trim() || mainVoice.kind !== "none") && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 rounded-lg px-2 text-[11px] text-gray-400 hover:text-gray-600 sm:h-7 sm:px-2.5 sm:text-xs"
                            onClick={() => {
                              setNewComment("");
                              clearMainVoice();
                            }}
                          >
                            Clear
                          </Button>
                        )}
                        <Button
                          size="sm"
                          onClick={() => handleAddComment()}
                          disabled={
                            (!newComment.trim() &&
                              annotations.length === 0 &&
                              !commentMarker &&
                              mainVoice.kind !== "uploaded" &&
                              mainVoice.kind !== "preview") ||
                            submitting ||
                            mainVoice.kind === "recording"
                          }
                          className="h-6 shrink-0 gap-1 rounded-lg bg-gray-900 px-2.5 text-[11px] text-white hover:bg-gray-800 whitespace-nowrap sm:h-7 sm:gap-1.5 sm:px-3 sm:text-xs"
                        >
                          {submitting ? (
                            <Loader2 className="h-2.5 w-2.5 animate-spin sm:h-3 sm:w-3" />
                          ) : (
                            <Send className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3" />
                          )}
                          Send
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile comments sheet */}
          {isMobile && (
            <Sheet open={!sidebarCollapsed} onOpenChange={(open) => setSidebarCollapsed(!open)}>
              <SheetContent side="bottom" className="h-[60vh] p-0 rounded-t-2xl bg-white">
                <div className="flex h-full flex-col bg-white">
                  {/* Sheet header */}
                  <div className="border-b border-[#E4E7EB] px-5 py-3 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[13px] font-medium tracking-tight text-gray-900">Comments</h3>
                      <span className="text-[11px] text-gray-400 bg-gray-100/80 rounded-full px-2 py-0.5 font-medium">
                        {comments.length}
                      </span>
                    </div>
                    <button
                      onClick={() => setSidebarCollapsed(true)}
                      className="h-7 w-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Comments list */}
                  <ScrollArea className="flex-1 min-h-0 min-w-0">
                    <div className="min-w-0 p-3 space-y-2">
                      {filteredComments.map((comment) => {
                        const commentNumber = comments.indexOf(comment) + 1;
                        return (
                          <div
                            key={comment.id}
                            className={cn(
                              "group relative min-w-0 rounded-lg border border-[#E4E7EB] transition-all cursor-pointer p-3",
                              selectedComments.has(comment.id)
                                ? "border-primary/40 ring-1 ring-primary/20 bg-primary/6"
                                : "bg-white",
                              comment.resolved && "opacity-60"
                            )}
                            onClick={(e) => handleCommentClick(comment, e)}
                          >
                            <div className="flex min-w-0 items-center gap-2 mb-1">
                              <Avatar className="h-6 w-6">
                                <AvatarImage src={comment.reviewer?.avatar_url} />
                                <AvatarFallback className="bg-gray-200 text-[9px] font-medium text-gray-700">
                                  {getReviewerInitial(comment)}
                                </AvatarFallback>
                              </Avatar>
                              <span className="min-w-0 text-[12px] font-medium text-gray-900 truncate">{getReviewerName(comment)}</span>
                              <span className="text-[10px] text-gray-400 ml-auto shrink-0">#{commentNumber}</span>
                            </div>
                            <div className="min-w-0 text-[12px] text-gray-600 space-y-1">
                              {comment.voice_note_url ? (
                                <VoiceNoteInlinePlayer
                                  src={comment.voice_note_url}
                                  durationSec={comment.voice_note_duration_sec}
                                  size="compact"
                                  playbackAuth={voiceNotePlaybackAuth}
                                />
                              ) : null}
                              {comment.content.trim() ? (
                                <p className="line-clamp-2 whitespace-pre-wrap break-words">{comment.content}</p>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </ScrollArea>

                  {/* Mobile comment input */}
                  <div
                    className="relative z-30 border-t border-[#E4E7EB] p-3 shrink-0 space-y-2 isolate pointer-events-auto"
                    data-review-comment-composer
                    onPointerDown={(e) => {
                      if (e.pointerType === "mouse" && e.button !== 0) return;
                      const el = e.target as HTMLElement;
                      if (el.closest?.('button, a, audio, textarea, input, select, [role="slider"]')) return;
                      const ta = mainReviewCommentTextareaRef.current;
                      if (!ta || ta.disabled) return;
                      closeDrawingTools();
                      e.preventDefault();
                      e.stopPropagation();
                      ta.focus({ preventScroll: true });
                    }}
                  >
                    {!viewOnly && mainVoice.kind === "preview" && (
                      <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-[#E4E7EB] bg-white p-2 sm:flex-row sm:items-center">
                        <audio
                          src={mainVoice.previewUrl}
                          controls
                          className="h-8 min-h-8 min-w-0 w-full max-w-full sm:max-w-[min(100%,280px)]"
                        />
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 text-xs"
                            onClick={() => void attachMainVoice()}
                            disabled={voiceUploadBusy}
                          >
                            {voiceUploadBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : "Attach"}
                          </Button>
                          <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={clearMainVoice}>
                            Discard
                          </Button>
                        </div>
                      </div>
                    )}
                    {!viewOnly && mainVoice.kind !== "preview" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {mainVoice.kind === "none" && (
                          <button
                            type="button"
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4E7EB] text-gray-500",
                              voiceUploadBusy && "pointer-events-none opacity-50",
                            )}
                            onClick={() => void startVoiceRecording("main")}
                            disabled={voiceUploadBusy || submitting}
                            aria-label="Record voice note"
                          >
                            <Mic className="h-4 w-4" />
                          </button>
                        )}
                        {mainVoice.kind === "recording" && (
                          <>
                            <div className="flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                              <span className="text-[11px] font-medium text-red-600 tabular-nums">
                                {Math.floor(voiceRecordElapsed / 60)}:{String(voiceRecordElapsed % 60).padStart(2, "0")}
                              </span>
                            </div>
                            <Button type="button" size="sm" variant="outline" className="h-8 text-xs border-red-200 text-red-600 hover:bg-red-50" onClick={stopVoiceRecording}>
                              Stop
                            </Button>
                          </>
                        )}
                        {mainVoice.kind === "uploaded" && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-[11px] text-primary">
                            <Mic className="h-3 w-3" />
                            Voice attached
                            <button type="button" className="text-primary/70" onClick={clearMainVoice} aria-label="Remove voice">
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex gap-2 items-end">
                      <Textarea
                        ref={mainReviewCommentTextareaRef}
                        placeholder="Add a comment..."
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          closeDrawingTools();
                          queueMicrotask(() => {
                            const ta = mainReviewCommentTextareaRef.current;
                            if (ta && !ta.disabled) ta.focus({ preventScroll: true });
                          });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            if (!submitting) handleAddComment();
                          }
                        }}
                        rows={3}
                        autoComplete="off"
                        className="flex-1 min-h-[4.5rem] max-h-32 resize-y text-sm bg-white border-[#E4E7EB] focus-visible:ring-2 focus-visible:ring-primary/25"
                      />
                      <Button
                        size="icon"
                        onClick={() => handleAddComment()}
                        disabled={
                          (!newComment.trim() &&
                            annotations.length === 0 &&
                            !commentMarker &&
                            mainVoice.kind !== "uploaded" &&
                            mainVoice.kind !== "preview") ||
                          submitting ||
                          mainVoice.kind === "recording"
                        }
                        className="h-9 w-9 bg-gray-900 hover:bg-gray-800"
                      >
                        {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      </Button>
                    </div>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          )}

          {/* AI Panel — same structure as dashboard-layout.tsx (hidden for guests) */}
          {!guestMode && (
            <div className={cn(
              "shrink-0 transition-all duration-300 ease-in-out overflow-hidden",
              showAiChat ? "w-[340px] ml-2" : "w-0 ml-0"
            )}>
              <div className="w-[340px] h-full rounded-2xl overflow-hidden bg-white shadow-[0_8px_40px_-8px_rgba(0,0,0,0.12),0_0_0_1px_rgba(0,0,0,0.04)]">
                <ReviewAiPanel isVideo={!!isVideo} />
              </div>
            </div>
          )}
        </div>
      </FocusScope>

      {viewOnly && (
        <SaveToDriveModal
          open={showSaveToDrive}
          onOpenChange={setShowSaveToDrive}
          projectId={projectId}
          file={{
            name: file.name,
            url: (videoAttachmentDirectUrl ?? displayUrl) ?? undefined,
            mimeType: fileMimeType,
          }}
          fileNamePrefix="Reviewed - "
          onSaved={async (folderId, fileName, savedFileId) => {
            setSavingReview(true);
            try {
              const saveHeaders = await getAuthHeaders();
              if (savedFileId) {
                const allReviews = [...localComments];
                if (annotations.length > 0 || newComment.trim()) {
                  allReviews.push({
                    id: `local-final`,
                    content: newComment.trim() || "Added annotations",
                    timestamp_seconds: hasTimestamps ? (annotationTimestamp ?? currentTime) : undefined,
                    resolved: false,
                    created_at: new Date().toISOString(),
                    annotations: annotations.length > 0 ? annotations.map((a) => ({
                      id: `ann-${Date.now()}-${Math.random()}`,
                      type: a.type,
                      color: a.color,
                      stroke_width: 3,
                      points: a.points,
                    })) : undefined,
                  });
                }
                for (const review of allReviews) {
                  await apiFetch(
                    `/api/projects/${projectId}/drive/files/${savedFileId}/reviews`,
                    {
                      method: "POST",
                      credentials: "include",
                      body: JSON.stringify({
                        content: review.content,
                        timestamp_seconds: review.timestamp_seconds,
                        annotations: review.annotations?.map((a) => ({
                          type: a.type,
                          color: a.color,
                          strokeWidth: a.stroke_width,
                          points: a.points,
                        })),
                      }),
                    }
                  );
                }
              }

              if (channelId && messageId && savedFileId) {
                const reviewMessage = `🔍 REVIEW_NOTIFICATION:${savedFileId}`;

                const replyResponse = await fetch(
                  `/api/projects/${projectId}/chat/channels/${channelId}/messages/${messageId}/reply`,
                  {
                    method: "POST",
                    headers: saveHeaders,
                    body: JSON.stringify({
                      content: reviewMessage,
                      isSystemMessage: true,
                      reviewFileId: savedFileId,
                    }),
                  }
                );

                if (!replyResponse.ok) {
                  console.error("Failed to post reply");
                }

                toast({
                  title: "Review saved!",
                  description: "Your review has been saved to Drive.",
                });
              } else if (videoContext?.videoId && savedFileId) {
                const commentContent = `🔍 New review saved: [View in Drive](/projects/${projectId}/drive?file=${savedFileId}&review=true)`;

                const commentResponse = await fetch(
                  `/api/projects/${projectId}/videos/${videoContext.videoId}/comments`,
                  {
                    method: "POST",
                    headers: saveHeaders,
                    body: JSON.stringify({
                      content: commentContent,
                    }),
                  }
                );

                if (!commentResponse.ok) {
                  console.error("Failed to post video comment");
                }

                toast({
                  title: "Review saved!",
                  description: "Your review has been saved to Drive and linked to the card.",
                });
              } else {
                toast({
                  title: "Saved to Drive",
                  description: "Your review has been saved. Open it from Drive to see your annotations.",
                });
              }

              setAnnotations([]);
              setNewComment("");
              clearMainVoice();
              setAnnotationHistory([]);
              setHistoryIndex(-1);
              setComments([]);
              onClose();
            } catch (error) {
              console.error("Error saving review:", error);
              toast({
                title: "Saved to Drive",
                description: "File saved, but couldn't save all annotations.",
              });
              clearMainVoice();
              onClose();
            } finally {
              setSavingReview(false);
            }
          }}
        />
      )}

      {/* Share Review Modal */}
      {!guestMode && !viewOnly && (
        <ShareReviewModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          fileId={file.id}
          fileName={file.name}
          projectId={projectId}
          onShareTokenChange={setReviewShareToken}
        />
      )}
    </TooltipProvider>
  );
}
