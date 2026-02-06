"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { apiFetch, getBackendUrl } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Search,
  Video,
  FileVideo,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";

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

  const handleAdd = async () => {
    if (!selectedVideo) return;

    setSaving(true);
    try {
      // Always use backend to fetch the file (avoids CORS/401 when URL is B2). Backend uses from-url and, for B2, getObjectBuffer.
      const fileUrl =
        attachment.url.startsWith("http://") || attachment.url.startsWith("https://")
          ? attachment.url
          : `${getBackendUrl()}${attachment.url.startsWith("/") ? "" : "/"}${attachment.url}`;

      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${selectedVideo}/attachments/from-url`,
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
        const message =
          errBody?.message || errBody?.error || "Failed to add attachment";
        throw new Error(typeof message === "string" ? message : "Failed to add attachment");
      }

      const selectedVideoData = videos.find((v) => v.id === selectedVideo);

      if (onAdded && selectedVideoData) {
        onAdded(selectedVideo, selectedVideoData.title);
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
        return "bg-green-100 text-green-700";
      case "in_progress":
        return "bg-blue-100 text-blue-700";
      case "review":
        return "bg-purple-100 text-purple-700";
      default:
        return "bg-gray-100 text-gray-600";
    }
  };

  const formatStatus = (status?: string) => {
    if (!status) return "Backlog";
    return status.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileVideo className="h-5 w-5" />
            Add to Board
          </DialogTitle>
          <DialogDescription>
            Select a video card to add {attachment.name}
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          <p className="text-sm text-muted-foreground mb-4">
            Select a video card to add <strong>{attachment.name}</strong>
          </p>

          {/* Search */}
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search video cards..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ScrollArea className="h-64 border rounded-lg">
              <div className="p-2 space-y-1">
                {filteredVideos.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    {searchQuery ? "No matching video cards" : "No video cards yet"}
                  </p>
                ) : (
                  filteredVideos.map((video) => {
                    const isSelected = selectedVideo === video.id;
                    return (
                      <button
                        key={video.id}
                        onClick={() => setSelectedVideo(video.id)}
                        className={cn(
                          "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors text-left",
                          "hover:bg-muted/50",
                          isSelected && "bg-primary/10 border border-primary/20"
                        )}
                      >
                        {/* Thumbnail or icon */}
                        <div className="h-10 w-14 rounded bg-gray-100 flex items-center justify-center shrink-0 overflow-hidden">
                          {video.thumbnail_url ? (
                            <img
                              src={video.thumbnail_url}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Video className="h-5 w-5 text-gray-400" />
                          )}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-primary">
                              #video{video.card_number}
                            </span>
                            <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full font-medium", getStatusColor(video.status))}>
                              {formatStatus(video.status)}
                            </span>
                          </div>
                          <p className="text-sm font-medium truncate mt-0.5">
                            {video.title}
                          </p>
                        </div>

                        {/* Selected indicator */}
                        {isSelected && (
                          <Check className="h-4 w-4 text-primary shrink-0" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </ScrollArea>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleAdd} disabled={saving || !selectedVideo}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Adding...
              </>
            ) : (
              "Add to Card"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
