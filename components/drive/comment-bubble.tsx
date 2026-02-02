"use client";

import { useState, useEffect, useRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { Editor } from "@tiptap/react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MessageSquarePlus } from "lucide-react";

interface CommentBubbleProps {
  editor: Editor;
  documentId: string;
  currentUserId: string;
  currentUserName?: string;
  currentUserAvatar?: string;
  onCommentCreated?: (comment: any, element: HTMLElement) => void;
}

export function CommentBubble({
  editor,
  documentId,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  onCommentCreated,
}: CommentBubbleProps) {
  const [showButton, setShowButton] = useState(false);
  const [showInput, setShowInput] = useState(false);
  const [position, setPosition] = useState({ top: 0 });
  const [commentText, setCommentText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectionInfo, setSelectionInfo] = useState<{ from: number; to: number; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!editor) return;

    const updateSelection = () => {
      const { from, to } = editor.state.selection;
      const hasSelection = from !== to;
      const isImage = editor.isActive("image");

      if (hasSelection && !isImage && !showInput) {
        const { view } = editor;
        const startCoords = view.coordsAtPos(from);
        
        const editorRect = view.dom.getBoundingClientRect();
        
        setPosition({
          top: startCoords.top - editorRect.top + view.dom.scrollTop - 4,
        });
        
        setSelectionInfo({
          from,
          to,
          text: editor.state.doc.textBetween(from, to, " "),
        });
        setShowButton(true);
      } else if (!showInput) {
        setShowButton(false);
        setSelectionInfo(null);
      }
    };

    editor.on("selectionUpdate", updateSelection);

    return () => {
      editor.off("selectionUpdate", updateSelection);
    };
  }, [editor, showInput]);

  useEffect(() => {
    if (showInput && inputRef.current) {
      inputRef.current.focus();
    }
  }, [showInput]);

  const openCommentInput = () => {
    if (!selectionInfo) return;
    
    setShowInput(true);
    setShowButton(false);
  };

  const submitComment = async () => {
    if (!commentText.trim() || !selectionInfo) return;

    setIsSubmitting(true);
    try {
      const markId = `comment-${Date.now()}-${Math.random().toString(36).substring(7)}`;

      const response = await apiFetch(`/api/documents/${documentId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: commentText.trim(),
          markId,
          quotedText: selectionInfo.text,
        }),
      });

      if (!response.ok) throw new Error("Failed to save comment");

      const savedComment = await response.json();

      editor
        .chain()
        .focus()
        .setTextSelection({ from: selectionInfo.from, to: selectionInfo.to })
        .setComment(markId)
        .run();

      toast({ title: "Comment added" });

      setTimeout(() => {
        const highlightElement = editor.view.dom.querySelector(
          `[data-comment-id="${markId}"]`
        ) as HTMLElement;
        if (highlightElement && onCommentCreated) {
          onCommentCreated(savedComment, highlightElement);
        }
      }, 50);
      
      setCommentText("");
      setShowInput(false);
      setSelectionInfo(null);
    } catch (error) {
      console.error("Error adding comment:", error);
      toast({ title: "Failed to add comment", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const cancelComment = () => {
    setCommentText("");
    setShowInput(false);
    setSelectionInfo(null);
  };

  const getUserInitials = () => {
    if (currentUserName) {
      return currentUserName.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
    }
    return "?";
  };

  return (
    <>
      {}
      {showButton && (
        <div
          className="absolute z-40 transition-all duration-150 -right-[18px]"
          style={{ top: position.top }}
        >
          <button
            type="button"
            onClick={openCommentInput}
            className="w-9 h-9 flex items-center justify-center bg-white border rounded-lg shadow-md hover:bg-gray-50 transition-colors"
            title="Add comment"
          >
            <MessageSquarePlus className="w-5 h-5 text-gray-600" />
          </button>
        </div>
      )}

      {}
      {showInput && (
        <div
          className="absolute z-50 w-72 bg-white rounded-lg shadow-xl border p-3 -right-[300px]"
          style={{ top: position.top }}
        >
          {}
          <div className="flex items-center gap-2 mb-2">
            <Avatar className="w-7 h-7">
              <AvatarImage src={currentUserAvatar} />
              <AvatarFallback className="text-xs">{getUserInitials()}</AvatarFallback>
            </Avatar>
            <span className="text-sm font-medium">{currentUserName || "You"}</span>
          </div>

          {}
          <input
            ref={inputRef}
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submitComment();
              }
              if (e.key === "Escape") {
                cancelComment();
              }
            }}
            placeholder="Comment or add others with @"
            className="w-full px-3 py-2 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={isSubmitting}
          />

          {}
          <div className="flex justify-end gap-2 mt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={cancelComment}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={submitComment}
              disabled={!commentText.trim() || isSubmitting}
            >
              Comment
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
