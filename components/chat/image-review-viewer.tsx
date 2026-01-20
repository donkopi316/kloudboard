"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  X,
  Send,
  Pencil,
  Eraser,
  Circle,
  Square,
  ArrowRight,
  Undo2,
  Redo2,
  MoreVertical,
  Check,
  Loader2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Annotation {
  id: string;
  type: "freehand" | "circle" | "rectangle" | "arrow";
  points: { x: number; y: number }[];
  color: string;
  strokeWidth: number;
}

interface ReviewComment {
  id: string;
  user: {
    id: string;
    name: string;
    avatar?: string;
  };
  content: string;
  annotations: Annotation[];
  createdAt: string;
}

interface ImageReviewViewerProps {
  imageUrl: string;
  fileName: string;
  messageId: string;
  channelId: string;
  projectId: string;
  uploaderId: string;
  uploaderName: string;
  currentUser: {
    id: string;
    name: string;
    avatar?: string;
  };
  onClose: () => void;
  onReviewComplete?: () => void;
}

const COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6", "#8b5cf6"];
const TOOLS = [
  { id: "freehand", icon: Pencil, label: "Draw" },
  { id: "circle", icon: Circle, label: "Circle" },
  { id: "rectangle", icon: Square, label: "Rectangle" },
  { id: "arrow", icon: ArrowRight, label: "Arrow" },
  { id: "eraser", icon: Eraser, label: "Eraser" },
] as const;

export function ImageReviewViewer({
  imageUrl,
  fileName,
  messageId,
  channelId,
  projectId,
  uploaderId,
  uploaderName,
  currentUser,
  onClose,
  onReviewComplete,
}: ImageReviewViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [tool, setTool] = useState<typeof TOOLS[number]["id"]>("freehand");
  const [color, setColor] = useState(COLORS[0]);
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [currentAnnotation, setCurrentAnnotation] = useState<Annotation | null>(null);
  const [undoStack, setUndoStack] = useState<Annotation[][]>([]);
  const [redoStack, setRedoStack] = useState<Annotation[][]>([]);
  const [newComment, setNewComment] = useState("");
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageDimensions, setImageDimensions] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const { toast } = useToast();

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      setImageDimensions({ width: img.width, height: img.height });
      setImageLoaded(true);
    };
    img.src = imageUrl;
  }, [imageUrl]);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imageLoaded) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    [...annotations, currentAnnotation].filter(Boolean).forEach((annotation) => {
      if (!annotation) return;
      
      ctx.strokeStyle = annotation.color;
      ctx.lineWidth = annotation.strokeWidth;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      if (annotation.type === "freehand" && annotation.points.length > 1) {
        ctx.beginPath();
        ctx.moveTo(annotation.points[0].x, annotation.points[0].y);
        annotation.points.forEach((point) => {
          ctx.lineTo(point.x, point.y);
        });
        ctx.stroke();
      } else if (annotation.type === "circle" && annotation.points.length === 2) {
        const [start, end] = annotation.points;
        const radius = Math.sqrt(Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2));
        ctx.beginPath();
        ctx.arc(start.x, start.y, radius, 0, 2 * Math.PI);
        ctx.stroke();
      } else if (annotation.type === "rectangle" && annotation.points.length === 2) {
        const [start, end] = annotation.points;
        ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
      } else if (annotation.type === "arrow" && annotation.points.length === 2) {
        const [start, end] = annotation.points;
        const headLength = 15;
        const angle = Math.atan2(end.y - start.y, end.x - start.x);
        
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.lineTo(
          end.x - headLength * Math.cos(angle - Math.PI / 6),
          end.y - headLength * Math.sin(angle - Math.PI / 6)
        );
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(
          end.x - headLength * Math.cos(angle + Math.PI / 6),
          end.y - headLength * Math.sin(angle + Math.PI / 6)
        );
        ctx.stroke();
      }
    });
  }, [annotations, currentAnnotation, imageLoaded]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  const getCanvasPoint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool === "eraser") return;
    
    const point = getCanvasPoint(e);
    setIsDrawing(true);
    
    const newAnnotation: Annotation = {
      id: Date.now().toString(),
      type: tool as Annotation["type"],
      points: [point],
      color,
      strokeWidth,
    };
    
    setCurrentAnnotation(newAnnotation);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !currentAnnotation) return;
    
    const point = getCanvasPoint(e);
    
    if (currentAnnotation.type === "freehand") {
      setCurrentAnnotation({
        ...currentAnnotation,
        points: [...currentAnnotation.points, point],
      });
    } else {
      setCurrentAnnotation({
        ...currentAnnotation,
        points: [currentAnnotation.points[0], point],
      });
    }
  };

  const handleMouseUp = () => {
    if (!isDrawing || !currentAnnotation) return;
    
    setIsDrawing(false);
    setUndoStack([...undoStack, annotations]);
    setRedoStack([]);
    setAnnotations([...annotations, currentAnnotation]);
    setCurrentAnnotation(null);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    
    const previousState = undoStack[undoStack.length - 1];
    setRedoStack([...redoStack, annotations]);
    setAnnotations(previousState);
    setUndoStack(undoStack.slice(0, -1));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    
    const nextState = redoStack[redoStack.length - 1];
    setUndoStack([...undoStack, annotations]);
    setAnnotations(nextState);
    setRedoStack(redoStack.slice(0, -1));
  };

  const handleClearAnnotations = () => {
    if (annotations.length === 0) return;
    setUndoStack([...undoStack, annotations]);
    setRedoStack([]);
    setAnnotations([]);
  };

  const handleSubmitReview = async () => {
    if (!newComment.trim() && annotations.length === 0) {
      toast({
        title: "Add feedback",
        description: "Please add a comment or draw annotations before submitting",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/projects/${projectId}/chat/channels/${channelId}/messages/${messageId}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            comment: newComment.trim(),
            annotations,
            uploaderId,
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to submit review");
      }

      toast({
        title: "Review submitted",
        description: `${uploaderName} will be notified about your feedback`,
      });

      setComments([
        ...comments,
        {
          id: Date.now().toString(),
          user: currentUser,
          content: newComment,
          annotations: [...annotations],
          createdAt: "Just now",
        },
      ]);

      setNewComment("");
      setAnnotations([]);
      setUndoStack([]);
      setRedoStack([]);

      onReviewComplete?.();
    } catch (error) {
      console.error("Error submitting review:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to submit review",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getCanvasStyle = () => {
    if (!imageDimensions.width || !imageDimensions.height) return {};
    
    const maxWidth = 800;
    const maxHeight = 600;
    const aspectRatio = imageDimensions.width / imageDimensions.height;
    
    let width = imageDimensions.width;
    let height = imageDimensions.height;
    
    if (width > maxWidth) {
      width = maxWidth;
      height = width / aspectRatio;
    }
    if (height > maxHeight) {
      height = maxHeight;
      width = height * aspectRatio;
    }
    
    return {
      width: width * zoom,
      height: height * zoom,
    };
  };

  return (
    <div className="fixed inset-0 z-50 bg-black">
      {}
      <div className="flex items-center justify-between border-b border-gray-800 bg-gray-900 px-4 py-3">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-gray-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </Button>
          <div>
            <h2 className="text-sm font-medium text-white">{fileName}</h2>
            <p className="text-xs text-gray-400">Review Mode • Uploaded by {uploaderName}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="default"
            size="sm"
            onClick={handleSubmitReview}
            disabled={submitting || (!newComment.trim() && annotations.length === 0)}
            className="bg-green-600 hover:bg-green-700"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Check className="h-4 w-4 mr-2" />
            )}
            Submit Review
          </Button>
        </div>
      </div>

      <div className="flex h-[calc(100vh-60px)]">
        {}
        <div className="flex flex-1 flex-col">
          {}
          <div className="flex items-center justify-between border-b border-gray-800 bg-gray-900 px-4 py-2">
            <div className="flex items-center gap-2">
              {}
              {TOOLS.map((t) => (
                <Button
                  key={t.id}
                  variant="ghost"
                  size="icon"
                  onClick={() => setTool(t.id)}
                  className={cn(
                    "h-8 w-8",
                    tool === t.id
                      ? "bg-gray-700 text-white"
                      : "text-gray-400 hover:text-white hover:bg-gray-800"
                  )}
                  title={t.label}
                >
                  <t.icon className="h-4 w-4" />
                </Button>
              ))}

              <div className="w-px h-6 bg-gray-700 mx-2" />

              {}
              {COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className={cn(
                    "h-6 w-6 rounded-full border-2 transition-transform",
                    color === c ? "border-white scale-110" : "border-transparent hover:scale-105"
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}

              <div className="w-px h-6 bg-gray-700 mx-2" />

              {}
              <Button
                variant="ghost"
                size="icon"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="h-8 w-8 text-gray-400 hover:text-white disabled:opacity-50"
                title="Undo"
              >
                <Undo2 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="h-8 w-8 text-gray-400 hover:text-white disabled:opacity-50"
                title="Redo"
              >
                <Redo2 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleClearAnnotations}
                disabled={annotations.length === 0}
                className="h-8 w-8 text-gray-400 hover:text-white disabled:opacity-50"
                title="Clear all"
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
            </div>

            {}
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setZoom(Math.max(0.5, zoom - 0.25))}
                className="h-8 w-8 text-gray-400 hover:text-white"
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span className="text-sm text-gray-400 w-12 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setZoom(Math.min(2, zoom + 0.25))}
                className="h-8 w-8 text-gray-400 hover:text-white"
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {}
          <div
            ref={containerRef}
            className="relative flex flex-1 items-center justify-center bg-gray-950 overflow-auto p-4"
          >
            {imageLoaded ? (
              <div className="relative" style={getCanvasStyle()}>
                <img
                  src={imageUrl}
                  alt={fileName}
                  className="w-full h-full object-contain rounded-lg"
                  draggable={false}
                />
                <canvas
                  ref={canvasRef}
                  width={imageDimensions.width}
                  height={imageDimensions.height}
                  className="absolute inset-0 w-full h-full cursor-crosshair"
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                />
              </div>
            ) : (
              <div className="flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
              </div>
            )}
          </div>
        </div>

        {}
        <div className="flex w-80 flex-col border-l border-gray-800 bg-gray-900">
          {}
          <div className="border-b border-gray-800 px-4 py-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-white">Review Comments</h3>
              <span className="text-xs text-gray-400">{comments.length}</span>
            </div>
          </div>

          {}
          <ScrollArea className="flex-1 px-4 py-3">
            <div className="space-y-4">
              {comments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="mb-2 rounded-full bg-gray-800 p-3">
                    <Pencil className="h-6 w-6 text-gray-500" />
                  </div>
                  <p className="text-sm text-gray-400">No reviews yet</p>
                  <p className="text-xs text-gray-500">
                    Draw on the image and add comments
                  </p>
                </div>
              ) : (
                comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="group rounded-lg border border-gray-700 bg-gray-800 p-3"
                  >
                    <div className="mb-2 flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <Avatar className="h-6 w-6">
                          <AvatarImage src={comment.user.avatar} />
                          <AvatarFallback className="bg-blue-600 text-xs text-white">
                            {comment.user.name.charAt(0)}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="text-xs font-medium text-white">
                            {comment.user.name}
                          </p>
                          <p className="text-xs text-gray-500">
                            {comment.createdAt}
                          </p>
                        </div>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 opacity-0 group-hover:opacity-100"
                          >
                            <MoreVertical className="h-3 w-3 text-gray-400" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem>Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <p className="text-sm text-gray-300">{comment.content}</p>
                    {comment.annotations.length > 0 && (
                      <p className="mt-2 text-xs text-purple-400">
                        {comment.annotations.length} annotation{comment.annotations.length !== 1 ? "s" : ""}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </ScrollArea>

          {}
          <div className="border-t border-gray-800 p-4">
            {annotations.length > 0 && (
              <div className="mb-2 flex items-center gap-2 text-xs text-purple-400">
                <Pencil className="h-3 w-3" />
                <span>{annotations.length} annotation{annotations.length !== 1 ? "s" : ""} added</span>
              </div>
            )}
            <div className="flex gap-2">
              <Input
                placeholder="Add review comment..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmitReview();
                  }
                }}
                className="flex-1 border-gray-700 bg-gray-800 text-sm text-white placeholder:text-gray-500"
              />
              <Button
                size="icon"
                onClick={handleSubmitReview}
                disabled={submitting || (!newComment.trim() && annotations.length === 0)}
                className="bg-blue-600 hover:bg-blue-700"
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
  );
}
