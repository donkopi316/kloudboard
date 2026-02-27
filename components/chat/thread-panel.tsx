"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { ChannelMessageWithUser } from "@/lib/types/chat.types";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { format } from "date-fns";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
}

interface ThreadPanelProps {
  parentMessage: ChannelMessageWithUser | null;
  onClose: () => void;
  userId: string;
  projectId: string;
  teamMembers: TeamMember[];
}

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
            user_name:
              member?.full_name || member?.email?.split("@")[0] || "Unknown User",
            user_email: member?.email,
            user_role: member?.role || undefined,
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

  if (!parentMessage) return null;

  const parentAuthor = teamMembers.find(tm => tm.user_id === parentMessage.user_id);

  const replyCount = replies.length;

  return (
    <div className="w-96 border-l border-[#E4E7EB] bg-white flex flex-col h-full">
      {/* Header */}
      <div className="px-4 h-12 border-b border-[#E4E7EB] flex items-center justify-between flex-shrink-0">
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

      {/* Scrollable content: parent message + replies */}
      <ScrollArea className="flex-1">
        {/* Parent message */}
        <div className="px-4 pt-4 pb-3">
          <div className="flex gap-3">
            <Avatar className="h-9 w-9 flex-shrink-0">
              <AvatarImage src={parentMessage.user_avatar_url} />
              <AvatarFallback className="text-xs">
                {getInitials(parentMessage.user_name || parentAuthor?.full_name || "?")}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2 mb-0.5">
                <span className="font-semibold text-sm text-gray-900">
                  {parentMessage.user_name || parentAuthor?.full_name || "Unknown"}
                </span>
                <span className="text-xs text-gray-500">
                  {format(new Date(parentMessage.created_at), "h:mm a")}
                </span>
              </div>
              <p className="text-sm text-gray-800 leading-relaxed break-words">
                {parentMessage.content}
              </p>
            </div>
          </div>
        </div>

        {/* Reply count divider */}
        <div className="flex items-center mx-4 my-1">
          <div className="flex-1 h-px bg-[#E4E7EB]" />
          <span className="mx-3 text-xs font-medium text-gray-500">
            {loading
              ? "Loading..."
              : replyCount === 0
                ? "No replies yet"
                : `${replyCount} ${replyCount === 1 ? "reply" : "replies"}`}
          </span>
          <div className="flex-1 h-px bg-[#E4E7EB]" />
        </div>

        {/* Replies */}
        <div className="px-4 pb-4">
          {!loading && replies.length === 0 && (
            <div className="text-center text-gray-400 text-sm py-6">
              <p>Be the first to reply</p>
            </div>
          )}
          {replies.length > 0 && (
            <div className="space-y-3 pt-2">
              {replies.map((reply) => {
                const replyAuthor = teamMembers.find(tm => tm.user_id === reply.user_id);
                const reviewMatch = reply.content.match(/^🔍 REVIEW_NOTIFICATION:(.+)$/);

                if (reviewMatch) {
                  const fileId = reviewMatch[1];
                  return (
                    <div key={reply.id} className="flex gap-3">
                      <img
                        src="/logo.png"
                        alt="Kloudie"
                        className="h-8 w-8 rounded-full flex-shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2 mb-0.5">
                          <span className="font-semibold text-sm text-gray-900">Kloudie</span>
                          <span className="text-xs text-gray-500">
                            {format(new Date(reply.created_at), "h:mm a")}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 p-3 bg-primary/5 rounded-lg border border-primary/20">
                          <div className="flex-1">
                            <p className="text-sm font-medium">
                              New Review from {reply.user_name || replyAuthor?.full_name || "a team member"}
                            </p>
                            <a
                              href={`/dashboard/projects/${projectId}/drive?file=${fileId}&review=true`}
                              className="text-sm text-primary hover:underline"
                            >
                              View review →
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={reply.id} className="flex gap-3">
                    <Avatar className="h-8 w-8 flex-shrink-0">
                      <AvatarImage src={reply.user_avatar_url} />
                      <AvatarFallback className="text-xs">
                        {getInitials(reply.user_name || replyAuthor?.full_name || "?")}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2 mb-0.5">
                        <span className="font-semibold text-sm text-gray-900">
                          {reply.user_name || replyAuthor?.full_name || "Unknown"}
                        </span>
                        <span className="text-xs text-gray-500">
                          {format(new Date(reply.created_at), "h:mm a")}
                        </span>
                      </div>
                      <p className="text-sm text-gray-800 leading-relaxed break-words">
                        {reply.content}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Reply composer */}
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
