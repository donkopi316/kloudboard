"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { Activity, User } from "lucide-react";
import { VideoComment, VideoActivityLog } from "@/lib/types/video.types";
import { cn } from "@/lib/utils";

interface VideoCommentsTabProps {
  projectId: string;
  videoId: string;
  onChange?: () => void;
}

type ActivityItem =
  | { type: "comment"; data: VideoComment; date: Date }
  | { type: "log"; data: VideoActivityLog; date: Date };

export function VideoCommentsTab({ projectId, videoId, onChange }: VideoCommentsTabProps) {
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [logs, setLogs] = useState<VideoActivityLog[]>([]);
  const [newComment, setNewComment] = useState("");
  const [editingComment, setEditingComment] = useState<VideoComment | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showDetails, setShowDetails] = useState(true);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchData();
  }, [projectId, videoId]);

  const fetchData = async () => {
    setLoading(true);
    await Promise.all([fetchComments(), fetchLogs()]);
    setLoading(false);
  };

  const fetchComments = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}/comments`);
      if (response.ok) {
        const data = await response.json();
        setComments(data);
      }
    } catch (error) {
      console.error("Error fetching comments:", error);
    }
  };

  const fetchLogs = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}/activity`);
      if (response.ok) {
        const data = await response.json();
        setLogs(data);
      }
    } catch (error) {
      console.error("Error fetching activity logs:", error);
    }
  };

  const handleAddComment = async () => {
    if (!newComment.trim()) return;

    setSubmitting(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newComment }),
      });

      if (response.ok) {
        setNewComment("");
        fetchComments();
        fetchLogs();
        toast({ title: "Comment added" });
        if (onChange) onChange();
      }
    } catch (error) {
      toast({ title: "Failed to add comment", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditComment = async () => {
    if (!editingComment || !newComment.trim()) return;

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/projects/${projectId}/videos/${videoId}/comments/${editingComment.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: newComment }),
        }
      );

      if (response.ok) {
        setNewComment("");
        setEditingComment(null);
        fetchComments();
        toast({ title: "Comment updated" });
        if (onChange) onChange();
      }
    } catch (error) {
      toast({ title: "Failed to update comment", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      const response = await fetch(
        `/api/projects/${projectId}/videos/${videoId}/comments/${commentId}`,
        { method: "DELETE" }
      );

      if (response.ok) {
        fetchComments();
        toast({ title: "Comment deleted" });
        if (onChange) onChange();
      }
    } catch (error) {
      toast({ title: "Failed to delete comment", variant: "destructive" });
    }
  };

  const startEdit = (comment: VideoComment) => {
    setEditingComment(comment);
    setNewComment(comment.content);
  };

  const cancelEdit = () => {
    setEditingComment(null);
    setNewComment("");
  };

  const items: ActivityItem[] = [
    ...comments.map(c => ({ type: "comment" as const, data: c, date: new Date(c.created_at) })),
    ...logs
      .filter(l => l.action_type !== "add_comment")
      .map(l => ({ type: "log" as const, data: l, date: new Date(l.created_at) }))
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  const filteredItems = showDetails ? items : items.filter(i => i.type === "comment");

  const renderLogMessage = (log: VideoActivityLog) => {
    const { action_type, details } = log;
    switch (action_type) {
      case "update_status":
        return (
          <span>
            moved this card from <span className="font-medium">{details.from}</span> to <span className="font-medium">{details.to}</span>
          </span>
        );
      case "add_checklist_item":
        return (
          <span>
            added <span className="italic">{details.title}</span> to checklist
          </span>
        );
      case "complete_checklist_item":
        return (
          <span>
            completed <span className="italic">{details.title}</span>
          </span>
        );
      case "incomplete_checklist_item":
        return (
          <span>
            marked <span className="italic">{details.title}</span> incomplete
          </span>
        );
      case "delete_checklist_item":
        return (
          <span>
            deleted <span className="italic">{details.title}</span> from checklist
          </span>
        );
      case "update_description":
        return <span>updated the description</span>;
      case "update_due_date":
        return <span>changed the due date</span>;
      case "archive":
        return <span>archived this card</span>;
      case "unarchive":
        return <span>sent this card to the board</span>;
      case "assign_checklist_item":
        return (
          <span>
            assigned <span className="italic">{details.title}</span> to {details.assigned_to ? "someone" : "unassigned"}
          </span>
        );
      default:
        return <span>performed an action</span>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-muted-foreground" />
          <h4 className="text-sm font-semibold">Comments and activity</h4>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 text-xs text-muted-foreground hover:text-foreground"
          onClick={() => setShowDetails(!showDetails)}
        >
          {showDetails ? "Hide details" : "Show details"}
        </Button>
      </div>

      { }
      <div className="space-y-2">
        {editingComment && (
          <div className="flex items-center justify-between p-2 bg-blue-50 dark:bg-blue-950 rounded">
            <p className="text-sm font-medium">Editing comment</p>
            <Button variant="ghost" size="sm" onClick={cancelEdit}>
              Cancel
            </Button>
          </div>
        )}
        <div className="flex gap-3">
          <Avatar className="h-8 w-8 mt-1">
            <AvatarFallback className="text-xs bg-primary/10 text-primary">
              <User className="h-4 w-4" />
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 space-y-2">
            <Textarea
              placeholder="Write a comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              rows={1}
              className="min-h-[40px] resize-none py-2"
            />
            {(newComment.trim() || editingComment) && (
              <div className="flex justify-end">
                <Button
                  onClick={editingComment ? handleEditComment : handleAddComment}
                  disabled={submitting || !newComment.trim()}
                  size="sm"
                >
                  {submitting ? "Sending..." : editingComment ? "Update" : "Save"}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      { }
      <div className="space-y-6 max-h-[500px] overflow-y-auto pr-2">
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex gap-3">
                <div className="h-8 w-8 rounded-full bg-gray-200 animate-pulse flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-gray-200 animate-pulse" />
                  <div className="h-3 w-1/4 rounded bg-gray-200 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            No activity yet.
          </p>
        ) : (
          filteredItems.map((item) => {
            const isComment = item.type === "comment";
            const data = item.data;
            const user = data.user;
            const userName = user?.full_name || user?.email || "Unknown User";
            const userInitials = (userName[0] || "U").toUpperCase();

            const date = new Date(data.created_at);
            const dateStr = new Intl.DateTimeFormat('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: 'numeric',
              minute: 'numeric',
              hour12: true
            }).format(date);

            return (
              <div key={`${item.type}-${data.id}`} className="flex gap-3 group">
                <Avatar className="h-8 w-8 mt-0.5 flex-shrink-0">
                  <AvatarFallback className={cn(
                    "text-xs font-medium",
                    isComment ? "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-100" : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                  )}>
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-gray-900 dark:text-gray-100">
                    <span className="font-bold mr-1">{userName}</span>
                    {isComment ? (
                      <span className="text-gray-800 dark:text-gray-200">{(data as VideoComment).content}</span>
                    ) : (
                      <span className="text-gray-600 dark:text-gray-400">{renderLogMessage(data as VideoActivityLog)}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-muted-foreground hover:underline cursor-pointer">
                      {dateStr}
                    </span>
                    {isComment && (data as VideoComment).is_edited && (
                      <span className="text-xs text-muted-foreground">(edited)</span>
                    )}
                    {isComment && (
                      <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          className="text-xs text-muted-foreground hover:text-foreground underline"
                          onClick={() => startEdit(data as VideoComment)}
                        >
                          Edit
                        </button>
                        <button
                          className="text-xs text-muted-foreground hover:text-destructive underline"
                          onClick={() => handleDeleteComment(data.id)}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
