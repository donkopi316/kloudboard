"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { apiFetch, nestHttpErrorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Search,
  Video,
  Check,
} from "lucide-react";
import { BoardIcon } from "@/components/icons/board-icon";
import { cn } from "@/lib/utils";

function absoluteFileUrlForBackend(url: string): string {
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  const path = url.startsWith("/") ? url : `/${url}`;
  if (typeof window !== "undefined") {
    return `${window.location.origin}${path}`;
  }
  return path;
}

interface VideoCard {
  id: string;
  card_number: number;
  title: string;
  status?: string;
  thumbnail_url?: string;
}

interface AddToBoardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  attachment: {
    name: string;
    url: string;
    mimeType?: string;
  };
  onAdded?: (videoId: string, videoTitle: string) => void;
}

export function AddToBoardModal({
  open,
  onOpenChange,
  projectId,
  attachment,
  onAdded,
}: AddToBoardModalProps) {
  const [videos, setVideos] = useState<VideoCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (!open) {
      setSearchQuery("");
      setSelectedVideo(null);
      return;
    }

    async function fetchVideos() {
      setLoading(true);
      try {
        const response = await apiFetch(
          `/api/projects/${projectId}/videos`
        );
        if (response.ok) {
          const data = await response.json();
          setVideos(data.videos || data || []);
        }
      } catch (error) {
        console.error("Error fetching videos:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchVideos();
  }, [open, projectId]);

  const filteredVideos = videos.filter((video) =>
    video.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    `#video${video.card_number}`.includes(searchQuery.toLowerCase())
  );

  const handleAdd = async (videoId: string) => {
    setSaving(true);
    setSelectedVideo(videoId);
    try {
      const fileUrl = absoluteFileUrlForBackend(attachment.url);

      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/attachments/from-url`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            file_url: fileUrl,
            name: attachment.name,
            file_type: attachment.mimeType?.startsWith("image/") ? "image" : "file",
          }),
        }
      );

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        const errStr = (errBody as { error?: unknown })?.error;
        const message =
          nestHttpErrorMessage(errBody) ||
          (typeof errStr === "string" ? errStr : "") ||
          "Failed to add attachment";
        throw new Error(message);
      }

      const selectedVideoData = videos.find((v) => v.id === videoId);

      if (onAdded && selectedVideoData) {
        onAdded(videoId, selectedVideoData.title);
      } else {
        toast({
          title: "Added to Board",
          description: `${attachment.name} has been added to ${selectedVideoData?.title || "the video card"}`,
        });
      }

      onOpenChange(false);
    } catch (error) {
      console.error("Error adding to board:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to add attachment",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const getStatusColor = (status?: string) => {
    switch (status) {
      case "completed":
        return "bg-green-50 text-green-700";
      case "in_progress":
        return "bg-blue-50 text-blue-700";
      case "review":
        return "bg-purple-50 text-purple-700";
      default:
        return "bg-gray-100 text-gray-500";
    }
  };

  const formatStatus = (status?: string) => {
    if (!status) return "Backlog";
    return status.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Add to Board</DialogTitle>
        <DialogDescription className="sr-only">Select a video card to attach the file</DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <BoardIcon size={16} strokeWidth={1.5} className="text-gray-500" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-gray-900">Add to Board</h2>
            <p className="text-sm text-gray-500 truncate">{attachment.name}</p>
          </div>
        </div>

        {/* Content */}
        <div className="px-5 py-4 space-y-3">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search video cards..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-10 rounded-lg border-[#E4E7EB] bg-white text-sm shadow-sm placeholder:text-[#9CA3AF] focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
            </div>
          ) : (
            <ScrollArea className="h-56 rounded-lg border border-[#E4E7EB]">
              <div className="p-1.5 space-y-0.5">
                {filteredVideos.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6">
                    {searchQuery ? "No matching video cards" : "No video cards yet"}
                  </p>
                ) : (
                  filteredVideos.map((video) => {
                    const isSelected = selectedVideo === video.id;
                    return (
                      <button
                        key={video.id}
                        onClick={() => handleAdd(video.id)}
                        disabled={saving}
                        className={cn(
                          "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors text-left",
                          "hover:bg-gray-50",
                          isSelected && saving && "bg-blue-50 opacity-70",
                          saving && !isSelected && "opacity-50 cursor-not-allowed"
                        )}
                      >
                        <div className="h-9 w-12 rounded-md bg-gray-100 flex items-center justify-center shrink-0 overflow-hidden">
                          {video.thumbnail_url ? (
                            <img
                              src={video.thumbnail_url}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Video className="h-4 w-4 text-gray-400" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-blue-600">
                              #video{video.card_number}
                            </span>
                            <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full font-medium", getStatusColor(video.status))}>
                              {formatStatus(video.status)}
                            </span>
                          </div>
                          <p className="text-sm font-medium text-gray-900 truncate mt-0.5">
                            {video.title}
                          </p>
                        </div>

                        {isSelected && saving && (
                          <Loader2 className="h-4 w-4 animate-spin text-gray-400 shrink-0" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </ScrollArea>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end">
          <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
