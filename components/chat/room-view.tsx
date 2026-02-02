"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ChatChannelWithMembers, ChannelMessageWithUser } from "@/lib/types/chat.types";
import { RoomHeader } from "./room-header";
import { MessageList } from "./message-list";
import { MessageComposer } from "./message-composer";
import { ThreadPanel } from "./thread-panel";
import { TypingIndicator } from "./typing-indicator";
import { useToast } from "@/hooks/use-toast";
import { MessageCircle } from "lucide-react";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string;
  is_owner?: boolean;
  full_name?: string;
  avatar_url?: string | null;
}

interface RoomViewProps {
  channel: ChatChannelWithMembers | null;
  projectId: string;
  userId: string;
  isOwner: boolean;
  teamMembers: TeamMember[];
  isOnline?: (userId: string) => boolean;
  onChannelUpdated?: () => void;
}

export function RoomView({
  channel,
  projectId,
  userId,
  isOwner,
  teamMembers,
  isOnline = () => false,
  onChannelUpdated,
}: RoomViewProps) {
  const [messages, setMessages] = useState<ChannelMessageWithUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [threadMessage, setThreadMessage] = useState<ChannelMessageWithUser | null>(null);
  const [typingUsers, setTypingUsers] = useState<Array<{ name: string; id: string }>>([]);
  const typingTimeoutRef = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const realtimeChannelRef = useRef<any>(null);
  const { toast } = useToast();
  const router = useRouter();
  const supabase = createClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const handleCardClick = useCallback(async (cardNumber: number) => {
    try {
      const { data: video, error } = await supabase
        .from("videos")
        .select("id, column_id")
        .eq("project_id", projectId)
        .eq("video_number", cardNumber)
        .single();

      if (error || !video) {
        toast({
          title: "Card not found",
          description: `Could not find #video${cardNumber}`,
          variant: "destructive",
        });
        return;
      }

      router.push(`/dashboard/board?video=${video.id}`);
    } catch (error) {
      console.error("Error finding card:", error);
      toast({
        title: "Error",
        description: "Failed to open card",
        variant: "destructive",
      });
    }
  }, [projectId, supabase, router, toast]);

  const currentUserName = teamMembers.find(m => m.user_id === userId)?.full_name 
    || teamMembers.find(m => m.user_id === userId)?.email?.split('@')[0] 
    || 'Someone';

  useEffect(() => {
    console.log('channel :>> ', channel);
    if (!channel) {
      setMessages([]);
      return;
    }

    loadMessages();
  }, [channel?.id]);

  const loadMessages = useCallback(async () => {
    if (!channel) return;

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("channel_messages")
        .select("*")
        .eq("channel_id", channel.id)
        .eq("is_deleted", false)
        .is("parent_id", null)
        .order("created_at", { ascending: true });

      if (error) throw error;

      const enrichedMessages = (data || []).map(msg => {
        const member = teamMembers.find(tm => tm.user_id === msg.user_id);
        return {
          ...msg,
          user_name: member?.full_name || member?.email?.split('@')[0] || "Unknown User",
          user_email: member?.email,
          user_role: member?.role,
        };
      });

      setMessages(enrichedMessages);

      // Mark as read - these may fail if tables don't exist yet, that's OK
      try {
        await supabase
          .from("channel_members")
          .update({ last_read_at: new Date().toISOString() })
          .eq("channel_id", channel.id)
          .eq("user_id", userId);
      } catch (e) {
        // channel_members table may not exist
      }

      try {
        await supabase
          .from("chat_inbox")
          .update({ read: true })
          .eq("channel_id", channel.id)
          .eq("user_id", userId)
          .eq("read", false);
      } catch (e) {
        // chat_inbox table may not exist
      }

      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    } catch (error) {
      console.error("Error loading messages:", error);
      // Only show error if it's not a missing table error
      const errorMsg = (error as any)?.message || "";
      if (!errorMsg.includes("does not exist") && !errorMsg.includes("406")) {
        toast({
          title: "Error",
          description: "Failed to load messages",
          variant: "destructive",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [channel, supabase, teamMembers, userId, toast]);

  useEffect(() => {
    if (!channel) return;

    const messageSubscription = supabase
      .channel(`rocketchat_messages_${channel.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "channel_messages",
          filter: `channel_id=eq.${channel.id}`,
        },
        (payload) => {
          const newMessage = payload.new as ChannelMessageWithUser;

          if (newMessage.parent_id) return;

          const member = teamMembers.find(tm => tm.user_id === newMessage.user_id);
          const enrichedMessage = {
            ...newMessage,
            user_name: member?.full_name || member?.email?.split('@')[0] || "Unknown User",
            user_email: member?.email,
            user_role: member?.role,
          };

          setMessages(prev => [...prev, enrichedMessage]);

          setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
          }, 100);

          if (newMessage.user_id !== userId) {
            void Promise.resolve(
              supabase
                .from("channel_members")
                .update({ last_read_at: new Date().toISOString() })
                .eq("channel_id", channel.id)
                .eq("user_id", userId)
            ).catch(() => {}); // Ignore if table doesn't exist
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "channel_messages",
          filter: `channel_id=eq.${channel.id}`,
        },
        (payload) => {
          const updatedMessage = payload.new as ChannelMessageWithUser;

          setMessages(prev => prev.map(msg =>
            msg.id === updatedMessage.id
              ? { ...msg, ...updatedMessage }
              : msg
          ));
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "channel_messages",
          filter: `channel_id=eq.${channel.id}`,
        },
        (payload) => {
          const deletedMessage = payload.old as ChannelMessageWithUser;
          setMessages(prev => prev.filter(msg => msg.id !== deletedMessage.id));
        }
      )
      .subscribe();

    return () => {
      messageSubscription.unsubscribe();
    };
  }, [channel, supabase, teamMembers, userId]);

  useEffect(() => {
    if (!channel) return;

    const typingChannel = supabase.channel(`typing_${channel.id}`);
    realtimeChannelRef.current = typingChannel;

    typingChannel
      .on('broadcast', { event: 'typing' }, (payload: any) => {
        const { user_id, user_name, is_typing } = payload.payload;

        if (user_id === userId) return;

        if (is_typing) {
          setTypingUsers(prev => {
            if (prev.some(u => u.id === user_id)) return prev;
            return [...prev, { id: user_id, name: user_name }];
          });

          const existingTimeout = typingTimeoutRef.current.get(user_id);
          if (existingTimeout) clearTimeout(existingTimeout);

          const timeout = setTimeout(() => {
            setTypingUsers(prev => prev.filter(u => u.id !== user_id));
            typingTimeoutRef.current.delete(user_id);
          }, 3000);

          typingTimeoutRef.current.set(user_id, timeout);
        } else {
          setTypingUsers(prev => prev.filter(u => u.id !== user_id));
          const timeout = typingTimeoutRef.current.get(user_id);
          if (timeout) {
            clearTimeout(timeout);
            typingTimeoutRef.current.delete(user_id);
          }
        }
      })
      .subscribe();

    return () => {
      typingChannel.unsubscribe();
      realtimeChannelRef.current = null;
      typingTimeoutRef.current.forEach(timeout => clearTimeout(timeout));
      typingTimeoutRef.current.clear();
      setTypingUsers([]);
    };
  }, [channel, supabase, userId]);

  const handleTyping = useCallback(() => {
    if (!channel || !realtimeChannelRef.current) return;

    realtimeChannelRef.current.send({
      type: 'broadcast',
      event: 'typing',
      payload: {
        user_id: userId,
        user_name: currentUserName,
        is_typing: true,
      }
    }).catch((err: any) => console.error('Error sending typing status:', err));
  }, [channel, userId, currentUserName]);

  const stopTyping = useCallback(() => {
    if (!realtimeChannelRef.current) return;

    realtimeChannelRef.current.send({
      type: 'broadcast',
      event: 'typing',
      payload: {
        user_id: userId,
        user_name: currentUserName,
        is_typing: false,
      }
    }).catch((err: any) => console.error('Error sending typing stop:', err));
  }, [userId, currentUserName]);

  const handleSendMessage = async (content: string) => {
    if (!channel || !content.trim()) return;

    stopTyping();

    setSending(true);
    try {
      const { error } = await supabase
        .from("channel_messages")
        .insert({
          channel_id: channel.id,
          user_id: userId,
          content: content.trim(),
          is_edited: false,
          is_deleted: false,
        });

      if (error) {
        console.error("Supabase error sending message:", error.message, error.code, error.details);
        throw new Error(error.message || "Database error");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to send message";
      console.error("Error sending message:", message);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    } finally {
      setSending(false);
    }
  };

  const handleEditMessage = async (messageId: string, content: string) => {
    try {
      const { error } = await supabase
        .from("channel_messages")
        .update({
          content: content.trim(),
          is_edited: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", messageId)
        .eq("user_id", userId); 

      if (error) throw error;
    } catch (error) {
      console.error("Error editing message:", error);
      toast({
        title: "Error",
        description: "Failed to edit message",
        variant: "destructive",
      });
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      const { error } = await supabase
        .from("channel_messages")
        .update({
          is_deleted: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", messageId)
        .eq("user_id", userId);

      if (error) throw error;
    } catch (error) {
      console.error("Error deleting message:", error);
      toast({
        title: "Error",
        description: "Failed to delete message",
        variant: "destructive",
      });
    }
  };

  if (!channel) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-50">
        <div className="text-center text-muted-foreground max-w-md px-6">
          <div className="h-24 w-24 bg-muted/30 rounded-full flex items-center justify-center mx-auto mb-6 ring-1 ring-border/50">
            <MessageCircle className="h-10 w-10 opacity-50" />
          </div>
          <h3 className="text-2xl font-semibold mb-3 tracking-tight text-foreground">Welcome to Chat</h3>
          <p className="text-[#7c8595] leading-relaxed">
            Select a channel from the sidebar to start chatting with your team, or create a new channel to start a conversation.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex bg-gray-50 overflow-hidden">
      <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
        <div className="flex-shrink-0">
          <RoomHeader
            channel={channel}
            userId={userId}
            isOwner={isOwner}
            teamMembers={teamMembers}
            isOnline={isOnline}
            onChannelUpdated={onChannelUpdated}
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col-reverse">
          <MessageList
            messages={messages}
            loading={loading}
            userId={userId}
            projectId={projectId}
            teamMembers={teamMembers}
            onEditMessage={handleEditMessage}
            onDeleteMessage={handleDeleteMessage}
            onReplyInThread={(message: ChannelMessageWithUser) => setThreadMessage(message)}
            onCardClick={handleCardClick}
            messagesEndRef={messagesEndRef}
          />
        </div>

        {typingUsers.length > 0 && (
          <div className="flex-shrink-0">
            <TypingIndicator users={typingUsers} />
          </div>
        )}

        <div className="flex-shrink-0">
          <MessageComposer
            onSendMessage={handleSendMessage}
            onTyping={handleTyping}
            sending={sending}
            channel={channel}
            teamMembers={teamMembers}
            projectId={projectId}
            userId={userId}
          />
        </div>
      </div>

      {threadMessage && (
        <ThreadPanel
          parentMessage={threadMessage}
          onClose={() => setThreadMessage(null)}
          userId={userId}
          projectId={projectId}
          teamMembers={teamMembers}
        />
      )}
    </div>
  );
}
