"use client";

import { useState } from "react";
import { ChatChannelWithMembers } from "@/lib/types/chat.types";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, Hash, Search, Users, Inbox, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  full_name?: string;
  avatar_url?: string | null;
}

interface RoomSidebarProps {
  channels: ChatChannelWithMembers[];
  selectedChannelId: string | null;
  onChannelSelect: (channelId: string) => void;
  onCreateChannel: () => void;
  onStartDM: () => void;
  onOpenInbox: () => void;
  userId: string;
  teamMembers: TeamMember[];
  loading?: boolean;
  unreadInboxCount?: number;
  isInboxOpen?: boolean;
  isOnline?: (userId: string) => boolean;
}

export function RoomSidebar({
  channels,
  selectedChannelId,
  onChannelSelect,
  onCreateChannel,
  onStartDM,
  onOpenInbox,
  userId,
  teamMembers,
  loading = false,
  unreadInboxCount = 0,
  isInboxOpen = false,
  isOnline = () => false,
}: RoomSidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredChannels = channels.filter(channel => {
    const channelName = channel.type === 'dm'
      ? getDMChannelName(channel, userId, teamMembers)
      : channel.name || '';
    return channelName.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const generalChannels = filteredChannels.filter(c => c.type === 'general');
  const regularChannels = filteredChannels.filter(c => c.type === 'channel');
  const dmChannels = filteredChannels.filter(c => c.type === 'dm');

  const starredChannels = filteredChannels.filter(c => {
    if (c.type === 'dm') return false;
    const membership = c.members?.find((m: any) => m.user_id === userId);
    return membership?.is_starred === true;
  });

  const unstarredGeneralChannels = generalChannels.filter(c => !starredChannels.some(s => s.id === c.id));
  const unstarredRegularChannels = regularChannels.filter(c => !starredChannels.some(s => s.id === c.id));

  const otherMembers = teamMembers.filter(m => m.user_id !== userId);

  const dmChannelsByUserId = new Map<string, ChatChannelWithMembers>();
  dmChannels.forEach(channel => {
    const otherMember = channel.members.find((m: any) => m.user_id !== userId);
    if (otherMember) {
      dmChannelsByUserId.set(otherMember.user_id, channel);
    }
  });

  return (
    <aside className="w-[340px] h-full flex-shrink-0 p-3 pr-0 bg-[#fbfbfb]">
      <div className="h-full min-h-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        {/* Header */}
        <div className="px-4 pt-4 pb-3 flex-shrink-0">
          <h1 className="text-lg font-semibold text-foreground">Messages</h1>
        </div>

        {/* Search */}
        <div className="px-3 pb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/40" />
            <Input
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 text-[13px] bg-gray-50 border-0 rounded-lg pl-9 pr-3 placeholder:text-muted-foreground/40 focus-visible:ring-1 focus-visible:ring-gray-200 focus-visible:bg-white transition-all duration-150"
            />
          </div>
        </div>

        {/* Catch-up / Inbox */}
        <div className="px-3 pb-1">
          <button
            type="button"
            onClick={onOpenInbox}
            className={cn(
              "w-full flex items-center gap-3 py-2 px-2 rounded-lg text-sm cursor-pointer transition-all duration-150",
              isInboxOpen
                ? "bg-gray-100"
                : "hover:bg-gray-50"
            )}
          >
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
              <Inbox size={16} className="text-muted-foreground" />
            </div>
            <span className="flex-1 text-left font-medium text-foreground text-[13px]">Catch-up</span>
            {unreadInboxCount > 0 && (
              <span className="text-[11px] font-medium text-muted-foreground bg-gray-100 rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center">
                {unreadInboxCount}
              </span>
            )}
          </button>
        </div>

        <ScrollArea className="flex-1 min-h-0">
          <div className="px-3 pb-4">
            {loading ? (
              <div className="space-y-1">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="flex items-center gap-3 py-2 px-2">
                    <Skeleton className="h-9 w-9 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-20" />
                      <Skeleton className="h-3 w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <>
                {/* Starred Channels */}
                {starredChannels.length > 0 && (
                  <div className="mb-3">
                    <div className="flex items-center gap-1.5 px-2 py-1.5">
                      <Star className="h-3 w-3 text-muted-foreground/40" />
                      <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Starred</span>
                    </div>
                    <div className="space-y-px">
                      {starredChannels.map(channel => (
                        <ChannelConversationItem
                          key={channel.id}
                          channel={channel}
                          isSelected={!isInboxOpen && channel.id === selectedChannelId}
                          onClick={() => onChannelSelect(channel.id)}
                          userId={userId}
                          teamMembers={teamMembers}
                          isOnline={isOnline}
                          isStarred={true}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Channels Section */}
                <div className="mb-3">
                  <div className="flex items-center px-2 py-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide flex-1">Channels</span>
                    <button
                      onClick={onCreateChannel}
                      className="h-5 w-5 rounded flex items-center justify-center text-muted-foreground/30 hover:text-muted-foreground transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {(unstarredGeneralChannels.length > 0 || unstarredRegularChannels.length > 0) ? (
                    <div className="space-y-px">
                      {unstarredGeneralChannels.map(channel => (
                        <ChannelConversationItem
                          key={channel.id}
                          channel={channel}
                          isSelected={!isInboxOpen && channel.id === selectedChannelId}
                          onClick={() => onChannelSelect(channel.id)}
                          userId={userId}
                          teamMembers={teamMembers}
                          isOnline={isOnline}
                        />
                      ))}
                      {unstarredRegularChannels.map(channel => (
                        <ChannelConversationItem
                          key={channel.id}
                          channel={channel}
                          isSelected={!isInboxOpen && channel.id === selectedChannelId}
                          onClick={() => onChannelSelect(channel.id)}
                          userId={userId}
                          teamMembers={teamMembers}
                          isOnline={isOnline}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 py-2 px-2 text-[13px] text-muted-foreground/40">
                      <div className="h-9 w-9 rounded-full bg-gray-50 flex items-center justify-center">
                        <Hash size={14} className="text-muted-foreground/30" />
                      </div>
                      <span>No channels yet</span>
                    </div>
                  )}
                </div>

                {/* Direct Messages Section */}
                <div>
                  <div className="px-2 py-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Direct Messages</span>
                  </div>
                  {otherMembers.length > 0 ? (
                    <div className="space-y-px">
                      {otherMembers.map(member => {
                        const existingChannel = dmChannelsByUserId.get(member.user_id);
                        const isSelected = !isInboxOpen && existingChannel?.id === selectedChannelId;
                        const hasUnread = existingChannel ? (existingChannel.unread_count || 0) > 0 : false;

                        return (
                          <DMConversationItem
                            key={member.user_id}
                            member={member}
                            existingChannel={existingChannel}
                            isSelected={isSelected}
                            hasUnread={hasUnread}
                            onClick={() => {
                              if (existingChannel) {
                                onChannelSelect(existingChannel.id);
                              } else {
                                onStartDM();
                              }
                            }}
                            isOnline={isOnline}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 py-2 px-2 text-[13px] text-muted-foreground/40">
                      <div className="h-9 w-9 rounded-full bg-gray-50 flex items-center justify-center">
                        <Users size={14} className="text-muted-foreground/30" />
                      </div>
                      <span>No team members</span>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </ScrollArea>
      </div>
    </aside>
  );
}

interface ChannelConversationItemProps {
  channel: ChatChannelWithMembers;
  isSelected: boolean;
  onClick: () => void;
  userId: string;
  teamMembers: TeamMember[];
  isOnline: (userId: string) => boolean;
  isStarred?: boolean;
}

function ChannelConversationItem({ channel, isSelected, onClick, userId, teamMembers, isOnline, isStarred = false }: ChannelConversationItemProps) {
  const hasUnread = (channel.unread_count || 0) > 0;
  const channelName = channel.name || 'Unnamed Channel';
  const lastMessage = (channel as any).last_message;
  const lastMessageTime = lastMessage?.created_at ? formatTime(lastMessage.created_at) : '';
  const lastMessagePreview = lastMessage?.content || 'No messages yet';

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 py-2 px-2 rounded-lg text-left cursor-pointer transition-all duration-150",
        isSelected
          ? "bg-gray-100"
          : "hover:bg-gray-50"
      )}
    >
      {/* Channel Icon */}
      <div className="relative flex-shrink-0">
        <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
          <Hash size={15} className="text-muted-foreground/60" />
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={cn(
              "text-[13px] truncate",
              hasUnread ? "font-medium text-foreground" : "text-foreground"
            )}>
              {channelName}
            </span>
            {isStarred && (
              <Star className="h-3 w-3 text-muted-foreground/40 flex-shrink-0" />
            )}
          </div>
          {lastMessageTime && (
            <span className="text-[11px] text-muted-foreground/40 flex-shrink-0">
              {lastMessageTime}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <p className={cn(
            "text-[12px] truncate flex-1",
            hasUnread ? "text-muted-foreground" : "text-muted-foreground/50"
          )}>
            {lastMessagePreview}
          </p>
          {hasUnread && (
            <span className="text-[10px] font-medium text-muted-foreground bg-gray-200 rounded-full min-w-[18px] h-[18px] px-1.5 flex items-center justify-center flex-shrink-0">
              {channel.unread_count}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

interface DMConversationItemProps {
  member: TeamMember;
  existingChannel?: ChatChannelWithMembers;
  isSelected: boolean;
  hasUnread: boolean;
  onClick: () => void;
  isOnline: (userId: string) => boolean;
}

function DMConversationItem({ member, existingChannel, isSelected, hasUnread, onClick, isOnline }: DMConversationItemProps) {
  const memberName = member.full_name || member.email?.split('@')[0] || 'Unknown';
  const online = isOnline(member.user_id);
  const lastMessage = existingChannel ? (existingChannel as any).last_message : null;
  const lastMessageTime = lastMessage?.created_at ? formatTime(lastMessage.created_at) : '';
  const lastMessagePreview = lastMessage?.content || 'Start a conversation';

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 py-2 px-2 rounded-lg text-left cursor-pointer transition-all duration-150",
        isSelected
          ? "bg-gray-100"
          : "hover:bg-gray-50"
      )}
    >
      {/* Avatar */}
      <div className="relative flex-shrink-0">
        <Avatar className="h-9 w-9">
          <AvatarImage src={member.avatar_url || undefined} />
          <AvatarFallback className="text-xs bg-gray-100 text-muted-foreground">
            {getInitials(memberName)}
          </AvatarFallback>
        </Avatar>
        {/* Online indicator */}
        {online && (
          <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={cn(
              "text-[13px] truncate",
              hasUnread ? "font-medium text-foreground" : "text-foreground"
            )}>
              {memberName}
            </span>
          </div>
          {lastMessageTime && (
            <span className="text-[11px] text-muted-foreground/40 flex-shrink-0">
              {lastMessageTime}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <p className={cn(
            "text-[12px] truncate flex-1",
            hasUnread ? "text-muted-foreground" : "text-muted-foreground/50"
          )}>
            {lastMessagePreview}
          </p>
          {hasUnread && existingChannel && (
            <span className="text-[10px] font-medium text-muted-foreground bg-gray-200 rounded-full min-w-[18px] h-[18px] px-1.5 flex items-center justify-center flex-shrink-0">
              {existingChannel.unread_count}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

function formatTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: false });
  } else if (diffDays === 1) {
    return 'Yesterday';
  } else if (diffDays < 7) {
    return date.toLocaleDateString('en-US', { weekday: 'short' });
  } else {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
}

function getDMChannelName(channel: ChatChannelWithMembers, userId: string, teamMembers: TeamMember[]): string {
  const otherMember = channel.members.find((m: any) => m.user_id !== userId);
  if (!otherMember) return "Unknown";

  const member = teamMembers.find(tm => tm.user_id === otherMember.user_id);
  return member?.full_name || member?.email?.split('@')[0] || "Unknown User";
}

function getInitials(name?: string): string {
  if (!name) return "?";
  const parts = name.split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}
