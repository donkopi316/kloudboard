"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { ChannelMessageWithUser } from "@/lib/types/chat.types";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { X, Smile, SmilePlus, MoreVertical, Copy, Pencil, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { format } from "date-fns";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import dynamic from "next/dynamic";
import { SuggestionMode, Categories, EmojiStyle } from "emoji-picker-react";

const EmojiPickerBase = dynamic(() => import("emoji-picker-react"), { ssr: false });

function ThreadEmojiPicker({ onEmojiClick }: { onEmojiClick: (emoji: string) => void }) {
  return (
    <EmojiPickerBase
      onEmojiClick={(emojiData) => onEmojiClick(emojiData.emoji)}
      width={320}
      height={380}
      emojiStyle={EmojiStyle.NATIVE}
      searchPlaceholder="Search emoji..."
      suggestedEmojisMode={SuggestionMode.RECENT}
      categories={[
        { category: Categories.SMILEYS_PEOPLE, name: "Smileys & People" },
        { category: Categories.ANIMALS_NATURE, name: "Animals & Nature" },
        { category: Categories.FOOD_DRINK, name: "Food & Drink" },
        { category: Categories.TRAVEL_PLACES, name: "Travel & Places" },
        { category: Categories.ACTIVITIES, name: "Activities" },
        { category: Categories.OBJECTS, name: "Objects" },
        { category: Categories.SYMBOLS, name: "Symbols" },
        { category: Categories.FLAGS, name: "Flags" },
      ]}
    />
  );
}

interface ReactionData {
  emoji: string;
  count: number;
  users: string[];
  hasReacted: boolean;
}

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string;
  full_name?: string;
  avatar_url?: string | null;
}

interface ThreadPanelProps {
  parentMessage: ChannelMessageWithUser | null;
  onClose: () => void;
  userId: string;
  projectId: string;
  teamMembers: TeamMember[];
}

/* ---------- ThreadMessageRow ---------- */
function ThreadMessageRow({
  message,
  userId,
  projectId,
  teamMembers,
  onDelete,
}: {
  message: ChannelMessageWithUser;
  userId: string;
  projectId: string;
  teamMembers: TeamMember[];
  onDelete?: (id: string) => void;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [reactions, setReactions] = useState<ReactionData[]>([]);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [editSaving, setEditSaving] = useState(false);
  const { toast } = useToast();
  const supabase = createClient();

  const author = teamMembers.find(tm => tm.user_id === message.user_id);
  const userName = message.user_name || author?.full_name || "Unknown";
  const isOwn = message.user_id === userId;

  const fetchReactions = useCallback(async (silent = false) => {
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/reactions`
      );
      if (res.ok) {
        const data = await res.json();
        const grouped = data.grouped || [];
        setReactions(grouped);
      }
    } catch {
      if (!silent) console.error("Failed to fetch reactions");
    }
  }, [message.id, message.channel_id, projectId, userId]);

  useEffect(() => {
    fetchReactions(true);
  }, [fetchReactions]);

  const handleAddReaction = async (emoji: string) => {
    const existing = reactions.find(r => r.emoji === emoji && r.hasReacted);

    if (existing) {
      setReactions(prev => prev.map(r => r.emoji === emoji ? { ...r, count: r.count - 1, hasReacted: false } : r).filter(r => r.count > 0));
    } else {
      const found = reactions.find(r => r.emoji === emoji);
      if (found) {
        setReactions(prev => prev.map(r => r.emoji === emoji ? { ...r, count: r.count + 1, hasReacted: true } : r));
      } else {
        setReactions(prev => [...prev, { emoji, count: 1, users: [userId], hasReacted: true }]);
      }
    }
    setReactionPickerOpen(false);

    try {
      if (existing) {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/reactions?emoji=${encodeURIComponent(emoji)}`,
          { method: "DELETE" }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          console.error("Failed to remove reaction:", err);
          toast({ title: "Error", description: err.error || "Failed to remove reaction", variant: "destructive" });
        }
      } else {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/channels/${message.channel_id}/messages/${message.id}/reactions`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ emoji }) }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          console.error("Failed to add reaction:", err);
          toast({ title: "Error", description: err.error || "Failed to add reaction", variant: "destructive" });
        }
      }
      fetchReactions(true);
    } catch (error) {
      console.error("Error toggling reaction:", error);
      toast({ title: "Error", description: "Failed to update reaction", variant: "destructive" });
      fetchReactions(true);
    }
  };

  const handleEdit = async () => {
    if (!editContent.trim() || editContent.trim() === message.content) {
      setIsEditing(false);
      setEditContent(message.content);
      return;
    }
    setEditSaving(true);
    try {
      const { error } = await supabase
        .from("channel_messages")
        .update({ content: editContent.trim(), is_edited: true })
        .eq("id", message.id);
      if (error) throw error;
      message.content = editContent.trim();
      message.is_edited = true;
      setIsEditing(false);
    } catch {
      toast({ title: "Error", description: "Failed to edit message", variant: "destructive" });
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteMessage = async () => {
    try {
      const { error } = await supabase
        .from("channel_messages")
        .update({ is_deleted: true })
        .eq("id", message.id);
      if (error) throw error;
      onDelete?.(message.id);
    } catch {
      toast({ title: "Error", description: "Failed to delete message", variant: "destructive" });
    }
  };

  // Kloudie review notification
  const reviewMatch = message.content.match(/^🔍 REVIEW_NOTIFICATION:(.+)$/);
  if (reviewMatch) {
    const fileId = reviewMatch[1];
    const reviewUrl = `/projects/${projectId}/drive?file=${fileId}&review=true`;
    return (
      <div className="px-5 pt-1.5 pb-1">
        <a
          href={reviewUrl}
          className="block no-underline"
        >
          <div className="group relative flex items-center gap-3 px-3 py-2.5 rounded-lg bg-white border border-[#E4E7EB] hover:border-gray-300 hover:shadow-sm transition-all cursor-pointer">
            <div className="h-8 w-8 rounded-lg bg-gray-900 flex items-center justify-center shrink-0">
              <svg className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-sm text-gray-900">Review completed</span>
                <span className="text-xs text-gray-500">by {userName}</span>
              </div>
            </div>
            <svg className="h-4 w-4 text-gray-400 group-hover:text-gray-600 group-hover:translate-x-0.5 shrink-0 transition-all" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </div>
        </a>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "group relative px-5 pt-1.5 pb-1 transition-colors",
        !isEditing && "hover:bg-gray-100/60",
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => { setIsHovered(false); setReactionPickerOpen(false); }}
    >
      <div className="flex items-start gap-3">
        <Avatar className="h-9 w-9 rounded-lg flex-shrink-0">
          <AvatarImage src={message.user_avatar_url} className="rounded-lg" />
          <AvatarFallback className="rounded-lg text-xs">{getInitials(userName)}</AvatarFallback>
        </Avatar>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-1.5 mb-0.5">
            <span className="font-bold text-[15px] text-gray-900">{userName}</span>
            <span className="text-xs text-muted-foreground">
              {format(new Date(message.created_at), "h:mm a")}
            </span>
            {message.is_edited && (
              <span className="text-xs text-muted-foreground">(edited)</span>
            )}
          </div>

          {isEditing ? (
            <div className="space-y-1.5">
              <div className="rounded-lg border border-[#E4E7EB] bg-white shadow-sm overflow-hidden focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary transition-shadow">
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleEdit(); }
                    if (e.key === "Escape") { setIsEditing(false); setEditContent(message.content); }
                  }}
                  className="w-full px-3 py-2 text-sm resize-none focus:outline-none bg-transparent min-h-[60px] max-h-[160px]"
                  rows={2}
                  autoFocus
                />
                <div className="flex items-center justify-between px-2 py-1.5 border-t border-[#E4E7EB] bg-gray-50/50">
                  <div className="flex items-center gap-3 text-[11px] text-gray-400">
                    <span>
                      <kbd className="px-1 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">Esc</kbd> cancel
                    </span>
                    <span>
                      <kbd className="px-1 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">&crarr;</kbd> save
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { setIsEditing(false); setEditContent(message.content); }}>
                      Cancel
                    </Button>
                    <Button size="sm" className="h-7 px-3 text-xs" onClick={handleEdit} disabled={editSaving || !editContent.trim() || editContent === message.content}>
                      Save
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              <p className="text-sm text-gray-800 leading-relaxed break-words whitespace-pre-wrap">{message.content}</p>

              {/* Reactions */}
              {reactions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {reactions.map((r) => (
                    <TooltipProvider key={r.emoji}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            onClick={() => handleAddReaction(r.emoji)}
                            className={cn(
                              "inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-sm border transition-colors",
                              r.hasReacted
                                ? "bg-primary/10 border-primary/30 text-primary"
                                : "bg-muted/50 border-border hover:bg-muted"
                            )}
                          >
                            <span>{r.emoji}</span>
                            <span className="text-xs font-medium">{r.count}</span>
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>{r.hasReacted ? "Click to remove" : "Click to add"}</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  ))}
                  <Popover>
                    <PopoverTrigger asChild>
                      <button className="inline-flex items-center justify-center h-6 w-6 rounded-full border border-dashed border-border hover:bg-muted transition-colors">
                        <SmilePlus className="h-3 w-3 text-muted-foreground" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-full p-0 border-0" align="start" sideOffset={4}>
                      <ThreadEmojiPicker onEmojiClick={handleAddReaction} />
                    </PopoverContent>
                  </Popover>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Hover action bar — matches main chat style */}
      <div
        className={cn(
          "absolute top-0 right-5 bg-white border border-[#E4E7EB] rounded-lg shadow-md flex items-center p-0.5 gap-0 transition-all duration-100 z-10",
          isHovered && !isEditing
            ? "opacity-100 scale-100"
            : "opacity-0 scale-95 pointer-events-none"
        )}
        style={{ transform: "translateY(-50%)" }}
      >
        <TooltipProvider delayDuration={200}>
          {([["👍", "Completed"], ["👀", "Checking now"], ["🙌", "Well done"]] as const).map(([emoji, label]) => (
            <Tooltip key={emoji}>
              <TooltipTrigger asChild>
                <button
                  onClick={() => handleAddReaction(emoji)}
                  className="h-7 w-7 flex items-center justify-center rounded hover:bg-gray-100 transition-colors text-base"
                >
                  {emoji}
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs">{label}</TooltipContent>
            </Tooltip>
          ))}
        </TooltipProvider>

        <Popover open={reactionPickerOpen} onOpenChange={setReactionPickerOpen}>
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-gray-800">
                    <Smile className="h-4 w-4" />
                  </Button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs">Find another reaction</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <PopoverContent className="w-full p-0 border-0" align="center" sideOffset={4}>
            <ThreadEmojiPicker onEmojiClick={handleAddReaction} />
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-gray-800">
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs">More actions</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => { navigator.clipboard.writeText(message.content); toast({ title: "Copied", description: "Message text copied" }); }}>
                <Copy className="h-4 w-4 mr-2 text-gray-400" />
                Copy text
              </DropdownMenuItem>
              {isOwn && (
                <DropdownMenuItem onClick={() => { setIsEditing(true); setEditContent(message.content); }}>
                  <Pencil className="h-4 w-4 mr-2 text-gray-400" />
                  Edit message
                </DropdownMenuItem>
              )}
            {isOwn && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={handleDeleteMessage}>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete message
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

/* ---------- ThreadPanel ---------- */
export function ThreadPanel({
  parentMessage,
  onClose,
  userId,
  projectId,
  teamMembers,
}: ThreadPanelProps) {
  const [replies, setReplies] = useState<ChannelMessageWithUser[]>([]);
  const [replyContent, setReplyContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const supabase = createClient();

  const isRealMessageId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  useEffect(() => {
    if (!parentMessage) return;
    if (!isRealMessageId(parentMessage.id)) return;

    loadReplies();

    const channel = supabase
      .channel(`thread_${parentMessage.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "channel_messages",
          filter: `parent_id=eq.${parentMessage.id}`,
        },
        (payload) => {
          const newReply = payload.new as ChannelMessageWithUser;
          const member = teamMembers.find(tm => tm.user_id === newReply.user_id);
          const enrichedReply = {
            ...newReply,
            user_name: member?.full_name || member?.email?.split('@')[0] || "Unknown User",
            user_email: member?.email,
            user_role: member?.role,
            user_avatar_url: member?.avatar_url || undefined,
          };
          setReplies(prev => [...prev, enrichedReply]);
        }
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [parentMessage?.id, supabase, teamMembers]);

  const loadReplies = async () => {
    if (!parentMessage || !isRealMessageId(parentMessage.id)) return;

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("channel_messages")
        .select("*")
        .eq("parent_id", parentMessage.id)
        .eq("is_deleted", false)
        .order("created_at", { ascending: true });

      if (error) throw error;

      const enrichedReplies = (data || []).map(msg => {
        const member = teamMembers.find(tm => tm.user_id === msg.user_id);
        return {
          ...msg,
          user_name: member?.full_name || member?.email?.split('@')[0] || "Unknown User",
          user_email: member?.email,
          user_role: member?.role,
          user_avatar_url: member?.avatar_url || undefined,
        };
      });

      setReplies(enrichedReplies);
    } catch (error: unknown) {
      const err = error as { message?: string; details?: string; code?: string };
      console.error(
        "Error loading replies:",
        err?.message ?? err?.details ?? (typeof error === "object" && error !== null ? JSON.stringify(error) : String(error))
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendReply = async () => {
    if (!replyContent.trim() || !parentMessage) return;

    setSending(true);
    try {
      const { error } = await supabase
        .from("channel_messages")
        .insert({
          channel_id: parentMessage.channel_id,
          user_id: userId,
          content: replyContent.trim(),
          parent_id: parentMessage.id,
          is_edited: false,
          is_deleted: false,
        });

      if (error) throw error;
      setReplyContent("");
    } catch (error) {
      console.error("Error sending reply:", error);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteReply = (id: string) => {
    setReplies(prev => prev.filter(r => r.id !== id));
  };

  if (!parentMessage) return null;

  const replyCount = replies.length;

  return (
    <div className="w-96 border-l border-[#E4E7EB] bg-white flex flex-col h-full">
      {/* Header */}
      <div className="px-5 h-12 border-b border-[#E4E7EB] flex items-center justify-between flex-shrink-0">
        <h3 className="font-semibold text-sm">Thread</h3>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-gray-400 hover:text-gray-600"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Scrollable content */}
      <ScrollArea className="flex-1">
        {/* Parent message */}
        <div className="py-3 border-b border-[#E4E7EB]">
          <ThreadMessageRow
            message={parentMessage}
            userId={userId}
            projectId={projectId}
            teamMembers={teamMembers}
          />
        </div>

        {/* Reply count */}
        <div className="px-5 py-2.5 border-b border-[#E4E7EB]">
          <span className="text-xs font-semibold text-muted-foreground">
            {loading
              ? "Loading replies..."
              : replyCount === 0
                ? "No replies yet"
                : `${replyCount} ${replyCount === 1 ? "reply" : "replies"}`}
          </span>
        </div>

        {/* Replies */}
        <div className="py-1">
          {!loading && replies.length === 0 && (
            <div className="text-center text-muted-foreground text-sm py-10">
              <p>Be the first to reply</p>
            </div>
          )}
          {replies.map((reply) => (
            <ThreadMessageRow
              key={reply.id}
              message={reply}
              userId={userId}
              projectId={projectId}
              teamMembers={teamMembers}
              onDelete={handleDeleteReply}
            />
          ))}
        </div>
      </ScrollArea>

      {/* Reply composer — matches main chat style */}
      <div className="flex-shrink-0 border-t border-[#E4E7EB] p-3">
        <div className="rounded-lg border border-[#E4E7EB] bg-white focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary transition-shadow overflow-hidden">
          <textarea
            placeholder="Reply..."
            value={replyContent}
            onChange={(e) => setReplyContent(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSendReply();
              }
            }}
            className="w-full px-3 py-2.5 text-sm resize-none focus:outline-none bg-transparent min-h-[72px] max-h-[140px] placeholder:text-gray-400"
            disabled={sending}
            rows={2}
          />
          <div className="flex items-center justify-between px-2 py-1.5 border-t border-[#E4E7EB]">
            <span className="text-[11px] text-gray-400">
              <kbd className="px-1 py-0.5 rounded bg-gray-50 border border-[#E4E7EB] font-mono text-[10px]">↵</kbd>
              {" "}to send
            </span>
            <Button
              size="sm"
              className="h-7 px-3 text-xs"
              onClick={handleSendReply}
              disabled={!replyContent.trim() || sending}
            >
              {sending ? "Sending..." : "Send"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function getInitials(name: string): string {
  const parts = name.split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}
