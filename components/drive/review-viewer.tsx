"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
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
import { SaveToDriveModal } from "@/components/drive/save-to-drive-modal";
import { apiFetch } from "@/lib/api-client";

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
    type: "file" | "folder";
    mimeType?: string;
    mime_type?: string;
    url?: string;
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

  const isVideo = fileMimeType?.startsWith("video/");
  const isImage = fileMimeType?.startsWith("image/");
  
  const localComments = viewOnly ? comments.filter(c => c.id.startsWith("local-")) : [];
  const hasUnsavedChanges = annotations.length > 0 || newComment.trim().length > 0 || localComments.length > 0;
  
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
    if (file.url) {
      const a = document.createElement("a");
      a.href = file.url;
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
            if (isImage) selectDrawingTool("freehand");
            else toggleFullscreen();
          }
          break;
        case "c":
          if (!e.ctrlKey && !e.metaKey && isImage) {
            selectDrawingTool("circle");
          }
          break;
        case "r":
          if (!e.ctrlKey && !e.metaKey && isImage) {
            selectDrawingTool("rectangle");
          }
          break;
        case "a":
          if (!e.ctrlKey && !e.metaKey && isImage) {
            selectDrawingTool("arrow");
          }
          break;
        case "e":
          if (isImage) selectDrawingTool("eraser");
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

  const fetchReviews = useCallback(async () => {
    if (viewOnly) {
      setLoading(false);
      return;
    }
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/files/${file.id}/reviews`,
        { credentials: "include" }
      );
      if (response.ok) {
        const data = await response.json();
        setComments(data.reviews || []);
      } else if (response.status === 404) {
        // Endpoint doesn't exist or table doesn't exist - return empty array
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
  }, [projectId, file.id, viewOnly]);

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

      const response = await apiFetch(
        `/api/projects/${projectId}/drive/files/${file.id}/reviews`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
      setComments((prev) => [...prev, data.review]);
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
    try {
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, resolved: true } : c))
      );
      toast({
        title: "Comment resolved",
        description: "The comment has been marked as resolved",
      });
    } catch (error) {
      console.error("Error resolving comment:", error);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      toast({
        title: "Comment deleted",
        description: "The comment has been removed",
      });
    } catch (error) {
      console.error("Error deleting comment:", error);
    }
  };

  const handleReply = async (parentId: string) => {
    if (!replyContent.trim()) return;

    setSubmittingReply(true);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/drive/files/${file.id}/reviews`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: replyContent.trim(),
            parent_id: parentId,
          }),
        }
      );

      if (!response.ok) throw new Error("Failed to add reply");

      const data = await response.json();
      
      setComments((prev) =>
        prev.map((c) => {
          if (c.id === parentId) {
            return {
              ...c,
              replies: [...(c.replies || []), data.review],
            };
          }
          return c;
        })
      );
      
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

            <div className="h-6 w-px bg-gray-200 mx-1" />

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

            <Dialog open={showShortcuts} onOpenChange={setShowShortcuts}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DialogTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                    >
                      <Keyboard className="h-4 w-4" />
                    </Button>
                  </DialogTrigger>
                </TooltipTrigger>
                <TooltipContent>Keyboard Shortcuts (?)</TooltipContent>
              </Tooltip>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Keyboard className="h-5 w-5" />
                    Keyboard Shortcuts
                  </DialogTitle>
                </DialogHeader>
                <div className="grid gap-6 py-4">
                  {isVideo && (
                    <div>
                      <h4 className="text-sm font-medium mb-3 text-muted-foreground">Playback</h4>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Play / Pause</span>
                          <Kbd>Space</Kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Skip backward 5s</span>
                          <Kbd>←</Kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Skip forward 5s</span>
                          <Kbd>→</Kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Mute / Unmute</span>
                          <Kbd>M</Kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Fullscreen</span>
                          <Kbd>F</Kbd>
                        </div>
                      </div>
                    </div>
                  )}

                  {isImage && (
                    <div>
                      <h4 className="text-sm font-medium mb-3 text-muted-foreground">Drawing Tools</h4>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Freehand</span>
                          <Kbd>F</Kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Circle</span>
                          <Kbd>C</Kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Rectangle</span>
                          <Kbd>R</Kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Arrow</span>
                          <Kbd>A</Kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Eraser</span>
                          <Kbd>E</Kbd>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Cancel tool</span>
                          <Kbd>Esc</Kbd>
                        </div>
                      </div>
                    </div>
                  )}

                  {isImage && (
                    <div>
                      <h4 className="text-sm font-medium mb-3 text-muted-foreground">Editing</h4>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Undo</span>
                          <div className="flex items-center gap-1">
                            <Kbd>{modKey}</Kbd>
                            <span className="text-muted-foreground">+</span>
                            <Kbd>Z</Kbd>
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm">Redo</span>
                          <div className="flex items-center gap-1">
                            <Kbd>{modKey}</Kbd>
                            <span className="text-muted-foreground">+</span>
                            <Kbd>{isMac ? "⇧" : "Shift"}</Kbd>
                            <span className="text-muted-foreground">+</span>
                            <Kbd>Z</Kbd>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <h4 className="text-sm font-medium mb-3 text-muted-foreground">View</h4>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Zoom in</span>
                        <div className="flex items-center gap-1">
                          <Kbd>{modKey}</Kbd>
                          <span className="text-muted-foreground">+</span>
                          <Kbd>+</Kbd>
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Zoom out</span>
                        <div className="flex items-center gap-1">
                          <Kbd>{modKey}</Kbd>
                          <span className="text-muted-foreground">+</span>
                          <Kbd>-</Kbd>
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Reset zoom</span>
                        <div className="flex items-center gap-1">
                          <Kbd>{modKey}</Kbd>
                          <span className="text-muted-foreground">+</span>
                          <Kbd>0</Kbd>
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">Close viewer</span>
                        <Kbd>Esc</Kbd>
                      </div>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground text-center">
                  Press <Kbd>?</Kbd> anytime to show this dialog
                </p>
              </DialogContent>
            </Dialog>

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
                  {isVideo && (
                    <video
                      ref={videoRef}
                      src={file.url}
                      className="max-h-full max-w-full object-contain rounded-lg shadow-2xl"
                      onClick={togglePlayPause}
                    />
                  )}
                  {isImage && (
                    <>
                      <img
                        ref={imageRef}
                        src={file.url}
                        alt={file.name}
                        className="max-h-full max-w-full object-contain select-none rounded-lg shadow-2xl"
                        draggable={false}
                      />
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

                {zoom !== 1 && (
                  <div className="absolute bottom-4 left-4 bg-white/90 text-gray-700 text-xs px-3 py-1.5 rounded-full shadow-lg">
                    {Math.round(zoom * 100)}% • Scroll to zoom, drag to pan
                  </div>
                )}
              </div>
            </div>

            {isVideo && (
            <div className="border-t border-gray-800 bg-gray-900 px-4 py-3">
              <div className="mb-3">
                <div
                  className="group relative h-2 cursor-pointer rounded-full bg-gray-700"
                  onClick={handleSeek}
                >
                  <div
                    className="absolute h-full rounded-full bg-blue-500 transition-all"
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
                        className="h-8 w-8 text-white hover:bg-gray-800"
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
                    className="h-10 w-10 text-white hover:bg-gray-800"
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
                        className="h-8 w-8 text-white hover:bg-gray-800"
                      >
                        <SkipForward className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Forward 5s</TooltipContent>
                  </Tooltip>

                  <div className="h-6 w-px bg-gray-700 mx-1" />

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={toggleMute}
                        className="h-8 w-8 text-white hover:bg-gray-800"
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

                  <span className="text-sm text-gray-400 ml-2">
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
                        className="text-white hover:bg-gray-800 text-xs px-2"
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
                        className="h-8 w-8 text-white hover:bg-gray-800"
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
          "flex flex-col border-l border-gray-200 bg-white transition-all duration-300 min-h-0",
          sidebarCollapsed ? "w-0 overflow-hidden border-l-0" : "w-80"
        )}>
          <div className="border-b border-gray-200 px-4 py-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-gray-900">Comments</h3>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500">{comments.length}</span>
                {comments.some(c => !c.resolved) && (
                  <span className="text-xs text-orange-600 font-medium">
                    {comments.filter(c => !c.resolved).length} open
                  </span>
                )}
              </div>
            </div>
          </div>

          <ScrollArea className="flex-1">
            <div className="p-4 space-y-3">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
                </div>
              ) : comments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="mb-2 rounded-full bg-gray-100 p-3">
                    <MessageSquare className="h-6 w-6 text-gray-400" />
                  </div>
                  <p className="text-sm text-gray-600">No comments yet</p>
                  <p className="text-xs text-gray-400">
                    {isImage ? "Draw on the image and add a comment" : "Add a comment at any timestamp"}
                  </p>
                </div>
              ) : (
                comments.map((comment) => (
                  <div
                    key={comment.id}
                    className={cn(
                      "group rounded-lg border border-gray-200 p-3 transition-colors cursor-pointer",
                      comment.resolved ? "opacity-60 bg-gray-50" : "bg-white hover:bg-gray-50",
                      selectedTimestamp === comment.timestamp_seconds && "border-blue-300 bg-blue-50",
                      selectedComment === comment.id && "ring-2 ring-blue-500 border-blue-500 bg-blue-50"
                    )}
                    onClick={() => handleCommentClick(comment)}
                  >
                    <div className="mb-2 flex items-start justify-between">
                      <div
                        className="flex items-center gap-2 cursor-pointer"
                        onClick={() => comment.timestamp_seconds != null && jumpToTimestamp(comment.timestamp_seconds)}
                      >
                        <Avatar className="h-7 w-7">
                          <AvatarImage src={comment.reviewer?.avatar_url} />
                          <AvatarFallback className="bg-blue-600 text-xs text-white">
                            {getReviewerInitial(comment)}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="text-sm font-medium text-gray-900">
                            {getReviewerName(comment)}
                          </p>
                          <p className="text-xs text-gray-500">
                            {formatDistanceToNow(new Date(comment.created_at), { addSuffix: true })}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {comment.resolved && (
                          <CheckCircle2 className="h-4 w-4 text-green-500" />
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 opacity-0 group-hover:opacity-100 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem onClick={() => setReplyingTo(comment.id)}>
                              <Reply className="h-4 w-4 mr-2" />
                              Reply
                            </DropdownMenuItem>
                            {!comment.resolved && (
                              <DropdownMenuItem onClick={() => handleResolveComment(comment.id)}>
                                <Check className="h-4 w-4 mr-2" />
                                Mark as Resolved
                              </DropdownMenuItem>
                            )}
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
                      </div>
                    </div>

                    <p className="text-sm mb-2 text-gray-700">{comment.content}</p>

                    <div className="flex items-center gap-3 text-xs text-gray-500">
                      {comment.timestamp_seconds != null && (
                        <button
                          className="flex items-center gap-1 text-blue-600 hover:underline"
                          onClick={() => jumpToTimestamp(comment.timestamp_seconds!)}
                        >
                          <Clock className="h-3 w-3" />
                          <span>{formatTime(comment.timestamp_seconds)}</span>
                        </button>
                      )}
                      {comment.annotations && comment.annotations.length > 0 && (
                        <span
                          className={cn(
                            "flex items-center gap-1 px-1.5 py-0.5 rounded",
                            selectedComment === comment.id
                              ? "bg-blue-600 text-white"
                              : "bg-blue-100 text-blue-600 hover:bg-blue-200"
                          )}
                        >
                          <Pencil className="h-3 w-3" />
                          {comment.annotations.length} drawing{comment.annotations.length !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    {/* Replies */}
                    {comment.replies && comment.replies.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-200">
                        <button
                          className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700 mb-2"
                          onClick={() => toggleCommentExpanded(comment.id)}
                        >
                          {expandedComments.has(comment.id) ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                          {comment.replies.length} {comment.replies.length === 1 ? 'reply' : 'replies'}
                        </button>

                        {expandedComments.has(comment.id) && (
                          <div className="space-y-2 ml-4 pl-3 border-l-2 border-gray-200">
                            {comment.replies.map((reply) => (
                              <div key={reply.id} className="py-2">
                                <div className="flex items-center gap-2 mb-1">
                                  <Avatar className="h-5 w-5">
                                    <AvatarImage src={reply.reviewer?.avatar_url} />
                                    <AvatarFallback className="bg-gray-400 text-xs text-white">
                                      {getReviewerInitial(reply)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="text-xs font-medium text-gray-700">{getReviewerName(reply)}</span>
                                  <span className="text-xs text-gray-500">
                                    {formatDistanceToNow(new Date(reply.created_at), { addSuffix: true })}
                                  </span>
                                </div>
                                <p className="text-sm text-gray-600">{reply.content}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {replyingTo === comment.id && (
                      <div className="mt-3 pt-3 border-t border-gray-200">
                        <div className="flex gap-2">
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
                            className="flex-1 h-8 text-sm"
                            autoFocus
                          />
                          <Button
                            size="sm"
                            onClick={() => handleReply(comment.id)}
                            disabled={!replyContent.trim() || submittingReply}
                            variant="dark"
                            className="h-8"
                          >
                            {submittingReply ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Send className="h-3 w-3" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setReplyingTo(null);
                              setReplyContent("");
                            }}
                            className="h-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    )}

                    {replyingTo !== comment.id && (
                      <button
                        className="mt-2 flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={() => setReplyingTo(comment.id)}
                      >
                        <Reply className="h-3 w-3" />
                        Reply
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </ScrollArea>

          <div className="border-t border-gray-200 mt-auto">
            {isImage && (
              <div className="px-3 py-2 bg-gray-50 border-b border-gray-200">
                {!showDrawingTools ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {annotations.length > 0 && (
                        <span className="text-xs text-blue-600 flex items-center gap-1">
                          <Pencil className="h-3 w-3" />
                          {annotations.length} annotation{annotations.length !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setShowDrawingTools(true);
                            setDrawingTool("freehand");
                          }}
                          className="text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                        >
                          <Pencil className="h-4 w-4 mr-2" />
                          Draw
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Add annotations to the image</TooltipContent>
                    </Tooltip>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={closeDrawingTools}
                          className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                        >
                          <ChevronUp className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Close drawing tools</TooltipContent>
                    </Tooltip>

                    <div className="h-5 w-px bg-gray-300" />

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => selectDrawingTool("arrow")}
                          className={cn("h-8 w-8", drawingTool === "arrow" ? "bg-gray-900 text-white" : "text-gray-500 hover:text-gray-900 hover:bg-gray-100")}
                        >
                          <ArrowRight className="h-4 w-4 -rotate-45" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent className="flex items-center gap-2">Arrow <Kbd>A</Kbd></TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => selectDrawingTool("freehand")}
                          className={cn("h-8 w-8", drawingTool === "freehand" ? "bg-gray-900 text-white" : "text-gray-500 hover:text-gray-900 hover:bg-gray-100")}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent className="flex items-center gap-2">Freehand <Kbd>F</Kbd></TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => selectDrawingTool("rectangle")}
                          className={cn("h-8 w-8", drawingTool === "rectangle" ? "bg-gray-900 text-white" : "text-gray-500 hover:text-gray-900 hover:bg-gray-100")}
                        >
                          <Square className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent className="flex items-center gap-2">Rectangle <Kbd>R</Kbd></TooltipContent>
                    </Tooltip>

                    <div className="h-5 w-px bg-gray-300" />

                    <div className="flex items-center gap-1">
                      {COLORS.map((color) => (
                        <button
                          key={color}
                          onClick={() => setDrawingColor(color)}
                          className={cn(
                            "h-6 w-6 rounded-full border-2 transition-all hover:scale-110",
                            drawingColor === color ? "border-gray-900 ring-2 ring-gray-400/50 scale-110" : "border-transparent"
                          )}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>

                    <div className="h-5 w-px bg-gray-300" />

                    <div className="flex items-center gap-1">
                      {[2, 4, 6, 8].map((width) => (
                        <button
                          key={width}
                          onClick={() => setStrokeWidth(width)}
                          className={cn(
                            "h-7 w-7 rounded flex items-center justify-center transition-all hover:bg-gray-100",
                            strokeWidth === width ? "bg-gray-100 ring-1 ring-gray-300" : ""
                          )}
                          title={`Stroke width: ${width}px`}
                        >
                          <div
                            className="rounded-full bg-gray-900"
                            style={{
                              width: `${Math.min(width * 2, 16)}px`,
                              height: `${Math.min(width * 2, 16)}px`
                            }}
                          />
                        </button>
                      ))}
                    </div>

                    <div className="h-5 w-px bg-gray-300" />

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={handleUndo}
                          disabled={historyIndex < 0}
                          className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-30"
                        >
                          <Undo2 className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent className="flex items-center gap-1">Undo <Kbd>{modKey}</Kbd><Kbd>Z</Kbd></TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={handleRedo}
                          disabled={historyIndex >= annotationHistory.length - 1}
                          className="h-8 w-8 text-gray-500 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-30"
                        >
                          <Redo2 className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent className="flex items-center gap-1">Redo <Kbd>{modKey}</Kbd><Kbd>{isMac ? "⇧" : "Shift"}</Kbd><Kbd>Z</Kbd></TooltipContent>
                    </Tooltip>

                    {annotations.length > 0 && (
                      <span className="text-xs text-gray-500 ml-auto">
                        {annotations.length} annotation{annotations.length !== 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="p-3 space-y-2">
              {commentMarker && (
                <div className="flex items-center gap-2 px-2 py-1.5 rounded bg-yellow-50 border border-yellow-200">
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
                <div className="flex items-center gap-2 px-2 py-1.5 rounded bg-blue-50 border border-blue-200">
                  <span className="text-xs text-blue-700 font-medium">
                    {markerMode === "click" ? "Click on the image to mark a point" : "Drag on the image to mark a region"}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 text-xs ml-auto text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                    onClick={() => {
                      setIsPlacingMarker(false);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              )}

              <div className="flex items-center gap-2">
                {isVideo && (
                  <div className="flex items-center gap-1 px-2 py-1 rounded bg-amber-100 text-amber-700 text-xs font-medium shrink-0">
                    {formatTime(currentTime)}
                  </div>
                )}

                <Button
                  size="icon"
                  variant="ghost"
                  className={cn(
                    "shrink-0",
                    ((isPlacingMarker && markerMode === "click") || (commentMarker && !commentMarker.width))
                      ? "bg-blue-100 text-blue-600"
                      : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                  )}
                  title="Click to mark point"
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

                <Button
                  size="icon"
                  variant="ghost"
                  className={cn(
                    "shrink-0",
                    ((isPlacingMarker && markerMode === "region") || (commentMarker && commentMarker.width))
                      ? "bg-blue-100 text-blue-600"
                      : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                  )}
                  title="Drag to mark region"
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

                <Input
                  placeholder="Leave your comment..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleAddComment();
                    }
                  }}
                  disabled={submitting}
                  className="flex-1 border-0 bg-transparent focus-visible:ring-0 px-0 text-gray-900 placeholder:text-gray-400"
                />

                <Button
                  size="icon"
                  variant="ghost"
                  onClick={handleAddComment}
                  disabled={(!newComment.trim() && annotations.length === 0 && !commentMarker) || submitting}
                  className="shrink-0 text-blue-400 hover:text-blue-300 hover:bg-blue-500/10"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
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
            url: file.url,
            mimeType: fileMimeType,
          }}
          fileNamePrefix="Reviewed - "
          onSaved={async (folderId, fileName, savedFileId) => {
            setSavingReview(true);
            try {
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
                  await apiFetch(
                    `/api/projects/${projectId}/drive/files/${savedFileId}/reviews`,
                    {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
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
                
                const replyResponse = await apiFetch(
                  `/api/projects/${projectId}/chat/channels/${channelId}/messages/${messageId}/reply`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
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
                
                const commentResponse = await apiFetch(
                  `/api/projects/${projectId}/videos/${videoContext.videoId}/comments`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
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
