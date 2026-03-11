"use client";

import { useState, useEffect, useRef, useImperativeHandle, forwardRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { Editor } from "@tiptap/react";
import { useToast } from "@/hooks/use-toast";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Check, MoreVertical } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

interface Reply {
  id: string;
  user_id: string;
  content: string;
  is_edited?: boolean;
  edited_at?: string;
  created_at: string;
  user: {
    user_id: string;
    full_name?: string;
    avatar_url?: string;
  };
}

interface Comment {
  id: string;
  content: string;
  mark_id: string;
  quoted_text: string;
  created_at: string;
  user: {
    user_id: string;
    full_name?: string;
    avatar_url?: string;
  };
  replies?: Reply[];
}

interface CommentCardProps {
  editor: Editor;
  documentId: string;
  currentUserId: string;
}

export interface CommentCardRef {
  showComment: (comment: Comment, element: HTMLElement) => void;
}

export const CommentCard = forwardRef<CommentCardRef, CommentCardProps>(
  function CommentCard({ editor, documentId, currentUserId }, ref) {
  const [activeComment, setActiveComment] = useState<Comment | null>(null);
  const [position, setPosition] = useState({ top: 0 });
  const [replyText, setReplyText] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const commentCacheRef = useRef<Map<string, Comment>>(new Map());
  const { toast } = useToast();

  const showComment = (comment: Comment, element: HTMLElement) => {
    setActiveComment(comment);
    
    commentCacheRef.current.set(comment.mark_id, comment);
    
    const editorRect = editor.view.dom.getBoundingClientRect();
    const elementRect = element.getBoundingClientRect();
    
    setPosition({
      top: elementRect.top - editorRect.top + editor.view.dom.scrollTop,
    });
  };

  useImperativeHandle(ref, () => ({
    showComment,
  }));

  useEffect(() => {
    if (!editor) return;

    const clearHighlightActive = () => {
      editor.view.dom
        .querySelectorAll(".comment-highlight.highlight-active")
        .forEach((el) => el.classList.remove("highlight-active"));
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;

      if (target.classList.contains("comment-highlight")) {
        const markId = target.getAttribute("data-comment-id");
        if (markId) {
          // Activate highlight for this comment
          clearHighlightActive();
          editor.view.dom
            .querySelectorAll(`[data-comment-id="${markId}"]`)
            .forEach((el) => el.classList.add("highlight-active"));
          fetchComment(markId, target);
        }
        return;
      }

      if (cardRef.current?.contains(target)) {
        return;
      }

      if (
        target.closest('[role="menu"]') ||
        target.closest('[data-radix-popper-content-wrapper]')
      ) {
        return;
      }

      clearHighlightActive();
      setActiveComment(null);
    };

    document.addEventListener("click", handleClick);

    return () => {
      document.removeEventListener("click", handleClick);
    };
  }, [editor]);

  const fetchComment = async (markId: string, element: HTMLElement) => {
    const editorRect = editor.view.dom.getBoundingClientRect();
    const elementRect = element.getBoundingClientRect();
    setPosition({
      top: elementRect.top - editorRect.top + editor.view.dom.scrollTop,
    });

    const cachedComment = commentCacheRef.current.get(markId);
    if (cachedComment) {
      setActiveComment(cachedComment);
      fetchAndUpdateComment(markId);
      return;
    }

    await fetchAndUpdateComment(markId);
  };

  const fetchAndUpdateComment = async (markId: string) => {
    try {
      const response = await apiFetch(`/api/documents/${documentId}/comments?markId=${markId}`);
      
      if (!response.ok) {
        if (response.status === 404) {
          commentCacheRef.current.delete(markId);
          setActiveComment(null);
          return;
        }
        const errorData = await response.json().catch(() => ({}));
        console.error("Failed to fetch comment:", response.status, errorData);
        toast({ title: "Failed to load comment", variant: "destructive" });
        return;
      }
      
      const data = await response.json();
      if (data.comment) {
        commentCacheRef.current.set(markId, data.comment);
        setActiveComment(data.comment);
      }
    } catch (error) {
      console.error("Error fetching comment:", error);
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    
    const time = date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    
    if (isToday) {
      return `${time} Today`;
    }
    return `${time} ${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  };

  const getUserInitials = (name?: string) => {
    if (name) {
      return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
    }
    return "?";
  };

  const handleResolve = async () => {
    if (!activeComment) return;

    setIsSubmitting(true);
    try {
      const response = await apiFetch(
        `/api/documents/${documentId}/comments/${activeComment.id}`,
        { method: "DELETE" }
      );

      if (!response.ok) throw new Error("Failed to resolve comment");

      const { doc, tr } = editor.state;
      doc.descendants((node, pos) => {
        node.marks.forEach((mark) => {
          if (mark.type.name === "comment" && mark.attrs.commentId === activeComment.mark_id) {
            tr.removeMark(pos, pos + node.nodeSize, mark.type);
          }
        });
      });
      editor.view.dispatch(tr);

      toast({ title: "Comment resolved" });
      setActiveComment(null);
    } catch (error) {
      console.error("Error resolving comment:", error);
      toast({ title: "Failed to resolve comment", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = async () => {
    if (!activeComment || !editText.trim()) return;

    setIsSubmitting(true);
    try {
      const response = await apiFetch(
        `/api/documents/${documentId}/comments/${activeComment.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: editText.trim() }),
        }
      );

      if (!response.ok) throw new Error("Failed to update comment");

      setActiveComment({ ...activeComment, content: editText.trim() });
      setIsEditing(false);
      toast({ title: "Comment updated" });
    } catch (error) {
      console.error("Error updating comment:", error);
      toast({ title: "Failed to update comment", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!activeComment) return;

    setIsSubmitting(true);
    try {
      const response = await apiFetch(
        `/api/documents/${documentId}/comments/${activeComment.id}`,
        { method: "DELETE" }
      );

      if (!response.ok) throw new Error("Failed to delete comment");

      const { doc, tr } = editor.state;
      doc.descendants((node, pos) => {
        node.marks.forEach((mark) => {
          if (mark.type.name === "comment" && mark.attrs.commentId === activeComment.mark_id) {
            tr.removeMark(pos, pos + node.nodeSize, mark.type);
          }
        });
      });
      editor.view.dispatch(tr);

      toast({ title: "Comment deleted" });
      setActiveComment(null);
    } catch (error) {
      console.error("Error deleting comment:", error);
      toast({ title: "Failed to delete comment", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReply = async () => {
    if (!activeComment || !replyText.trim()) return;

    setIsSubmitting(true);
    try {
      const response = await apiFetch(
        `/api/documents/${documentId}/comments/${activeComment.id}/replies`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: replyText.trim() }),
        }
      );

      if (!response.ok) throw new Error("Failed to add reply");

      const json = await response.json();
      const row = json?.data ?? json;
      const newReply: Reply = {
        ...row,
        user: row?.user ?? {
          user_id: row?.user_id ?? "",
          full_name: undefined,
          avatar_url: undefined,
        },
      };

      const updatedComment = {
        ...activeComment,
        replies: [...(activeComment.replies || []), newReply],
      };
      setActiveComment(updatedComment);

      commentCacheRef.current.set(activeComment.mark_id, updatedComment);

      setReplyText("");
    } catch (error) {
      console.error("Error adding reply:", error);
      toast({ title: "Failed to add reply", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!activeComment) return null;

  const user = activeComment.user ?? { user_id: (activeComment as any).user_id, full_name: undefined, avatar_url: undefined };
  const isOwner = user.user_id === currentUserId;

  return (
    <div
      ref={cardRef}
      className="absolute z-50 w-80 bg-white rounded-2xl shadow-[0_1px_3px_1px_rgba(0,0,0,0.08),0_4px_16px_rgba(0,0,0,0.06)] border border-gray-200/60 overflow-hidden"
      style={{ top: position.top, right: -340 }}
    >
      {/* Author header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <div className="flex items-center gap-2.5">
          <Avatar className="w-8 h-8">
            <AvatarImage src={user.avatar_url} />
            <AvatarFallback className="text-xs bg-blue-100 text-blue-700 font-medium">
              {getUserInitials(user.full_name)}
            </AvatarFallback>
          </Avatar>
          <div>
            <div className="text-sm font-medium text-gray-900">
              {user.full_name || "Unknown"}
            </div>
            <div className="text-xs text-gray-400">
              {formatTime(activeComment.created_at)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            className="h-8 w-8 flex items-center justify-center rounded-full text-blue-600 hover:bg-blue-50 transition-colors disabled:opacity-50"
            onClick={handleResolve}
            disabled={isSubmitting}
            title="Resolve comment"
          >
            <Check className="w-4.5 h-4.5" />
          </button>

          <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen} modal={false}>
            <DropdownMenuTrigger asChild>
              <button className="h-8 w-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors">
                <MoreVertical className="w-4 h-4 text-gray-400" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onCloseAutoFocus={(e) => e.preventDefault()}>
              {isOwner && (
                <DropdownMenuItem onClick={() => {
                  setEditText(activeComment.content);
                  setIsEditing(true);
                }}>
                  Edit
                </DropdownMenuItem>
              )}
              {isOwner && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleDelete} className="text-destructive">
                    Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Comment content */}
      <div className="px-4 pb-3">
        {isEditing ? (
          <div className="space-y-2">
            <textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-300 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 placeholder:text-gray-400 transition-colors"
              rows={2}
              autoFocus
            />
            <div className="flex justify-end gap-1.5">
              <button
                onClick={() => setIsEditing(false)}
                disabled={isSubmitting}
                className="px-3 py-1.5 text-sm font-medium text-blue-600 hover:bg-blue-50 rounded-full transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleEdit}
                disabled={!editText.trim() || isSubmitting}
                className={`px-4 py-1.5 text-sm font-medium rounded-full transition-colors ${
                  editText.trim()
                    ? "bg-gray-900 text-white hover:bg-gray-800"
                    : "text-gray-400 bg-gray-100 cursor-not-allowed"
                } disabled:opacity-60`}
              >
                Save
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-gray-700">{activeComment.content}</p>
        )}
      </div>

      {/* Replies */}
      {activeComment.replies && activeComment.replies.length > 0 && (
        <div className="px-4 pb-3 space-y-3 border-t border-gray-100 pt-3">
          {activeComment.replies.map((reply) => {
            const replyUser = reply.user ?? { user_id: (reply as any).user_id, full_name: undefined, avatar_url: undefined };
            return (
            <div key={reply.id} className="flex gap-2.5">
              <Avatar className="w-6 h-6 shrink-0 mt-0.5">
                <AvatarImage src={replyUser.avatar_url} />
                <AvatarFallback className="text-[10px] bg-blue-100 text-blue-700 font-medium">
                  {getUserInitials(replyUser.full_name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-medium text-gray-900 truncate">
                    {replyUser.full_name || "Unknown"}
                  </span>
                  <span className="text-[10px] text-gray-400 shrink-0">
                    {formatTime(reply.created_at)}
                  </span>
                </div>
                <p className="text-sm text-gray-600">{reply.content}</p>
              </div>
            </div>
          );
          })}
        </div>
      )}

      {/* Reply input */}
      {!isEditing && (
        <div className="px-4 pb-3">
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleReply();
              }
            }}
            placeholder="Reply..."
            className="w-full px-3.5 py-2 text-sm rounded-full border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 placeholder:text-gray-400 transition-colors disabled:opacity-50"
            disabled={isSubmitting}
          />
        </div>
      )}
    </div>
  );
});
