"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { ChannelMessageWithUser } from "@/lib/types/chat.types";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { X, MessageSquare } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { format } from "date-fns";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string;
  full_name?: string;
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
            user_name: member?.full_name || member?.email?.split('@')[0] || "Unknown User",
            user_email: member?.email,
            user_role: member?.role,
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

  return (
    <div className="w-96 border-l border-border bg-background flex flex-col h-full">
      {}
      <div className="p-4 border-b border-border flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5" />
          <h3 className="font-semibold">Thread</h3>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {}
      <div className="p-4 border-b border-border bg-accent/50 flex-shrink-0">
        <div className="flex gap-3">
          <Avatar className="h-10 w-10 flex-shrink-0">
            <AvatarImage src={parentMessage.user_avatar_url} />
            <AvatarFallback>
              {getInitials(parentMessage.user_name || parentAuthor?.full_name || "?")}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-2 mb-1">
              <span className="font-semibold text-sm">
                {parentMessage.user_name || parentAuthor?.full_name || "Unknown"}
              </span>
              <span className="text-xs text-muted-foreground">
                {format(new Date(parentMessage.created_at), "h:mm a")}
              </span>
            </div>
            <p className="text-sm break-words">
              {parentMessage.content}
            </p>
          </div>
        </div>
      </div>

      {}
      <ScrollArea className="flex-1 p-4">
        {loading ? (
          <div className="text-center text-muted-foreground text-sm">
            Loading replies...
          </div>
        ) : replies.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-8">
            <MessageSquare className="h-12 w-12 mx-auto mb-2 opacity-30" />
            <p>No replies yet</p>
            <p className="text-xs mt-1">Be the first to reply!</p>
          </div>
        ) : (
          <div className="space-y-4">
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
                      <div className="flex items-baseline gap-2 mb-1">
                        <span className="font-semibold text-sm">Kloudie</span>
                        <span className="text-xs text-muted-foreground">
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
                    <div className="flex items-baseline gap-2 mb-1">
                      <span className="font-semibold text-sm">
                        {reply.user_name || replyAuthor?.full_name || "Unknown"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(reply.created_at), "h:mm a")}
                      </span>
                    </div>
                    <p className="text-sm break-words">
                      {reply.content}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>

      <Separator />

      {}
      <div className="p-4 flex-shrink-0">
        <div className="flex gap-2">
          <Textarea
            placeholder="Reply to thread..."
            value={replyContent}
            onChange={(e) => setReplyContent(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSendReply();
              }
            }}
            className="min-h-[80px] resize-none"
            disabled={sending}
          />
        </div>
        <div className="mt-2 flex justify-end">
          <Button
            size="sm"
            onClick={handleSendReply}
            disabled={!replyContent.trim() || sending}
          >
            {sending ? "Sending..." : "Send"}
          </Button>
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
