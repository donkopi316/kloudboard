"use client";

import { useState, useEffect, useRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { Editor } from "@tiptap/react";
import { useToast } from "@/hooks/use-toast";
import { selectionPreviewKey } from "@/lib/tiptap/selection-preview";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Loader2 } from "lucide-react";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  full_name?: string;
  avatar_url?: string | null;
}

interface CommentBubbleProps {
  editor: Editor;
  documentId: string;
  currentUserId: string;
  currentUserName?: string;
  currentUserAvatar?: string;
  teamMembers?: TeamMember[];
  onCommentCreated?: (comment: any, element: HTMLElement) => void;
}

export function CommentBubble({
  editor,
  documentId,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  teamMembers = [],
  onCommentCreated,
}: CommentBubbleProps) {
  const [showButton, setShowButton] = useState(false);
  const [showInput, setShowInput] = useState(false);
  const [position, setPosition] = useState({ top: 0 });
  const [commentText, setCommentText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectionInfo, setSelectionInfo] = useState<{ from: number; to: number; text: string } | null>(null);

  // @mention state
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionStartIndex, setMentionStartIndex] = useState<number | null>(null);
  const [mentionSearch, setMentionSearch] = useState("");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const mentionRef = useRef<HTMLDivElement>(null);
  const commentTextRef = useRef(commentText);
  commentTextRef.current = commentText;
  const { toast } = useToast();

  useEffect(() => {
    if (!editor) return;

    const updateSelection = () => {
      const { from, to } = editor.state.selection;
      const hasSelection = from !== to;
      const isImage = editor.isActive("image");

      if (hasSelection && !isImage && !showInput) {
        const { view } = editor;
        // Position at the bottom of the selection (end position)
        const endCoords = view.coordsAtPos(to);
        const editorRect = view.dom.getBoundingClientRect();

        setPosition({
          top: endCoords.bottom - editorRect.top + view.dom.scrollTop + 4,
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

      // Close comment input if the selection changed — but only if user hasn't started typing
      if (showInput && !isSubmitting && !commentTextRef.current.trim()) {
        // Clear selection preview highlight
        editor.view.dispatch(
          editor.state.tr.setMeta(selectionPreviewKey, null)
        );
        setShowInput(false);
        setCommentText("");
        setSelectionInfo(null);
        setMentionOpen(false);
      }
    };

    editor.on("selectionUpdate", updateSelection);

    return () => {
      editor.off("selectionUpdate", updateSelection);
    };
  }, [editor, showInput, isSubmitting]);

  // Close on click outside the comment card
  useEffect(() => {
    if (!showInput) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        cardRef.current &&
        !cardRef.current.contains(target) &&
        !commentTextRef.current.trim()
      ) {
        // Clear selection preview highlight
        editor.view.dispatch(
          editor.state.tr.setMeta(selectionPreviewKey, null)
        );
        setShowInput(false);
        setCommentText("");
        setSelectionInfo(null);
        setMentionOpen(false);
      }
    };

    const timer = setTimeout(() => {
      document.addEventListener("mousedown", handleClickOutside);
    }, 0);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showInput]);

  useEffect(() => {
    if (showInput && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [showInput]);

  // Listen for trigger from EditorSideActions comment button
  useEffect(() => {
    if (!editor) return;
    const handler = () => {
      if (selectionInfo) {
        // Show yellow preview highlight on the selected text
        editor.view.dispatch(
          editor.state.tr.setMeta(selectionPreviewKey, {
            from: selectionInfo.from,
            to: selectionInfo.to,
          })
        );
        setShowInput(true);
        setShowButton(false);
      }
    };
    editor.view.dom.addEventListener("trigger-comment-input", handler);
    return () => {
      editor.view.dom.removeEventListener("trigger-comment-input", handler);
    };
  }, [editor, selectionInfo]);

  // --- @mention logic ---
  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const cursorPos = e.target.selectionStart || 0;
    setCommentText(value);

    const textBeforeCursor = value.substring(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf("@");

    if (lastAtIndex !== -1) {
      const textAfterAt = textBeforeCursor.substring(lastAtIndex + 1);
      const charBeforeAt = lastAtIndex > 0 ? textBeforeCursor[lastAtIndex - 1] : " ";
      if (
        (charBeforeAt === " " || charBeforeAt === "\n" || lastAtIndex === 0) &&
        !textAfterAt.includes(" ") &&
        !textAfterAt.includes("\n")
      ) {
        setMentionOpen(true);
        setMentionStartIndex(lastAtIndex);
        setMentionSearch(textAfterAt.toLowerCase());
        return;
      }
    }
    setMentionOpen(false);
    setMentionStartIndex(null);
  };

  const handleMentionSelect = (member: TeamMember) => {
    if (mentionStartIndex === null || !textareaRef.current) return;

    const displayName = member.full_name || member.email?.split("@")[0] || "user";
    const cursorPos = textareaRef.current.selectionStart || commentText.length;
    const beforeMention = commentText.substring(0, mentionStartIndex);
    const afterMention = commentText.substring(cursorPos);

    const newText = `${beforeMention}@${displayName} ${afterMention}`;
    setCommentText(newText);
    setMentionOpen(false);
    setMentionStartIndex(null);

    setTimeout(() => {
      if (textareaRef.current) {
        const newCursorPos = beforeMention.length + displayName.length + 2;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
      }
    }, 0);
  };

  const filteredMembers = teamMembers.filter((member) => {
    if (member.user_id === currentUserId) return false;
    const name = member.full_name?.toLowerCase() || "";
    const email = member.email?.toLowerCase() || "";
    return name.includes(mentionSearch) || email.includes(mentionSearch);
  });

  const clearSelectionPreview = () => {
    editor.view.dispatch(
      editor.state.tr.setMeta(selectionPreviewKey, null)
    );
  };

  const submitComment = async () => {
    if (!commentText.trim() || !selectionInfo) return;

    // Capture current values so we can use them after async boundaries
    const text = commentText.trim();
    const selection = selectionInfo;
    const markId = `comment-${Date.now()}-${Math.random().toString(36).substring(7)}`;

    setIsSubmitting(true);

    // Optimistic UI: immediately apply the comment mark and close the input
    clearSelectionPreview();
    editor
      .chain()
      .focus()
      .setTextSelection({ from: selection.from, to: selection.to })
      .setComment(markId)
      .run();

    const optimisticComment = {
      id: markId,
      mark_id: markId,
      quoted_text: selection.text,
      content: text,
      created_at: new Date().toISOString(),
      user: {
        user_id: currentUserId,
        full_name: currentUserName,
        avatar_url: currentUserAvatar,
      },
    };

    setTimeout(() => {
      const highlightElement = editor.view.dom.querySelector(
        `[data-comment-id="${markId}"]`
      ) as HTMLElement | null;
      if (highlightElement && onCommentCreated) {
        onCommentCreated(optimisticComment, highlightElement);
      }
    }, 0);

    setCommentText("");
    setShowInput(false);
    setSelectionInfo(null);
    setMentionOpen(false);

    try {
      const response = await apiFetch(`/api/documents/${documentId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: text,
          markId,
          quotedText: selection.text,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to save comment");
      }

      // If the server returns richer data (e.g. with database ID), we could
      // propagate it to any caches here in the future.
    } catch (error) {
      console.error("Error adding comment:", error);
      toast({ title: "Failed to add comment", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const cancelComment = () => {
    clearSelectionPreview();
    setCommentText("");
    setShowInput(false);
    setSelectionInfo(null);
    setMentionOpen(false);
  };

  const getUserInitials = () => {
    if (currentUserName) {
      return currentUserName.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
    }
    return "?";
  };

  return (
    <>
      {showInput && (
        <div
          ref={cardRef}
          className="absolute z-50 w-80 -right-[340px]"
          style={{ top: position.top }}
        >
          <div className="bg-white rounded-2xl shadow-[0_1px_3px_1px_rgba(0,0,0,0.08),0_4px_16px_rgba(0,0,0,0.06)] border border-gray-200/60 overflow-hidden">
            {/* User info */}
            <div className="flex items-center gap-2.5 px-4 pt-4 pb-2">
              <Avatar className="w-8 h-8">
                <AvatarImage src={currentUserAvatar} />
                <AvatarFallback className="text-xs bg-blue-100 text-blue-700 font-medium">
                  {getUserInitials()}
                </AvatarFallback>
              </Avatar>
              <span className="text-sm font-medium text-gray-900">
                {currentUserName || "You"}
              </span>
            </div>

            {/* Input */}
            <div className="px-4 pb-3 relative">
              <textarea
                ref={textareaRef}
                value={commentText}
                onChange={handleTextareaChange}
                onKeyDown={(e) => {
                  if (mentionOpen && filteredMembers.length > 0) {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleMentionSelect(filteredMembers[0]);
                      return;
                    }
                    if (e.key === "Escape") {
                      e.preventDefault();
                      setMentionOpen(false);
                      return;
                    }
                  }
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submitComment();
                  }
                  if (e.key === "Escape") {
                    cancelComment();
                  }
                }}
                placeholder="Comment or add others with @"
                rows={3}
                className="w-full min-h-[4.5rem] px-3.5 py-2 text-sm rounded-xl border border-gray-300 bg-white resize-y focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 placeholder:text-gray-400 transition-colors"
                disabled={isSubmitting}
              />

              {/* @mention dropdown */}
              {mentionOpen && filteredMembers.length > 0 && (
                <div
                  ref={mentionRef}
                  className="absolute left-4 right-4 top-full mt-1 bg-white rounded-xl shadow-lg border border-gray-200/80 py-1 z-50 max-h-40 overflow-y-auto"
                >
                  {filteredMembers.map((member) => (
                    <button
                      key={member.user_id}
                      className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50 transition-colors text-left"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleMentionSelect(member);
                      }}
                    >
                      <Avatar className="w-6 h-6">
                        <AvatarImage src={member.avatar_url || undefined} />
                        <AvatarFallback className="text-[10px] bg-blue-100 text-blue-700 font-medium">
                          {(member.full_name?.[0] || member.email?.[0] || "?").toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm font-medium text-gray-900 truncate">
                          {member.full_name || member.email?.split("@")[0]}
                        </span>
                        {member.full_name && member.email && (
                          <span className="text-xs text-gray-400 truncate">
                            {member.email}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-1.5 px-4 pb-3">
              <button
                onClick={cancelComment}
                disabled={isSubmitting}
                className="px-3 py-1.5 text-sm font-medium text-blue-600 hover:bg-blue-50 rounded-full transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={submitComment}
                disabled={!commentText.trim() || isSubmitting}
                className={`inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-full transition-colors ${
                  commentText.trim()
                    ? "bg-gray-900 text-white hover:bg-gray-800"
                    : "text-gray-400 bg-gray-100 cursor-not-allowed"
                } disabled:opacity-60`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Commenting...</span>
                  </>
                ) : (
                  "Comment"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
