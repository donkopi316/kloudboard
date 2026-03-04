"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Eraser,
  Undo2,
  Redo2,
  Check,
  Loader2,
  CheckCircle2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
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
} from "lucide-react";
import { cn } from "@/lib/utils";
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
import { SaveToDriveModal } from "@/components/drive/save-to-drive-modal";

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 text-[10px] font-medium bg-muted border rounded text-muted-foreground">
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
    <span className="ml-2 text-muted-foreground/70">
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
}

type DrawingTool = "freehand" | "circle" | "rectangle" | "arrow" | "eraser" | null;

const COLORS = [
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#3b82f6",
  "#8b5cf6",
];

export function ReviewViewer({
  file,
  projectId,
  onClose,
  viewOnly = false,
  onSaveToReview,
  channelId,
  messageId,
  videoContext,
}: ReviewViewerProps) {
  const { toast } = useToast();
  const fileMimeType = file.mimeType || file.mime_type;
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [newComment, setNewComment] = useState("");
  const [selectedTimestamp, setSelectedTimestamp] = useState<number | null>(null);
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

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

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [fitMode, setFitMode] = useState<"fit" | "fill" | "actual">("fit");
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [volume, setVolume] = useState(1);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedComment, setSelectedComment] = useState<string | null>(null);
  const [viewingAnnotations, setViewingAnnotations] = useState<{
    type: string;
    color: string;
    points: { x: number; y: number }[];
  }[] | null>(null);

  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);
  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set());
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showDrawingTools, setShowDrawingTools] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [showSaveToDrive, setShowSaveToDrive] = useState(false);
  const [savingReview, setSavingReview] = useState(false);

  const [isPlacingMarker, setIsPlacingMarker] = useState(false);
  const [markerMode, setMarkerMode] = useState<"click" | "region">("click");
  const [commentMarker, setCommentMarker] = useState<{ x: number; y: number; width?: number; height?: number } | null>(null);
  const [isDrawingRegion, setIsDrawingRegion] = useState(false);
  const [regionStart, setRegionStart] = useState<{ x: number; y: number } | null>(null);

  const [commentFilter, setCommentFilter] = useState<{
    annotations: boolean;
    hasLocation: boolean;
    completed: boolean;
    incomplete: boolean;
  }>({ annotations: false, hasLocation: false, completed: false, incomplete: false });
  const [commentSort, setCommentSort] = useState<'timecode' | 'oldest' | 'newest' | 'commenter' | 'completed'>('timecode');
  const [commentSearch, setCommentSearch] = useState('');
  const [showCommentSearch, setShowCommentSearch] = useState(false);

  const isVideo = fileMimeType?.startsWith("video/");
  const isImage = fileMimeType?.startsWith("image/");

  const [resolvedMediaUrl, setResolvedMediaUrl] = useState<string | null>(null);
  useEffect(() => {
    const needUrl = (isImage || isVideo) && !file.url && projectId && file.id;
    if (!needUrl) return;
    let cancelled = false;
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
        if (data?.file?.url) setResolvedMediaUrl(data.file.url);
      }
    })();
    return () => { cancelled = true; };
  }, [isImage, isVideo, file.id, file.url, projectId]);

  const displayUrl = file.url || resolvedMediaUrl;
  const driveSourceUrl = file.sourceUrlForDrive || file.url || resolvedMediaUrl || undefined;

  const localComments = viewOnly ? comments.filter(c => c.id.startsWith("local-")) : [];
  const hasUnsavedChanges = annotations.length > 0 || newComment.trim().length > 0 || localComments.length > 0;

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
      setDrawingTool(drawingTool === tool ? null : tool);
      setShowDrawingTools(true);
    }
  };

  const closeDrawingTools = () => {
    setShowDrawingTools(false);
    setDrawingTool(null);
  };

  const handleClose = () => {
    if (hasUnsavedChanges) {
      setShowDiscardDialog(true);
    } else {
      onClose();
    }
  };

  const handleCommentClick = (comment: ReviewComment) => {
    if (selectedComment === comment.id) {
      setSelectedComment(null);
      setViewingAnnotations(null);
    } else {
      setSelectedComment(comment.id);
      if (comment.annotations && comment.annotations.length > 0) {
        setViewingAnnotations(comment.annotations.map(a => ({
          type: a.type,
          color: a.color,
          points: a.points,
        })));
      } else {
        setViewingAnnotations(null);
      }
    }
  };

  const isMac = typeof window !== "undefined" && navigator.platform.includes("Mac");
  const modKey = isMac ? "⌘" : "Ctrl";

  const handleZoomIn = () => setZoom((z) => Math.min(z * 1.25, 5));
  const handleZoomOut = () => setZoom((z) => Math.max(z / 1.25, 0.25));
  const handleResetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };
  const handleFitToScreen = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setFitMode("fit");
  };

  const handlePanStart = (e: React.MouseEvent) => {
    if (drawingTool) return;
    setIsPanning(true);
    setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handlePanMove = (e: React.MouseEvent) => {
    if (!isPanning || drawingTool) return;
    setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
  };

  const handlePanEnd = () => {
    setIsPanning(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      setZoom((z) => Math.min(Math.max(z * delta, 0.25), 5));
    }
  };

  const skipBackward = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 5);
    }
  };

  const skipForward = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.min(duration, videoRef.current.currentTime + 5);
    }
  };

  const cyclePlaybackSpeed = () => {
    const speeds = [0.5, 1, 1.5, 2];
    const currentIndex = speeds.indexOf(playbackSpeed);
    const nextIndex = (currentIndex + 1) % speeds.length;
    setPlaybackSpeed(speeds[nextIndex]);
    if (videoRef.current) {
      videoRef.current.playbackRate = speeds[nextIndex];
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

  const handleDownload = () => {
    if (displayUrl) {
      const a = document.createElement("a");
      a.href = displayUrl;
      a.download = file.name;
      a.click();
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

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
            if (isImage || isVideo) selectDrawingTool("freehand");
            else toggleFullscreen();
          }
          break;
        case "c":
          if (!e.ctrlKey && !e.metaKey && (isImage || isVideo)) {
            selectDrawingTool("circle");
          }
          break;
        case "r":
          if (!e.ctrlKey && !e.metaKey && (isImage || isVideo)) {
            selectDrawingTool("rectangle");
          }
          break;
        case "a":
          if (!e.ctrlKey && !e.metaKey && (isImage || isVideo)) {
            selectDrawingTool("arrow");
          }
          break;
        case "e":
          if (isImage || isVideo) selectDrawingTool("eraser");
          break;
        case "Escape":
          if (showDiscardDialog) {
            setShowDiscardDialog(false);
          } else if (showDrawingTools) {
            closeDrawingTools();
          } else if (drawingTool) {
            setDrawingTool(null);
          } else if (hasUnsavedChanges) {
            setShowDiscardDialog(true);
          } else {
            onClose();
          }
          break;
        case "z":
          if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
            handleRedo();
          } else if (e.ctrlKey || e.metaKey) {
            handleUndo();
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
            handleResetZoom();
          }
          break;
        case "?":
          setShowShortcuts(true);
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isVideo, isImage, drawingTool, isPlaying, isMuted]);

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
          return {
            ...item,
            reviewer: {
              user_id: uid || item.reviewer?.user_id || "",
              full_name: (item.reviewer?.full_name && item.reviewer.full_name !== "Unknown" ? item.reviewer.full_name : null) || user?.full_name || undefined,
              email: item.reviewer?.email || user?.email || undefined,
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

  const fetchReviews = useCallback(async () => {
    if (viewOnly) {
      setLoading(false);
      return;
    }
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(
        `/api/projects/${projectId}/drive/files/${file.id}/reviews`,
        { credentials: "include", headers }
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
  }, [projectId, file.id, viewOnly, getAuthHeaders, nestReplies, enrichCommentsWithUsers]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleTimeUpdate = () => setCurrentTime(video.currentTime);
    const handleLoadedMetadata = () => setDuration(video.duration);
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);

    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);

    return () => {
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
    };
  }, []);

  const getCanvasCoordinates = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    };
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isPlacingMarker) {
      const coords = getCanvasCoordinates(e);
      if (markerMode === "click") {
        setCommentMarker({ x: coords.x, y: coords.y });
        setIsPlacingMarker(false);
      } else if (markerMode === "region") {
        setIsDrawingRegion(true);
        setRegionStart(coords);
      }
      return;
    }

    if (!drawingTool) return;
    setIsDrawing(true);
    const coords = getCanvasCoordinates(e);
    setCurrentPath([coords]);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isDrawingRegion && regionStart) {
      const coords = getCanvasCoordinates(e);
      const width = Math.abs(coords.x - regionStart.x);
      const height = Math.abs(coords.y - regionStart.y);
      const x = Math.min(coords.x, regionStart.x);
      const y = Math.min(coords.y, regionStart.y);
      setCommentMarker({ x, y, width, height });
      return;
    }

    if (!isDrawing || !drawingTool) return;
    const coords = getCanvasCoordinates(e);
    setCurrentPath((prev) => [...prev, coords]);
  };

  const handleCanvasMouseUp = () => {
    if (isDrawingRegion) {
      setIsDrawingRegion(false);
      setRegionStart(null);
      setIsPlacingMarker(false);
      return;
    }

    if (!isDrawing || !drawingTool || currentPath.length === 0) return;
    setIsDrawing(false);

    if (drawingTool === "eraser") {
      const newAnnotations = annotations.filter((ann) => {
        return !ann.points.some((p) =>
          currentPath.some(
            (ep) => Math.abs(p.x - ep.x) < 5 && Math.abs(p.y - ep.y) < 5
          )
        );
      });
      setAnnotations(newAnnotations);
    } else {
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
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const drawAnnotation = (ann: { type: string; color: string; strokeWidth?: number; points: { x: number; y: number }[] }) => {
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = ann.strokeWidth || 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (ann.type === "freehand" && ann.points.length > 0) {
        ctx.beginPath();
        const startX = (ann.points[0].x / 100) * canvas.width;
        const startY = (ann.points[0].y / 100) * canvas.height;
        ctx.moveTo(startX, startY);
        ann.points.forEach((p) => {
          ctx.lineTo((p.x / 100) * canvas.width, (p.y / 100) * canvas.height);
        });
        ctx.stroke();
      } else if (ann.type === "circle" && ann.points.length >= 2) {
        const start = ann.points[0];
        const end = ann.points[ann.points.length - 1];
        const centerX = ((start.x + end.x) / 2 / 100) * canvas.width;
        const centerY = ((start.y + end.y) / 2 / 100) * canvas.height;
        const radiusX = (Math.abs(end.x - start.x) / 2 / 100) * canvas.width;
        const radiusY = (Math.abs(end.y - start.y) / 2 / 100) * canvas.height;
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, 2 * Math.PI);
        ctx.stroke();
      } else if (ann.type === "rectangle" && ann.points.length >= 2) {
        const start = ann.points[0];
        const end = ann.points[ann.points.length - 1];
        const x = (Math.min(start.x, end.x) / 100) * canvas.width;
        const y = (Math.min(start.y, end.y) / 100) * canvas.height;
        const w = (Math.abs(end.x - start.x) / 100) * canvas.width;
        const h = (Math.abs(end.y - start.y) / 100) * canvas.height;
        ctx.strokeRect(x, y, w, h);
      } else if (ann.type === "arrow" && ann.points.length >= 2) {
        const start = ann.points[0];
        const end = ann.points[ann.points.length - 1];
        const startX = (start.x / 100) * canvas.width;
        const startY = (start.y / 100) * canvas.height;
        const endX = (end.x / 100) * canvas.width;
        const endY = (end.y / 100) * canvas.height;

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        const angle = Math.atan2(endY - startY, endX - startX);
        const headLength = 15;
        ctx.beginPath();
        ctx.moveTo(endX, endY);
        ctx.lineTo(
          endX - headLength * Math.cos(angle - Math.PI / 6),
          endY - headLength * Math.sin(angle - Math.PI / 6)
        );
        ctx.moveTo(endX, endY);
        ctx.lineTo(
          endX - headLength * Math.cos(angle + Math.PI / 6),
          endY - headLength * Math.sin(angle + Math.PI / 6)
        );
        ctx.stroke();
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

    if (commentMarker) {
      if (commentMarker.width && commentMarker.height) {
        const x = (commentMarker.x / 100) * canvas.width;
        const y = (commentMarker.y / 100) * canvas.height;
        const w = (commentMarker.width / 100) * canvas.width;
        const h = (commentMarker.height / 100) * canvas.height;

        ctx.fillStyle = "rgba(239, 68, 68, 0.15)";
        ctx.fillRect(x, y, w, h);

        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
      } else {
        const x = (commentMarker.x / 100) * canvas.width;
        const y = (commentMarker.y / 100) * canvas.height;
        const scale = 1.5;
        const iconSize = 24 * scale;

        const offsetX = x - (iconSize / 2);
        const offsetY = y - iconSize + 2;

        ctx.save();
        ctx.translate(offsetX, offsetY);
        ctx.scale(scale, scale);

        ctx.beginPath();
        ctx.moveTo(20, 10);
        ctx.bezierCurveTo(20, 16, 12, 22, 12, 22);
        ctx.bezierCurveTo(12, 22, 4, 16, 4, 10);
        ctx.arc(12, 10, 8, Math.PI, 0, false);
        ctx.closePath();

        ctx.fillStyle = "#ef4444";
        ctx.fill();
        ctx.strokeStyle = "#dc2626";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(12, 10, 3, 0, 2 * Math.PI);
        ctx.fillStyle = "#ffffff";
        ctx.fill();

        ctx.restore();
      }
    }

    if (selectedComment) {
      const selectedCommentData = comments.find(c => c.id === selectedComment);
      if (selectedCommentData && selectedCommentData.position_x != null && selectedCommentData.position_y != null) {
        const x = ((selectedCommentData.position_x || 0) / 100) * canvas.width;
        const y = ((selectedCommentData.position_y || 0) / 100) * canvas.height;

        if (selectedCommentData.marker_width && selectedCommentData.marker_height) {
          const w = (selectedCommentData.marker_width / 100) * canvas.width;
          const h = (selectedCommentData.marker_height / 100) * canvas.height;

          ctx.fillStyle = "rgba(239, 68, 68, 0.15)";
          ctx.fillRect(x, y, w, h);

          ctx.strokeStyle = "#ef4444";
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, w, h);
        } else {
          const scale = 1.5;
          const iconSize = 24 * scale;

          const offsetX = x - (iconSize / 2);
          const offsetY = y - iconSize + 2;

          ctx.save();
          ctx.translate(offsetX, offsetY);
          ctx.scale(scale, scale);

          ctx.beginPath();
          ctx.moveTo(20, 10);
          ctx.bezierCurveTo(20, 16, 12, 22, 12, 22);
          ctx.bezierCurveTo(12, 22, 4, 16, 4, 10);
          ctx.arc(12, 10, 8, Math.PI, 0, false);
          ctx.closePath();

          ctx.fillStyle = "#ef4444";
          ctx.fill();
          ctx.strokeStyle = "#dc2626";
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(12, 10, 3, 0, 2 * Math.PI);
          ctx.fillStyle = "#ffffff";
          ctx.fill();

          ctx.restore();
        }
      }
    }
  }, [annotations, currentPath, isDrawing, drawingTool, drawingColor, strokeWidth, viewingAnnotations, commentMarker, comments, selectedComment, showAnnotations]);

  const togglePlayPause = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.pause();
    } else {
      console.log("[Sound] ReviewViewer: video.play()");
      video.play();
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(!isMuted);
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const video = videoRef.current;
    if (!video) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const pos = (e.clientX - rect.left) / rect.width;
    video.currentTime = pos * duration;
  };

  const jumpToTimestamp = (timestamp: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = timestamp;
    setSelectedTimestamp(timestamp);
  };

  const handleAddComment = async () => {
    if (!newComment.trim() && annotations.length === 0 && !commentMarker) return;

    setSubmitting(true);
    try {
      if (viewOnly) {
        const localComment: ReviewComment = {
          id: `local-${Date.now()}`,
          content: newComment.trim() || (annotations.length > 0 ? "Added annotations" : commentMarker ? "Marked location" : ""),
          timestamp_seconds: isVideo ? currentTime : undefined,
          position_x: commentMarker?.x,
          position_y: commentMarker?.y,
          marker_width: commentMarker?.width,
          marker_height: commentMarker?.height,
          resolved: false,
          created_at: new Date().toISOString(),
          annotations: annotations.length > 0 ? annotations.map((a) => ({
            id: `ann-${Date.now()}-${Math.random()}`,
            type: a.type,
            color: a.color,
            stroke_width: 3,
            points: a.points,
          })) : undefined,
        };
        setComments((prev) => [...prev, localComment]);
        setNewComment("");
        setAnnotations([]);
        setAnnotationHistory([]);
        setHistoryIndex(-1);
        setDrawingTool(null);
        setCommentMarker(null);
        toast({
          title: "Annotation added",
          description: "Note: This is a preview only and won't be saved. Save the file to Drive first to persist reviews.",
        });
        setSubmitting(false);
        return;
      }

      const headers = await getAuthHeaders();
      const response = await fetch(
        `/api/projects/${projectId}/drive/files/${file.id}/reviews`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            content: newComment.trim() || (annotations.length > 0 ? "Added annotations" : commentMarker ? "Marked location" : ""),
            timestamp_seconds: isVideo ? currentTime : null,
            position_x: commentMarker?.x,
            position_y: commentMarker?.y,
            marker_width: commentMarker?.width,
            marker_height: commentMarker?.height,
            annotations: annotations.length > 0 ? annotations.map((a) => ({
              type: a.type,
              color: a.color,
              strokeWidth: 3,
              points: a.points,
            })) : undefined,
          }),
        }
      );

      if (!response.ok) throw new Error("Failed to add comment");

      const data = await response.json();
      const [enrichedReview] = await enrichCommentsWithUsers([data.review]);
      setComments((prev) => [...prev, enrichedReview]);
      setNewComment("");
      setAnnotations([]);
      setAnnotationHistory([]);
      setHistoryIndex(-1);
      setDrawingTool(null);
      setCommentMarker(null);

      toast({
        title: "Comment added",
        description: "Your review has been saved",
      });
    } catch (error) {
      console.error("Error adding comment:", error);
      toast({
        title: "Error",
        description: "Failed to add comment",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveComment = async (commentId: string) => {
    // Local-only comments in view-only mode should not hit the API
    const isLocalComment = commentId.startsWith("local-");
    if (viewOnly || isLocalComment) {
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, resolved: true } : c))
      );
      return;
    }

    setComments((prev) =>
      prev.map((c) => (c.id === commentId ? { ...c, resolved: true } : c))
    );
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(
        `/api/projects/${projectId}/drive/files/${file.id}/reviews/${commentId}`,
        { method: "PATCH", headers, body: JSON.stringify({ resolved: true }) }
      );
      if (!response.ok) throw new Error("Failed to resolve");
      toast({ title: "Comment resolved" });
    } catch (error) {
      console.error("Error resolving comment:", error);
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, resolved: false } : c))
      );
      toast({
        title: "Error",
        description: "Failed to resolve comment",
        variant: "destructive",
      });
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    const prevComments = comments;

    // Local-only comments in view-only mode should be removed client-side only
    const isLocalComment = commentId.startsWith("local-");
    if (viewOnly || isLocalComment) {
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      return;
    }

    setComments((prev) => prev.filter((c) => c.id !== commentId));
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(
        `/api/projects/${projectId}/drive/files/${file.id}/reviews/${commentId}`,
        { method: "DELETE", headers }
      );
      if (!response.ok) throw new Error("Failed to delete");
      toast({ title: "Comment deleted" });
    } catch (error) {
      console.error("Error deleting comment:", error);
      setComments(prevComments);
      toast({
        title: "Error",
        description: "Failed to delete comment",
        variant: "destructive",
      });
    }
  };

  const handleReply = async (parentId: string) => {
    if (!replyContent.trim()) return;

    setSubmittingReply(true);
    try {
      // In view-only mode (or for local-only comments), store replies client-side only
      const isLocalParent = parentId.startsWith("local-");
      if (viewOnly || isLocalParent) {
        const localReply: ReviewComment = {
          id: `local-reply-${Date.now()}`,
          content: replyContent.trim(),
          resolved: false,
          created_at: new Date().toISOString(),
          parent_id: parentId,
        };

        setComments((prev) =>
          prev.map((c) => {
            if (c.id === parentId) {
              return {
                ...c,
                replies: [...(c.replies || []), localReply],
              };
            }
            return c;
          })
        );
      } else {
        const replyHeaders = await getAuthHeaders();
        const response = await fetch(
          `/api/projects/${projectId}/drive/files/${file.id}/reviews`,
          {
            method: "POST",
            headers: replyHeaders,
            body: JSON.stringify({
              content: replyContent.trim(),
              parent_id: parentId,
            }),
          }
        );

        if (!response.ok) throw new Error("Failed to add reply");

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
      }

      setReplyContent("");
      setReplyingTo(null);

      setExpandedComments((prev) => new Set([...prev, parentId]));

      toast({
        title: "Reply added",
        description: "Your reply has been posted",
      });
    } catch (error) {
      console.error("Error adding reply:", error);
      toast({
        title: "Error",
        description: "Failed to add reply",
        variant: "destructive",
      });
    } finally {
      setSubmittingReply(false);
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
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const getReviewerName = (comment: ReviewComment) => {
    return comment.reviewer?.full_name || comment.reviewer?.email?.split("@")[0] || "Unknown";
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

  const hasActiveFilters = commentFilter.annotations || commentFilter.hasLocation || commentFilter.completed || commentFilter.incomplete;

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
    if (commentFilter.hasLocation) {
      result = result.filter(c => c.position_x != null && c.position_y != null);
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

  return (
    <TooltipProvider delayDuration={300}>
      <div className="fixed inset-0 z-[100] flex flex-col bg-black/80 backdrop-blur-sm">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 bg-white">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleClose}
              className="text-gray-500 hover:text-gray-900 hover:bg-gray-100"
            >
              <X className="h-5 w-5" />
            </Button>
            <div>
              <h2 className="text-sm font-medium text-gray-900">{file.name}</h2>
              <p className="text-xs text-gray-500">
                {isVideo ? "Video Review" : "Image Review"}
                {zoom !== 1 && ` • ${Math.round(zoom * 100)}%`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-gray-100 rounded-lg px-2 py-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleZoomOut}
                  className="h-7 w-7 text-gray-500 hover:text-gray-900 hover:bg-gray-200"
                >
                  <ZoomOut className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Zoom Out</TooltipContent>
            </Tooltip>

            <span className="text-xs text-gray-600 w-12 text-center">
              {Math.round(zoom * 100)}%
            </span>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleZoomIn}
                  className="h-7 w-7 text-gray-500 hover:text-gray-900 hover:bg-gray-200"
                >
                  <ZoomIn className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Zoom In</TooltipContent>
            </Tooltip>

            <div className="h-4 w-px bg-gray-300 mx-1" />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleFitToScreen}
                  className="h-7 w-7 text-gray-500 hover:text-gray-900 hover:bg-gray-200"
                >
                  <Maximize2 className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Fit to Screen</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleResetZoom}
                  className="h-7 w-7 text-gray-500 hover:text-gray-900 hover:bg-gray-200"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Reset View</TooltipContent>
            </Tooltip>
          </div>

          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowAnnotations(!showAnnotations)}
                  className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                >
                  {showAnnotations ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{showAnnotations ? "Hide Annotations" : "Show Annotations"}</TooltipContent>
            </Tooltip>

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
                variant="dark"
                className="gap-2"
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
                  You have {annotations.length > 0 && `${annotations.length} annotation${annotations.length !== 1 ? 's' : ''}`}
                  {annotations.length > 0 && newComment.trim() && ' and '}
                  {newComment.trim() && 'a comment draft'}
                  {viewOnly
                    ? '. Save to Drive to keep your review and share it with your team.'
                    : ' that will be lost.'}
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="destructive"
                    onClick={() => {
                      setShowDiscardDialog(false);
                      setAnnotations([]);
                      setNewComment("");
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
          </div>
        </div>

        <div className="flex flex-1 min-h-0">
          <div className="flex flex-1 flex-col min-h-0 min-w-0">
            <div
              ref={containerRef}
              className={cn(
                "relative flex-1 overflow-hidden",
                !drawingTool && zoom > 1 && "cursor-grab",
                isPanning && "cursor-grabbing"
              )}
              onWheel={handleWheel}
              onMouseDown={!drawingTool && zoom > 1 ? handlePanStart : undefined}
              onMouseMove={isPanning ? handlePanMove : undefined}
              onMouseUp={handlePanEnd}
              onMouseLeave={handlePanEnd}
            >
              <div className="absolute inset-0 flex items-center justify-center p-8">
                <div
                  className="relative flex items-center justify-center transition-transform duration-100 max-h-full max-w-full"
                  style={{
                    transform: `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`,
                  }}
                >
                  {(isImage || isVideo) && !displayUrl && (
                    <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                      <Loader2 className="h-10 w-10 animate-spin" />
                      <span className="text-sm">Loading…</span>
                    </div>
                  )}
                  {isVideo && displayUrl && (
                    <video
                      ref={videoRef}
                      src={displayUrl}
                      className="max-h-full max-w-full object-contain rounded-lg shadow-2xl"
                      onClick={togglePlayPause}
                    />
                  )}
                  {isImage && displayUrl && (
                    <>
                      <img
                        ref={imageRef}
                        src={displayUrl}
                        alt={file.name}
                        className="max-h-full max-w-full object-contain select-none rounded-lg shadow-2xl"
                        draggable={false}
                      />
                      { }
                      {showAnnotations && (
                        <canvas
                          ref={canvasRef}
                          className={cn(
                            "absolute inset-0 h-full w-full",
                            drawingTool ? "cursor-crosshair" : "",
                            isPlacingMarker ? "cursor-crosshair" : "",
                            !drawingTool && !isPlacingMarker && "pointer-events-none"
                          )}
                          onMouseDown={handleCanvasMouseDown}
                          onMouseMove={handleCanvasMouseMove}
                          onMouseUp={handleCanvasMouseUp}
                          onMouseLeave={handleCanvasMouseUp}
                        />
                      )}
                    </>
                  )}
                </div>

                {isVideo && (
                  <div
                    className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/20 opacity-0 transition-opacity hover:opacity-100"
                    onClick={togglePlayPause}
                  >
                    {!isPlaying && (
                      <div className="rounded-full bg-white/90 p-4 shadow-lg">
                        <Play className="h-8 w-8 text-black" />
                      </div>
                    )}
                  </div>
                )}

                {/* Floating annotation toolbar */}
                {(isImage || isVideo) && (
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2">
                    {/* Drawing options panel - shown when draw mode is active */}
                    {showDrawingTools && (
                      <div className="bg-white rounded-xl shadow-2xl border border-gray-200 p-2.5 flex flex-col gap-2">
                        {/* Tools + Undo/Redo */}
                        <div className="flex items-center gap-1">
                          {([
                            { tool: "arrow" as const, icon: <ArrowRight className="h-4 w-4 -rotate-45" />, label: "Arrow", kbd: "A" },
                            { tool: "freehand" as const, icon: <Pencil className="h-4 w-4" />, label: "Freehand", kbd: "F" },
                            { tool: "rectangle" as const, icon: <Square className="h-4 w-4" />, label: "Rectangle", kbd: "R" },
                            { tool: "eraser" as const, icon: <Eraser className="h-4 w-4" />, label: "Eraser", kbd: "E" },
                          ]).map(({ tool, icon, label, kbd }) => (
                            <Tooltip key={tool}>
                              <TooltipTrigger asChild>
                                <button
                                  onClick={() => selectDrawingTool(tool)}
                                  className={cn(
                                    "h-8 w-8 rounded-lg flex items-center justify-center transition-all",
                                    drawingTool === tool
                                      ? "bg-gray-900 text-white"
                                      : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                                  )}
                                >
                                  {icon}
                                </button>
                              </TooltipTrigger>
                              <TooltipContent className="flex items-center gap-2">{label} <Kbd>{kbd}</Kbd></TooltipContent>
                            </Tooltip>
                          ))}

                          <div className="h-5 w-px bg-gray-200 mx-0.5" />

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                onClick={handleUndo}
                                disabled={historyIndex < 0}
                                className="h-8 w-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-25 disabled:pointer-events-none transition-all"
                              >
                                <Undo2 className="h-4 w-4" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent className="flex items-center gap-1">Undo <Kbd>{modKey}</Kbd><Kbd>Z</Kbd></TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                onClick={handleRedo}
                                disabled={historyIndex >= annotationHistory.length - 1}
                                className="h-8 w-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-25 disabled:pointer-events-none transition-all"
                              >
                                <Redo2 className="h-4 w-4" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent className="flex items-center gap-1">Redo <Kbd>{modKey}</Kbd><Kbd>{isMac ? "⇧" : "Shift"}</Kbd><Kbd>Z</Kbd></TooltipContent>
                          </Tooltip>

                          {annotations.length > 0 && (
                            <span className="text-[11px] text-gray-400 ml-1 tabular-nums">
                              {annotations.length}
                            </span>
                          )}
                        </div>

                        {/* Colors + Stroke sizes */}
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1">
                            {COLORS.map((color) => (
                              <button
                                key={color}
                                onClick={() => setDrawingColor(color)}
                                className={cn(
                                  "h-5 w-5 rounded-full transition-all hover:scale-110",
                                  drawingColor === color
                                    ? "ring-2 ring-offset-1 ring-gray-900 scale-110"
                                    : "ring-1 ring-black/10"
                                )}
                                style={{ backgroundColor: color }}
                              />
                            ))}
                          </div>

                          <div className="h-4 w-px bg-gray-200" />

                          <div className="flex items-center gap-0.5">
                            {[2, 4, 6, 8].map((width) => (
                              <button
                                key={width}
                                onClick={() => setStrokeWidth(width)}
                                className={cn(
                                  "h-6 w-6 rounded flex items-center justify-center transition-all",
                                  strokeWidth === width
                                    ? "bg-gray-100 ring-1 ring-gray-300"
                                    : "hover:bg-gray-50"
                                )}
                              >
                                <div
                                  className="rounded-full bg-gray-900"
                                  style={{
                                    width: `${Math.max(width * 1.5, 3)}px`,
                                    height: `${Math.max(width * 1.5, 3)}px`
                                  }}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Main toolbar bar */}
                    <div className="flex items-center gap-0.5 bg-gray-900/90 backdrop-blur-md rounded-xl shadow-2xl border border-white/10 px-1.5 py-1.5">
                      {/* Draw button */}
                      <Button
                        size="sm"
                        variant="ghost"
                        className={cn(
                          "h-9 shrink-0 gap-2 px-3 rounded-lg transition-all",
                          showDrawingTools || drawingTool
                            ? "bg-white text-gray-900 shadow-sm"
                            : "text-white/70 hover:text-white hover:bg-white/10"
                        )}
                        onClick={() => {
                          if (showDrawingTools) {
                            closeDrawingTools();
                          } else {
                            setShowDrawingTools(true);
                            if (!drawingTool) setDrawingTool("freehand");
                          }
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span className="text-xs font-medium">Draw</span>
                      </Button>

                      <div className="h-5 w-px bg-white/20 mx-0.5" />

                      {/* Region button */}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className={cn(
                              "h-9 w-9 shrink-0 rounded-lg transition-all",
                              ((isPlacingMarker && markerMode === "region") || (commentMarker && commentMarker.width))
                                ? "bg-white text-gray-900 shadow-sm"
                                : "text-white/70 hover:text-white hover:bg-white/10"
                            )}
                            onClick={() => {
                              if (isPlacingMarker && markerMode === "region") {
                                setIsPlacingMarker(false);
                                setCommentMarker(null);
                              } else {
                                setIsPlacingMarker(true);
                                setMarkerMode("region");
                                setCommentMarker(null);
                              }
                            }}
                          >
                            <Square className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Mark Region</TooltipContent>
                      </Tooltip>

                      {/* Pin button */}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className={cn(
                              "h-9 w-9 shrink-0 rounded-lg transition-all",
                              ((isPlacingMarker && markerMode === "click") || (commentMarker && !commentMarker.width))
                                ? "bg-white text-gray-900 shadow-sm"
                                : "text-white/70 hover:text-white hover:bg-white/10"
                            )}
                            onClick={() => {
                              if (isPlacingMarker && markerMode === "click") {
                                setIsPlacingMarker(false);
                                setCommentMarker(null);
                              } else {
                                setIsPlacingMarker(true);
                                setMarkerMode("click");
                                setCommentMarker(null);
                              }
                            }}
                          >
                            <MapPin className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Mark Point</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>
                )}

                {zoom !== 1 && (
                  <div className="absolute bottom-14 left-4 bg-white/90 text-gray-700 text-xs px-3 py-1.5 rounded-full shadow-lg">
                    {Math.round(zoom * 100)}% • Scroll to zoom, drag to pan
                  </div>
                )}
              </div>
            </div>

            {isVideo && (
              <div className="border-t border-white/10 bg-black/40 backdrop-blur-xl px-4 py-3">
                <div className="mb-3">
                  <div
                    className="group relative h-2 cursor-pointer rounded-full bg-white/20"
                    onClick={handleSeek}
                  >
                    <div
                      className="absolute h-full rounded-full bg-primary transition-all"
                      style={{ width: `${(currentTime / duration) * 100}%` }}
                    />

                    {comments.filter(c => c.timestamp_seconds != null).map((comment) => (
                      <div
                        key={comment.id}
                        className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-pointer"
                        style={{ left: `${((comment.timestamp_seconds || 0) / duration) * 100}%` }}
                        onClick={(e) => {
                          e.stopPropagation();
                          jumpToTimestamp(comment.timestamp_seconds || 0);
                        }}
                      >
                        <div
                          className={cn(
                            "h-full w-full rounded-full border-2 border-white bg-purple-500 shadow-lg transition-transform hover:scale-125",
                            selectedTimestamp === comment.timestamp_seconds && "scale-125 ring-2 ring-purple-400"
                          )}
                        />
                      </div>
                    ))}

                    <div
                      className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-lg"
                      style={{ left: `${(currentTime / duration) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={skipBackward}
                          className="h-8 w-8 text-white hover:bg-white/10"
                        >
                          <SkipBack className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Back 5s</TooltipContent>
                    </Tooltip>

                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={togglePlayPause}
                      className="h-10 w-10 text-white hover:bg-white/10"
                    >
                      {isPlaying ? (
                        <Pause className="h-6 w-6" />
                      ) : (
                        <Play className="h-6 w-6" />
                      )}
                    </Button>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={skipForward}
                          className="h-8 w-8 text-white hover:bg-white/10"
                        >
                          <SkipForward className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Forward 5s</TooltipContent>
                    </Tooltip>

                    <div className="h-6 w-px bg-white/20 mx-1" />

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={toggleMute}
                          className="h-8 w-8 text-white hover:bg-white/10"
                        >
                          {isMuted ? (
                            <VolumeX className="h-4 w-4" />
                          ) : (
                            <Volume2 className="h-4 w-4" />
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{isMuted ? "Unmute" : "Mute"}</TooltipContent>
                    </Tooltip>

                    <span className="text-sm text-white/70 ml-2">
                      {formatTime(currentTime)} / {formatTime(duration)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={cyclePlaybackSpeed}
                          className="text-white hover:bg-white/10 text-xs px-2"
                        >
                          {playbackSpeed}x
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Playback Speed</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={toggleFullscreen}
                          className="h-8 w-8 text-white hover:bg-white/10"
                        >
                          {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className={cn(
            "flex flex-col border-l border-[#E4E7EB] bg-white transition-all duration-300 min-h-0",
            sidebarCollapsed ? "w-0 overflow-hidden border-l-0" : "w-[340px]"
          )}>
            {/* Header */}
            <div className="border-b border-[#E4E7EB] px-4 py-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-gray-900">Comments</h3>
                  <span className="text-[11px] text-gray-400 bg-gray-100 rounded-full px-1.5 py-0.5 min-w-[20px] text-center font-medium">
                    {comments.length}
                  </span>
                </div>
                {comments.some(c => !c.resolved) && (
                  <span className="text-[11px] font-medium text-orange-700 bg-orange-100 rounded-full px-2 py-0.5">
                    {comments.filter(c => !c.resolved).length} open
                  </span>
                )}
              </div>
            </div>

            {/* Toolbar Row */}
            <div className="border-b border-[#E4E7EB] px-3 py-1.5 flex items-center justify-between">
              <span className="text-[11px] text-gray-500">
                {hasActiveFilters || commentSearch.trim()
                  ? `${filteredComments.length} of ${comments.length}`
                  : 'All comments'}
              </span>
              <div className="flex items-center gap-0.5">
                {/* Filter */}
                <Popover>
                  <PopoverTrigger asChild>
                    <button className={cn(
                      "h-7 w-7 rounded-md flex items-center justify-center transition-colors",
                      hasActiveFilters ? "text-primary bg-primary/10" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                    )}>
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-52 p-3 space-y-2.5">
                    <p className="text-xs font-medium text-gray-700">Filter by</p>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <Checkbox
                        checked={commentFilter.annotations}
                        onCheckedChange={(v) => setCommentFilter(prev => ({ ...prev, annotations: !!v }))}
                      />
                      <span className="text-xs text-gray-600">Annotations</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <Checkbox
                        checked={commentFilter.hasLocation}
                        onCheckedChange={(v) => setCommentFilter(prev => ({ ...prev, hasLocation: !!v }))}
                      />
                      <span className="text-xs text-gray-600">Has location marker</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <Checkbox
                        checked={commentFilter.completed}
                        onCheckedChange={(v) => setCommentFilter(prev => ({ ...prev, completed: !!v }))}
                      />
                      <span className="text-xs text-gray-600">Completed</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <Checkbox
                        checked={commentFilter.incomplete}
                        onCheckedChange={(v) => setCommentFilter(prev => ({ ...prev, incomplete: !!v }))}
                      />
                      <span className="text-xs text-gray-600">Incomplete</span>
                    </label>
                    {hasActiveFilters && (
                      <button
                        className="text-[11px] text-primary hover:underline mt-1"
                        onClick={() => setCommentFilter({ annotations: false, hasLocation: false, completed: false, incomplete: false })}
                      >
                        Clear filters
                      </button>
                    )}
                  </PopoverContent>
                </Popover>

                {/* Sort */}
                <Popover>
                  <PopoverTrigger asChild>
                    <button className={cn(
                      "h-7 w-7 rounded-md flex items-center justify-center transition-colors",
                      commentSort !== 'timecode' ? "text-primary bg-primary/10" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                    )}>
                      <ArrowUpDown className="h-3.5 w-3.5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-44 p-1.5">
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
                        onClick={() => setCommentSort(opt.value)}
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
                    "h-7 w-7 rounded-md flex items-center justify-center transition-colors",
                    showCommentSearch ? "text-primary bg-primary/10" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                  )}
                  onClick={() => {
                    setShowCommentSearch(!showCommentSearch);
                    if (showCommentSearch) setCommentSearch('');
                  }}
                >
                  <Search className="h-3.5 w-3.5" />
                </button>

                {/* More menu */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="h-7 w-7 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors">
                      <MoreVertical className="h-3.5 w-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={handleCopyComments}>
                      <Copy className="h-4 w-4 mr-2" />
                      Copy Comments
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handlePasteComment}>
                      <ClipboardPaste className="h-4 w-4 mr-2" />
                      Paste Comment
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleExportComments}>
                      <FileSpreadsheet className="h-4 w-4 mr-2" />
                      Export as CSV
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            {/* Inline Search Bar */}
            {showCommentSearch && (
              <div className="border-b border-[#E4E7EB] px-3 py-2 flex items-center gap-2">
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
                  className="text-[11px] text-gray-500 hover:text-gray-700 shrink-0"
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
            <ScrollArea className="flex-1">
              <div className="p-3 space-y-2">
                {loading ? (
                  /* Skeleton loading - card style */
                  <div className="space-y-2">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="rounded-lg border border-[#E4E7EB] p-3 space-y-2.5 animate-pulse">
                        <div className="flex items-center gap-2">
                          <div className="h-6 w-6 rounded-full bg-gray-200 shrink-0" />
                          <div className="h-3 w-20 rounded bg-gray-200" />
                          <div className="h-3 w-12 rounded bg-gray-100 ml-auto" />
                        </div>
                        <div className="space-y-1.5">
                          <div className="h-3 w-full rounded bg-gray-100" />
                          <div className="h-3 w-3/4 rounded bg-gray-100" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredComments.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <div className="mb-2 rounded-full bg-gray-100 p-3">
                      <MessageSquare className="h-6 w-6 text-gray-400" />
                    </div>
                    {hasActiveFilters || commentSearch.trim() ? (
                      <>
                        <p className="text-sm text-gray-600">No matching comments</p>
                        <p className="text-xs text-gray-400">Try adjusting your filters or search</p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm text-gray-600">No comments yet</p>
                        <p className="text-xs text-gray-400">
                          {isImage ? "Draw on the image and add a comment" : "Add a comment at any timestamp"}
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
                          "group rounded-lg border transition-all cursor-pointer",
                          selectedComment === comment.id
                            ? "border-primary/40 ring-1 ring-primary/20 bg-primary/[0.02]"
                            : "border-[#E4E7EB] hover:border-gray-300 hover:shadow-sm",
                          comment.resolved && "opacity-60"
                        )}
                        onClick={() => handleCommentClick(comment)}
                      >
                        <div className="p-3">
                          {/* Row 1: Avatar + Name + Time ... #N + Globe */}
                          <div className="flex items-center gap-2 mb-1.5">
                            <Avatar className="h-6 w-6">
                              <AvatarImage src={comment.reviewer?.avatar_url} />
                              <AvatarFallback className="bg-blue-600 text-[10px] text-white">
                                {getReviewerInitial(comment)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="text-[13px] font-medium text-gray-900 leading-none truncate">
                              {getReviewerName(comment)}
                            </span>
                            <span className="text-[11px] text-gray-400 leading-none shrink-0">
                              {formatDistanceToNow(new Date(comment.created_at), { addSuffix: true })}
                            </span>
                            <div className="ml-auto flex items-center gap-1 shrink-0">
                              <span className="text-[11px] text-gray-300 font-mono">#{commentNumber}</span>
                              <Globe className="h-3 w-3 text-gray-300" />
                            </div>
                          </div>

                          {/* Row 2: Timecode pill (if video) */}
                          {comment.timestamp_seconds != null && (
                            <div className="mb-1.5">
                              <button
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[11px] font-medium leading-none hover:bg-amber-200 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  jumpToTimestamp(comment.timestamp_seconds!);
                                }}
                              >
                                <Clock className="h-2.5 w-2.5" />
                                {formatTime(comment.timestamp_seconds)}
                              </button>
                            </div>
                          )}

                          {/* Row 3: Content + annotation badge */}
                          <div className="text-[13px] text-gray-700 leading-relaxed mb-2">
                            {comment.content}
                            {comment.annotations && comment.annotations.length > 0 && (
                              <span
                                className={cn(
                                  "inline-flex items-center gap-0.5 ml-1.5 px-1.5 py-0.5 rounded text-[11px] font-medium leading-none align-middle",
                                  selectedComment === comment.id
                                    ? "bg-primary text-white"
                                    : "bg-gray-100 text-gray-500"
                                )}
                              >
                                <Pencil className="h-2.5 w-2.5" />
                                {comment.annotations.length}
                              </span>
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
                                className="ml-2 text-[11px] text-gray-400 hover:text-gray-600 flex items-center gap-0.5"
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
                                    className="h-6 w-6 rounded flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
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
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button
                                    className="h-6 w-6 rounded flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <MoreVertical className="h-3.5 w-3.5" />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-44">
                                  <DropdownMenuItem onClick={() => setReplyingTo(comment.id)}>
                                    <Reply className="h-4 w-4 mr-2" />
                                    Reply
                                  </DropdownMenuItem>
                                  <DropdownMenuItem disabled>
                                    <Pencil className="h-4 w-4 mr-2" />
                                    Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => {
                                    navigator.clipboard.writeText(`${window.location.href}#comment-${comment.id}`);
                                    toast({ title: "Link copied" });
                                  }}>
                                    <Link2 className="h-4 w-4 mr-2" />
                                    Copy Link
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => handleDeleteComment(comment.id)}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>

                              {/* Resolve checkmark */}
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button
                                    className={cn(
                                      "h-6 w-6 rounded flex items-center justify-center transition-colors",
                                      comment.resolved
                                        ? "text-green-600 bg-green-50"
                                        : "text-gray-400 hover:text-green-600 hover:bg-green-50"
                                    )}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (!comment.resolved) handleResolveComment(comment.id);
                                    }}
                                  >
                                    {comment.resolved ? (
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                    ) : (
                                      <Check className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent>{comment.resolved ? "Resolved" : "Resolve"}</TooltipContent>
                              </Tooltip>
                            </div>
                          </div>
                        </div>

                        {/* Thread Replies (inside card) */}
                        {comment.replies && comment.replies.length > 0 && expandedComments.has(comment.id) && (
                          <div className="border-t border-[#E4E7EB]">
                            <div className="pl-3">
                              {comment.replies.map((reply) => (
                                <div key={reply.id} className="border-l-2 border-green-400 ml-3 pl-3 py-2.5 pr-3">
                                  <div className="flex items-center gap-1.5 mb-1">
                                    <Avatar className="h-5 w-5">
                                      <AvatarImage src={reply.reviewer?.avatar_url} />
                                      <AvatarFallback className="bg-gray-400 text-[9px] text-white">
                                        {getReviewerInitial(reply)}
                                      </AvatarFallback>
                                    </Avatar>
                                    <span className="text-[12px] font-medium text-gray-700">{getReviewerName(reply)}</span>
                                    <span className="text-[11px] text-gray-400">
                                      {formatDistanceToNow(new Date(reply.created_at), { addSuffix: true })}
                                    </span>
                                  </div>
                                  <p className="text-[13px] text-gray-600 pl-[26px]">{reply.content}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Reply input (inside card) */}
                        {replyingTo === comment.id && (
                          <div className="border-t border-[#E4E7EB] p-3">
                            <div className="flex gap-1.5">
                              <Input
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
                                  }
                                }}
                                disabled={submittingReply}
                                className="flex-1 h-8 text-xs"
                                autoFocus
                              />
                              <Button
                                size="icon"
                                onClick={() => handleReply(comment.id)}
                                disabled={!replyContent.trim() || submittingReply}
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
                                }}
                                className="h-8 w-8 shrink-0 text-gray-400 hover:text-gray-600"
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

            {/* Comment Input Footer */}
            <div className="border-t border-[#E4E7EB] mt-auto">
              <div className="p-3 space-y-2.5">
                {/* Status badges */}
                {(commentMarker || isPlacingMarker) && (
                  <div className="flex flex-wrap gap-2">
                    {commentMarker && (
                      <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-yellow-50 border border-yellow-200">
                        <MapPin className="h-3.5 w-3.5 text-yellow-600" />
                        <span className="text-xs text-yellow-700 font-medium">
                          Location marked
                        </span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-5 w-5 ml-auto text-yellow-600 hover:bg-yellow-100"
                          onClick={() => setCommentMarker(null)}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    )}

                    {isPlacingMarker && (
                      <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-blue-50 border border-blue-200">
                        <span className="text-xs text-blue-700 font-medium">
                          {markerMode === "click" ? "Click on the image to mark a point" : "Drag on the image to mark a region"}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 text-xs ml-auto text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                          onClick={() => setIsPlacingMarker(false)}
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {/* Textarea */}
                <Textarea
                  placeholder="Add a comment..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleAddComment();
                    }
                  }}
                  disabled={submitting}
                  rows={2}
                  className="resize-none rounded-lg border border-[#E4E7EB] bg-white px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />

                {/* Action row */}
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          className={cn(
                            "h-7 w-7 rounded-md flex items-center justify-center transition-colors",
                            (isPlacingMarker && markerMode === "click") || (commentMarker && !commentMarker.width)
                              ? "text-primary bg-primary/10"
                              : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                          )}
                          onClick={() => {
                            if (isPlacingMarker && markerMode === "click") {
                              setIsPlacingMarker(false);
                              setCommentMarker(null);
                            } else {
                              setIsPlacingMarker(true);
                              setMarkerMode("click");
                              setCommentMarker(null);
                            }
                          }}
                        >
                          <MapPin className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Pin to location</TooltipContent>
                    </Tooltip>
                    {isVideo && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-amber-100 text-amber-700 text-[11px] font-medium shrink-0">
                        <Clock className="h-2.5 w-2.5" />
                        {formatTime(currentTime)}
                      </div>
                    )}
                  </div>

                  <div className="flex-1" />

                  {newComment.trim() && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-gray-500"
                      onClick={() => setNewComment('')}
                    >
                      Cancel
                    </Button>
                  )}

                  <Button
                    size="sm"
                    onClick={handleAddComment}
                    disabled={(!newComment.trim() && annotations.length === 0 && !commentMarker) || submitting}
                    className="h-7 shrink-0 gap-1.5 px-3 text-xs"
                  >
                    {submitting ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Send className="h-3 w-3" />
                    )}
                    Send
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {viewOnly && (
        <SaveToDriveModal
          open={showSaveToDrive}
          onOpenChange={setShowSaveToDrive}
          projectId={projectId}
          file={{
            name: file.name,
            url: driveSourceUrl,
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
                    timestamp_seconds: isVideo ? currentTime : undefined,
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
                  await fetch(
                    `/api/projects/${projectId}/drive/files/${savedFileId}/reviews`,
                    {
                      method: "POST",
                      headers: saveHeaders,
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
                const commentContent = `🔍 New review saved: [View in Drive](/dashboard/projects/${projectId}/drive?file=${savedFileId}&review=true)`;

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
              onClose();
            } finally {
              setSavingReview(false);
            }
          }}
        />
      )}
    </TooltipProvider>
  );
}
