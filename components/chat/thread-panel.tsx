"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { getBackendBase } from "@/lib/chat-api";
import { ChannelMessageWithUser } from "@/lib/types/chat.types";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { X, MessageSquare } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { format } from "date-fns";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string;
  full_name?: string;
}

export interface ThreadPanelProps {
  parentMessage: ChannelMessageWithUser | null;
  onClose: () => void;
  userId: string;
  projectId: string;
  teamMembers: TeamMember[];
  /** Optional cached token getter from parent – avoids slow getSession() on open/send. */
  getAccessToken?: () => Promise<string | null>;
  onReplySent?: (parentMessageId: string, replyCount: number, replyId?: string) => void;
}

const PENDING_REPLY_ID_PREFIX = "pending-reply-";

export function ThreadPanel({
  parentMessage,
  onClose,
  userId,
  projectId,
  teamMembers,
  getAccessToken,
  onReplySent,
}: ThreadPanelProps) {
  const [replies, setReplies] = useState<ChannelMessageWithUser[]>([]);
  const [replyContent, setReplyContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const supabase = createClient();
  const { toast } = useToast();
  const pendingReplyUpdateRef = useRef<{ parentId: string; count: number; replyId?: string } | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const loadReplies = useCallback(async () => {
    if (!parentMessage) return;

    setLoading(true);
    try {
      const accessToken = getAccessToken
        ? await getAccessToken()
        : (await supabase.auth.getSession()).data.session?.access_token ?? null;

      const base = getBackendBase();
      const apiUrl = `${base}/api/projects/${projectId}/chat/channels/${parentMessage.channel_id}/messages/${parentMessage.id}/replies`;

      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      }

      const response = await fetch(apiUrl, { headers });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[ThreadPanel] Error loading replies:', response.status, errorText);
        throw new Error(`Failed to load replies: ${response.status}`);
      }

      const result = await response.json();
      const enrichedReplies = result.replies || [];

      console.log('[ThreadPanel] Loaded replies:', enrichedReplies.length);

      // Merge with existing replies to preserve optimistic updates that might not be in DB yet
      setReplies(prev => {
        const existingIds = new Set(enrichedReplies.map((r: ChannelMessageWithUser) => r.id));
        const optimisticReplies = prev.filter(r => !existingIds.has(r.id));
        // Combine: existing DB replies + optimistic replies that aren't in DB yet
        return [...enrichedReplies, ...optimisticReplies].sort((a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
      });
    } catch (error) {
      console.error("Error loading replies:", error);
      toast({
        title: "Error",
        description: "Failed to load replies. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [parentMessage, projectId, getAccessToken, supabase, toast]);

  // Notify parent when reply count changes (after render)
  useEffect(() => {
    if (pendingReplyUpdateRef.current && onReplySent) {
      const { parentId, count, replyId } = pendingReplyUpdateRef.current;
      onReplySent(parentId, count, replyId);
      pendingReplyUpdateRef.current = null;
    }
  }, [replies.length, onReplySent]);

  // Fallback polling to ensure replies appear even if real-time fails
  const startPolling = useCallback(() => {
    if (pollingIntervalRef.current) return; // Already polling

    console.log('[ThreadPanel] Starting fallback polling (real-time failed)');
    pollingIntervalRef.current = setInterval(async () => {
      if (!parentMessage) return;

      try {
        const accessToken = getAccessToken
          ? await getAccessToken()
          : (await supabase.auth.getSession()).data.session?.access_token ?? null;
        if (!accessToken) return;

        const base = getBackendBase();
        const apiUrl = `${base}/api/projects/${projectId}/chat/channels/${parentMessage.channel_id}/messages/${parentMessage.id}/replies`;

        const response = await fetch(apiUrl, {
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${accessToken}`,
          },
        });

        if (response.ok) {
          const result = await response.json();
          const enrichedReplies = result.replies || [];

          // Only update if the count changed (new replies or deletions)
          if (enrichedReplies.length !== replies.length) {
            console.log('[ThreadPanel] Polling detected changes, updating replies');
            setReplies(prev => {
              const existingIds = new Set(enrichedReplies.map((r: any) => r.id));
              const optimisticReplies = prev.filter(r => !existingIds.has(r.id));
              return [...enrichedReplies, ...optimisticReplies].sort((a, b) =>
                new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
              );
            });
          }
        }
      } catch (error) {
        // Silently handle errors
      }
    }, 5000); // Poll every 5 seconds (less aggressive)
  }, [parentMessage, projectId, supabase, getAccessToken, replies.length]);

  const stopPolling = useCallback(() => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
      console.log('[ThreadPanel] Stopped polling');
    }
  }, []);

  useEffect(() => {
    if (!parentMessage) return;

    loadReplies();

    // Use postgres_changes for thread replies with optimistic updates + fallback polling
    const channel = supabase
      .channel(`thread_replies_${parentMessage.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "channel_messages",
          filter: `parent_id=eq.${parentMessage.id}`,
        },
        (payload) => {
          try {
            console.log('[ThreadPanel] Realtime reply received:', payload);
            const newReply = payload.new as any;
            const member = teamMembers.find(tm => tm.user_id === newReply.user_id);
            const enrichedReply: ChannelMessageWithUser = {
              ...newReply,
              user_name: member?.full_name || member?.email?.split('@')[0] || "Unknown User",
              user_email: member?.email,
              user_role: member?.role,
            };

            setReplies(prev => {
              // Check if reply already exists to prevent duplicates
              if (prev.some(r => r.id === enrichedReply.id)) {
                console.log('[ThreadPanel] Realtime: Reply already exists, skipping duplicate');
                return prev;
              }
              const newReplies = [...prev, enrichedReply];
              console.log('[ThreadPanel] Realtime: Adding new reply');

              // Store the update to be processed after render (include replyId so message list can skip duplicate from broadcast)
              if (onReplySent && parentMessage) {
                pendingReplyUpdateRef.current = {
                  parentId: parentMessage.id,
                  count: newReplies.length,
                  replyId: enrichedReply.id,
                };
              }

              return newReplies;
            });
          } catch (error) {
            console.error('[ThreadPanel] Error processing realtime reply:', error);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "channel_messages",
          filter: `parent_id=eq.${parentMessage.id}`,
        },
        (payload) => {
          try {
            const updated = payload.new as any;
            setReplies(prev => {
              const replyIndex = prev.findIndex(r => r.id === updated.id);
              if (replyIndex === -1) return prev;

              console.log('[ThreadPanel] Realtime: Updating reply:', updated.id);
              const newReplies = [...prev];
              const member = teamMembers.find(tm => tm.user_id === updated.user_id);
              newReplies[replyIndex] = {
                ...updated,
                user_name: member?.full_name || member?.email?.split('@')[0] || "Unknown User",
                user_email: member?.email,
                user_role: member?.role,
              };
              return newReplies;
            });
          } catch (error) {
            console.error('[ThreadPanel] Error processing realtime update:', error);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "channel_messages",
          filter: `parent_id=eq.${parentMessage.id}`,
        },
        (payload) => {
          try {
            const deleted = payload.old as any;
            setReplies(prev => {
              const filtered = prev.filter(r => r.id !== deleted.id);
              if (filtered.length !== prev.length) {
                console.log('[ThreadPanel] Realtime: Removing deleted reply:', deleted.id);

                // Update reply count if a reply was removed
                if (onReplySent && parentMessage) {
                  pendingReplyUpdateRef.current = {
                    parentId: parentMessage.id,
                    count: filtered.length,
                  };
                }
              }
              return filtered;
            });
          } catch (error) {
            console.error('[ThreadPanel] Error processing realtime delete:', error);
          }
        }
      )
      .subscribe((status) => {
        console.log('[ThreadPanel] Subscription status:', status);
        if (status === 'SUBSCRIBED') {
          console.log('[ThreadPanel] Successfully subscribed to thread replies');
          // Stop polling if real-time is working
          stopPolling();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('[ThreadPanel] Subscription error, starting fallback polling');
          startPolling();
        }
      });

    return () => {
      console.log('[ThreadPanel] Unsubscribing from thread replies');
      channel.unsubscribe();
      stopPolling();
    };
  }, [parentMessage?.id, parentMessage?.channel_id, supabase, teamMembers, loadReplies, onReplySent, startPolling, stopPolling]);

  const handleSendReply = async () => {
    if (!replyContent.trim() || !parentMessage) return;

    // Validate required fields
    if (!parentMessage.channel_id || !parentMessage.id) {
      toast({
        title: "Error",
        description: "Invalid message data",
        variant: "destructive",
      });
      return;
    }

    const content = replyContent.trim();
    setReplyContent(""); // Clear input immediately for better UX
    setSending(true);

    const member = teamMembers.find((tm) => tm.user_id === userId);
    const tempId = `${PENDING_REPLY_ID_PREFIX}${Date.now()}`;
    const optimisticReply: ChannelMessageWithUser = {
      id: tempId,
      channel_id: parentMessage.channel_id,
      user_id: userId,
      content,
      parent_id: parentMessage.id,
      is_edited: false,
      is_deleted: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      user_name: member?.full_name || member?.email?.split("@")[0] || "You",
      user_email: member?.email,
      user_role: member?.role,
    };
    setReplies((prev) => [...prev, optimisticReply].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()));

    try {
      const accessToken = getAccessToken
        ? await getAccessToken()
        : (await supabase.auth.getSession()).data.session?.access_token ?? null;

      const headers: HeadersInit = {
        "Content-Type": "application/json",
      };
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      }

      const base = getBackendBase();
      const apiUrl = `${base}/api/projects/${projectId}/chat/channels/${parentMessage.channel_id}/messages/${parentMessage.id}/reply`;

      if (!projectId || !parentMessage.channel_id || !parentMessage.id) {
        throw new Error("Missing required parameters for API request");
      }

      let response = await fetch(apiUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          content: content,
        }),
        redirect: "manual", // Prevent redirects
      });

      if (response.status === 401 && accessToken) {
        const newToken = getAccessToken
          ? await getAccessToken()
          : (await supabase.auth.getSession()).data.session?.access_token ?? null;
        if (newToken) {
          headers["Authorization"] = `Bearer ${newToken}`;
          response = await fetch(apiUrl, {
            method: "POST",
            headers,
            body: JSON.stringify({ content }),
            redirect: "manual",
          });
        }
      }

      // Read response body once (can only be read once)
      const responseText = await response.text();

      if (!response.ok) {
        let errorMessage = "Failed to send reply";
        let errorDetails = "";

        if (responseText) {
          try {
            const errorData = JSON.parse(responseText);
            errorMessage = errorData.error || errorData.message || errorMessage;
            errorDetails = errorData.details || "";
          } catch {
            // If not JSON, use the text as error message
            errorMessage = responseText || errorMessage;
          }
        } else {
          // If no response text, use status text
          errorMessage = response.statusText || `HTTP ${response.status}: Failed to send reply`;
        }

        const fullErrorMessage = errorDetails
          ? `${errorMessage}: ${errorDetails}`
          : errorMessage;
        throw new Error(fullErrorMessage);
      }

      if (responseText) {
        try {
          const result = JSON.parse(responseText);
          const messageData = result.data || result;

          if (messageData && messageData.id) {
            const member = teamMembers.find((tm) => tm.user_id === userId);
            const realReply: ChannelMessageWithUser = {
              id: messageData.id,
              channel_id: parentMessage.channel_id,
              user_id: userId,
              content: messageData.content || content,
              parent_id: messageData.parent_id || parentMessage.id,
              is_edited: messageData.is_edited || false,
              is_deleted: messageData.is_deleted || false,
              created_at: messageData.created_at || new Date().toISOString(),
              updated_at: messageData.updated_at || new Date().toISOString(),
              user_name: messageData.user_name || member?.full_name || member?.email?.split("@")[0] || "You",
              user_email: messageData.user_email || member?.email,
              user_role: member?.role,
            };

            setReplies((prev) => {
              const withoutTemp = prev.filter((r) => r.id !== tempId);
              if (withoutTemp.some((r) => r.id === realReply.id)) {
                return withoutTemp;
              }
              const newReplies = [...withoutTemp, realReply].sort(
                (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
              );
              if (onReplySent && parentMessage) {
                pendingReplyUpdateRef.current = {
                  parentId: parentMessage.id,
                  count: newReplies.length,
                  replyId: realReply.id,
                };
              }
              return newReplies;
            });
          } else {
            setReplies((prev) => prev.filter((r) => r.id !== tempId));
          }
        } catch {
          setReplies((prev) => prev.filter((r) => r.id !== tempId));
        }
      } else {
        setReplies((prev) => prev.filter((r) => r.id !== tempId));
      }
    } catch (error) {
      setReplies((prev) => prev.filter((r) => r.id !== tempId));
      setReplyContent(content);

      // Better error handling
      let errorMessage = "Failed to send reply";
      if (error instanceof TypeError && error.message.includes("fetch")) {
        errorMessage = "Network error. Please check your connection.";
      } else if (error instanceof Error) {
        errorMessage = error.message;
      } else if (typeof error === "string") {
        errorMessage = error;
      }

      // Log error for debugging
      console.error("Error sending reply:", {
        error,
        errorType: error?.constructor?.name,
        message: errorMessage,
        projectId,
        channelId: parentMessage?.channel_id,
        messageId: parentMessage?.id,
        apiUrl: `${getBackendBase()}/api/projects/${projectId}/chat/channels/${parentMessage?.channel_id}/messages/${parentMessage?.id}/reply`,
      });

      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setSending(false);
    }
  };

  if (!parentMessage) return null;

  const parentAuthor = teamMembers.find(tm => tm.user_id === parentMessage.user_id);

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(() => onClose(), 300);
  };

  return (
    <div
      className={`w-96 border-l border-[#e2e5e9] bg-background flex flex-col h-full shrink-0 ${isClosing ? "thread-panel-animate-out" : "thread-panel-animate-in"}`}
    >
      { }
      <div className="h-16 px-4 border-b border-[#e2e5e9] flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5" />
          <h3 className="font-semibold">Thread</h3>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleClose}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      { }
      <div className="p-4 border-b border-[#e2e5e9] bg-accent/50 flex-shrink-0">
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
            <p className="text-sm break-words text-[#8393ab]">
              {parentMessage.content}
            </p>
          </div>
        </div>
      </div>

      { }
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
                    <p className="text-sm break-words text-[#8393ab]">
                      {reply.content}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>

      <Separator className="bg-[#e2e5e9]" />

      { }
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
