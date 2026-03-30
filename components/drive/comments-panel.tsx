"use client";

import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/lib/api-client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { X, MessageSquare } from "lucide-react";

interface CommentUser {
  user_id: string;
  full_name?: string;
  avatar_url?: string;
}

interface Reply {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
  user: CommentUser;
}

interface Comment {
  id: string;
  content: string;
  mark_id: string;
  quoted_text: string;
  created_at: string;
  user: CommentUser;
  replies?: Reply[];
}

interface CommentsPanelProps {
  documentId: string;
  onClose: () => void;
}

export function CommentsPanel({ documentId, onClose }: CommentsPanelProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchComments = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/documents/${documentId}/comments`);
      if (!res.ok) return;
      const data = await res.json();
      setComments(Array.isArray(data) ? data : data.comments || []);
    } catch (err) {
      console.error("Failed to fetch comments:", err);
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    fetchComments();
  }, [fetchComments]);

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    const time = date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    if (isToday) return time;
    return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${time}`;
  };

  const getInitials = (name?: string) => {
    if (!name) return "?";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  const scrollToComment = (markId: string) => {
    const el = document.querySelector(`[data-comment-id="${markId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-2", "ring-blue-400", "ring-offset-1");
      setTimeout(() => {
        el.classList.remove("ring-2", "ring-blue-400", "ring-offset-1");
      }, 2000);
    }
  };

  return (
    <div className="w-full flex flex-col bg-white rounded-2xl shadow-[0_1px_3px_1px_rgba(0,0,0,0.08),0_4px_16px_rgba(0,0,0,0.06)] border border-gray-200/60 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <span className="text-sm font-medium text-gray-900">Comments</span>
        <button
          onClick={onClose}
          className="h-7 w-7 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors"
        >
          <X className="h-4 w-4 text-gray-400" />
        </button>
      </div>

      {/* Comments list */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="px-4 py-6">
            <div className="animate-pulse space-y-3">
              <div className="h-12 bg-gray-50 rounded-xl" />
              <div className="h-12 bg-gray-50 rounded-xl" />
            </div>
          </div>
        ) : comments.length === 0 ? (
          <div className="px-4 pt-4 pb-6 text-center">
            <div className="h-10 w-10 rounded-full bg-gray-50 flex items-center justify-center mx-auto mb-3">
              <MessageSquare className="h-5 w-5 text-gray-300" />
            </div>
            <p className="text-sm font-medium text-gray-400">No comments yet</p>
            <p className="text-xs text-gray-400 mt-1">
              Select text in the document to add a comment
            </p>
          </div>
        ) : (
          <div className="px-2 pb-2 space-y-0.5">
            {comments.map((comment) => {
              const user = comment.user ?? { user_id: (comment as any).user_id, full_name: undefined, avatar_url: undefined };
              return (
              <button
                key={comment.id}
                onClick={() => scrollToComment(comment.mark_id)}
                className="w-full text-left px-3 py-3 rounded-xl hover:bg-gray-50 transition-colors"
              >
                {/* Author + time */}
                <div className="flex items-center gap-2.5 mb-1.5">
                  <Avatar className="w-7 h-7">
                    <AvatarImage src={user.avatar_url} />
                    <AvatarFallback className="text-[10px] bg-blue-100 text-blue-700 font-medium">
                      {getInitials(user.full_name)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-sm font-medium text-gray-900 truncate">
                    {user.full_name || "Unknown"}
                  </span>
                  <span className="text-xs text-gray-400 shrink-0 ml-auto">
                    {formatTime(comment.created_at)}
                  </span>
                </div>

                {/* Quoted text */}
                {comment.quoted_text && (
                  <div className="text-xs text-gray-400 border-l-2 border-gray-200 pl-2 mb-1.5 ml-9 line-clamp-1">
                    &ldquo;{comment.quoted_text}&rdquo;
                  </div>
                )}

                {/* Content */}
                <p className="text-sm text-gray-600 ml-9 line-clamp-2 whitespace-pre-wrap break-words">{comment.content}</p>

                {/* Reply count */}
                {comment.replies && comment.replies.length > 0 && (
                  <p className="text-xs text-blue-600 font-medium mt-1.5 ml-9">
                    {comment.replies.length} {comment.replies.length === 1 ? "reply" : "replies"}
                  </p>
                )}
              </button>
            );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
