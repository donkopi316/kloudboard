"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { Activity, User } from "lucide-react";
import { VideoComment, VideoActivityLog } from "@/lib/types/video.types";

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
    await fetchComments();
    setLoading(false);
    // Load activity in background so comments show immediately
    fetchLogs();
  };

  const fetchComments = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}/comments`, { credentials: "include" });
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
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}/activity`, { credentials: "include" });
      if (response.ok) {
        const data = await response.json();
        setLogs(data);
      }
    } catch (error) {
      console.error("Error fetching activity logs:", error);
    }
  };

  const handleAddComment = async () => {
    const content = newComment.trim();
    if (!content) return;

    const tempId = `pending-${Date.now()}`;
    const optimisticComment: VideoComment = {
      id: tempId,
      video_id: videoId,
      user_id: "",
      content,
      is_edited: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      user: { id: "", email: "", full_name: "You" },
    };
    setNewComment("");
    setComments((prev) => [...prev, optimisticComment]);
    setSubmitting(true);

    try {
      const headers: HeadersInit = { "Content-Type": "application/json" };
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}/comments`, {
        method: "POST",
        headers,
        body: JSON.stringify({ content }),
        credentials: "include",
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok && data && typeof data.id === "string") {
        const created: VideoComment = {
          id: data.id,
          video_id: data.video_id ?? videoId,
          user_id: data.user_id ?? "",
          content: data.content ?? content,
          is_edited: data.is_edited ?? false,
          edited_at: data.edited_at,
          created_at: data.created_at ?? optimisticComment.created_at,
          updated_at: data.updated_at ?? optimisticComment.updated_at,
          user: data.user ?? optimisticComment.user,
        };
        setComments((prev) => prev.map((c) => (c.id === tempId ? created : c)));
        toast({ title: "Comment added" });
        if (onChange) onChange();
      } else {
        setComments((prev) => prev.filter((c) => c.id !== tempId));
        const desc = [data?.error, data?.hint].filter(Boolean).join(" ") || response.statusText;
        toast({ title: "Failed to add comment", description: desc || undefined, variant: "destructive" });
      }
    } catch (error) {
      setComments((prev) => prev.filter((c) => c.id !== tempId));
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
          credentials: "include",
        }
      );

      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        const updatedContent = newComment.trim();
        setNewComment("");
        setEditingComment(null);
        if (data?.id) {
          setComments((prev) =>
            prev.map((c) =>
              c.id === editingComment.id
                ? {
                    ...c,
                    content: data.content ?? updatedContent,
                    is_edited: data.is_edited ?? true,
                    edited_at: data.edited_at ?? c.edited_at,
                    updated_at: data.updated_at ?? c.updated_at,
                  }
                : c
            )
          );
        } else {
          fetchComments();
        }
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
        { method: "DELETE", credentials: "include" }
      );

      if (response.ok) {
        setComments((prev) => prev.filter((c) => c.id !== commentId));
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
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-sm">
            <Activity className="h-3.5 w-3.5" />
          </span>
          <h4 className="text-sm font-semibold text-violet-800 dark:text-violet-200">Comments and activity</h4>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 text-xs text-violet-600/80 dark:text-violet-400/80 hover:text-violet-800 hover:bg-violet-100/80 dark:hover:bg-violet-900/40 rounded-lg"
          onClick={() => setShowDetails(!showDetails)}
        >
          {showDetails ? "Hide details" : "Show details"}
        </Button>
      </div>

      { }
      <div className="space-y-2">
        {editingComment && (
          <div className="flex items-center justify-between p-2.5 rounded-lg bg-violet-100/80 dark:bg-violet-900/30 border border-violet-200/60 dark:border-violet-800/40">
            <p className="text-sm font-medium text-violet-800 dark:text-violet-200">Editing comment</p>
            <Button variant="ghost" size="sm" onClick={cancelEdit} className="text-violet-600 dark:text-violet-400 rounded-lg">
              Cancel
            </Button>
          </div>
        )}
        <div className="flex gap-3">
          <Avatar className="h-8 w-8 mt-1 ring-2 ring-violet-200/80 dark:ring-violet-700/50 rounded-full">
            <AvatarFallback className="text-xs bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white font-medium">
              <User className="h-4 w-4" />
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 space-y-2">
            <Textarea
              placeholder="Write a comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              rows={1}
              className="min-h-[40px] resize-none py-2 border border-violet-200/80 dark:border-violet-700/50 rounded-xl placeholder:text-zinc-400 focus-visible:ring-violet-500 bg-white/80 dark:bg-zinc-800/50"
            />
            {(newComment.trim() || editingComment) && (
              <div className="flex justify-end">
                <Button
                  onClick={editingComment ? handleEditComment : handleAddComment}
                  disabled={submitting || !newComment.trim()}
                  size="sm"
                  className="bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-600 hover:to-fuchsia-600 text-white border-0 shadow-md rounded-lg font-medium"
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
                <div className="h-8 w-8 rounded-full bg-gray-200 animate-pulse shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-gray-200 animate-pulse" />
                  <div className="h-3 w-1/4 rounded bg-gray-200 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <p className="text-sm text-violet-600/80 dark:text-violet-400/80 text-center py-8 rounded-xl bg-violet-50/50 dark:bg-violet-950/20 border border-dashed border-violet-200/60 dark:border-violet-800/40">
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
              <div key={`${item.type}-${data.id}`} className="flex gap-3 group p-3 rounded-xl hover:bg-violet-50/50 dark:hover:bg-violet-950/20 border border-transparent hover:border-violet-200/40 dark:hover:border-violet-800/30 transition-colors">
                <Avatar className="h-8 w-8 mt-0.5 shrink-0 ring-2 ring-violet-200/60 dark:ring-violet-700/40 rounded-full">
                  <AvatarFallback className="text-xs font-medium bg-gradient-to-br from-violet-500/80 to-fuchsia-500/80 text-white">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-zinc-800 dark:text-zinc-200">
                    <span className="font-bold mr-1 text-violet-800 dark:text-violet-200">{userName}</span>
                    {isComment ? (
                      <span className="text-zinc-700 dark:text-zinc-300">{(data as VideoComment).content}</span>
                    ) : (
                      <span className="text-zinc-600 dark:text-zinc-400">{renderLogMessage(data as VideoActivityLog)}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-violet-500/80 dark:text-violet-400/80 hover:underline cursor-pointer">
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
                          className="text-xs text-[#9CA3AF] hover:text-destructive underline"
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
