"use client";

import { useState, useEffect, useRef, useImperativeHandle, forwardRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { Editor } from "@tiptap/react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Check, MoreVertical } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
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

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      
      if (target.classList.contains("comment-highlight")) {
        const markId = target.getAttribute("data-comment-id");
        if (markId) {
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
      const response = await fetch(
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
      const response = await fetch(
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
      const response = await fetch(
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
      const response = await fetch(
        `/api/documents/${documentId}/comments/${activeComment.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: replyText.trim() }),
        }
      );
      
      if (!response.ok) throw new Error("Failed to add reply");
      
      const newReply = await response.json();
      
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

  const isOwner = activeComment.user.user_id === currentUserId;

  return (
    <div
      ref={cardRef}
      className="absolute z-50 w-72 bg-white rounded-lg shadow-xl border"
      style={{ top: position.top, right: -288 }}
    >
      <div className="flex items-center justify-between p-3 pb-2">
        <div className="flex items-center gap-2">
          <Avatar className="w-8 h-8">
            <AvatarImage src={activeComment.user.avatar_url} />
            <AvatarFallback className="text-xs bg-purple-500 text-white">
              {getUserInitials(activeComment.user.full_name)}
            </AvatarFallback>
          </Avatar>
          <div>
            <div className="text-sm font-medium">
              {activeComment.user.full_name || "Unknown"}
            </div>
            <div className="text-xs text-muted-foreground">
              {formatTime(activeComment.created_at)}
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
            onClick={handleResolve}
            disabled={isSubmitting}
            title="Resolve comment"
          >
            <Check className="w-5 h-5" />
          </Button>
          
          <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen} modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreVertical className="w-5 h-5" />
              </Button>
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
                <DropdownMenuItem onClick={handleDelete} className="text-destructive">
                  Delete
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="px-3 pb-2">
        {isEditing ? (
          <div className="space-y-2">
            <textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="w-full p-2 text-sm border rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={2}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsEditing(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleEdit}
                disabled={!editText.trim() || isSubmitting}
              >
                Save
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm">{activeComment.content}</p>
        )}
      </div>

      {activeComment.replies && activeComment.replies.length > 0 && (
        <div className="px-3 pb-2 space-y-3 border-t pt-2">
          {activeComment.replies.map((reply) => (
            <div key={reply.id} className="flex gap-2">
              <Avatar className="w-6 h-6 shrink-0">
                <AvatarImage src={reply.user.avatar_url} />
                <AvatarFallback className="text-[10px] bg-blue-500 text-white">
                  {getUserInitials(reply.user.full_name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-medium truncate">
                    {reply.user.full_name || "Unknown"}
                  </span>
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {formatTime(reply.created_at)}
                  </span>
                </div>
                <p className="text-sm text-gray-700">{reply.content}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {!isEditing && (
        <div className="px-3 pb-3">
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
            className="w-full px-3 py-2 text-sm border rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
            disabled={isSubmitting}
          />
        </div>
      )}
    </div>
  );
});
