"use client";

import { useState } from "react";
import { ChatChannelWithMembers } from "@/lib/types/chat.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, Hash, Lock, Search, MessageSquare, Users, UserPlus, Inbox, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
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
  onStartDMWithMember: (targetUserId: string) => void;
  onOpenInbox: () => void;
  userId: string;
  teamMembers: TeamMember[];
  loading?: boolean;
  unreadInboxCount?: number;
  isInboxOpen?: boolean;
  isOnline?: (userId: string) => boolean;
  canCreateChannel?: boolean;
}

export function RoomSidebar({
  channels,
  selectedChannelId,
  onChannelSelect,
  onCreateChannel,
  onStartDMWithMember,
  onOpenInbox,
  userId,
  teamMembers,
  loading = false,
  unreadInboxCount = 0,
  isInboxOpen = false,
  isOnline = () => false,
  canCreateChannel = false,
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
    <aside className="w-60 h-full flex-shrink-0 border-r border-[#e2e5e9] bg-white overflow-hidden">
      <div className="h-full min-h-0 flex flex-col">
        <div className="p-3 flex-shrink-0 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base tracking-tight text-gray-700">Messages</h2>
            {canCreateChannel && (
              <Button
                size="icon"
                variant="ghost"
                onClick={onCreateChannel}
                className="h-7 w-7 hover:bg-primary/10 hover:text-primary transition-colors"
              >
                <Plus className="h-4 w-4" />
              </Button>
            )}
          </div>
          <div className="relative group">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground group-focus-within:text-primary transition-colors" />
            <Input
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-8 text-sm bg-gray-50 border-[#e2e5e9] rounded-[5px] shadow-none focus-visible:ring-1 focus-visible:ring-primary/20 transition-all"
            />
          </div>

          <button
            onClick={onOpenInbox}
            className={cn(
              "w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer",
              isInboxOpen
                ? "bg-primary/10 text-primary"
                : "hover:bg-accent hover:text-foreground"
            )}
          >
            <Inbox className="h-4 w-4" />
            <span className={isInboxOpen ? "text-primary" : "text-[#7c8595]"}>Catch-up</span>
            {unreadInboxCount > 0 && (
              <Badge
                variant="default"
                className="ml-auto h-5 min-w-[20px] px-1.5 text-xs rounded-full"
              >
                {unreadInboxCount}
              </Badge>
            )}
          </button>
        </div>

        <ScrollArea className="flex-1 min-h-0">
          <div className="p-2">
            {loading ? (
              <div className="space-y-2">
                {[...Array(8)].map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : (
              <>
                {unstarredGeneralChannels.length > 0 && (
                  <div className="mb-4">
                    <div className="px-2 py-1 text-xs font-semibold text-muted-foreground uppercase">
                      General
                    </div>
                    {unstarredGeneralChannels.map(channel => (
                      <ChannelItem
                        key={channel.id}
                        channel={channel}
                        isSelected={!isInboxOpen && channel.id === selectedChannelId}
                        selectedChannelId={selectedChannelId}
                        onClick={() => onChannelSelect(channel.id)}
                        userId={userId}
                        teamMembers={teamMembers}
                        isOnline={isOnline}
                      />
                    ))}
                  </div>
                )}

                <div className="mb-4">
                  <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wider flex items-center justify-between group transition-colors">
                    <span className="text-[#7c889b]">Favourite Channel</span>
                    <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded-full">
                      {starredChannels.length}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {starredChannels.map(channel => (
                      <ChannelItem
                        key={channel.id}
                        channel={channel}
                        isSelected={!isInboxOpen && channel.id === selectedChannelId}
                        selectedChannelId={selectedChannelId}
                        onClick={() => onChannelSelect(channel.id)}
                        userId={userId}
                        teamMembers={teamMembers}
                        isOnline={isOnline}
                        isStarred={true}
                      />
                    ))}
                  </div>
                </div>

                {unstarredRegularChannels.length > 0 && (
                  <div className="mb-6">
                    <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wider flex items-center justify-between group transition-colors">
                      <span className="text-[#7c889b]">Channels</span>
                      <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded-full">
                        {unstarredRegularChannels.length}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      {unstarredRegularChannels.map(channel => (
                        <ChannelItem
                          key={channel.id}
                          channel={channel}
                          isSelected={!isInboxOpen && channel.id === selectedChannelId}
                          selectedChannelId={selectedChannelId}
                          onClick={() => onChannelSelect(channel.id)}
                          userId={userId}
                          teamMembers={teamMembers}
                          isOnline={isOnline}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="mb-6">
                  <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wider flex items-center justify-between">
                    <span className="text-[#7c8595]">Direct Messages</span>
                    {otherMembers.length > 0 && (
                      <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded-full">
                        {otherMembers.length}
                      </span>
                    )}
                  </div>
                  {otherMembers.length > 0 ? (
                    <div className="space-y-0.5">
                      {otherMembers.map(member => {
                        const existingChannel = dmChannelsByUserId.get(member.user_id);
                        const isSelected = !isInboxOpen && existingChannel?.id === selectedChannelId;
                        // Don't show unread badge when user is currently in this channel
                        const hasUnread = !isSelected && existingChannel ? (existingChannel.unread_count || 0) > 0 : false;

                        return (
                          <TeamMemberDMItem
                            key={member.user_id}
                            member={member}
                            existingChannel={existingChannel}
                            isSelected={isSelected}
                            hasUnread={hasUnread}
                            onClick={() => {
                              if (existingChannel) {
                                onChannelSelect(existingChannel.id);
                              } else {
                                onStartDMWithMember(member.user_id);
                              }
                            }}
                            isOnline={isOnline}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="px-3 py-4 text-center">
                      <p className="text-xs text-[#7c8595] mb-2">No team members yet</p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          window.location.href = '/dashboard/team?invite=true';
                        }}
                        className="h-7 text-xs"
                      >
                        <UserPlus className="h-3 w-3 mr-1" />
                        Invite Members
                      </Button>
                    </div>
                  )}
                </div>

                {filteredChannels.length === 0 && !loading && (
                  <div className="text-center py-8 text-sm">
                    <span className="text-[#7c8595]">{searchQuery ? "No channels found" : "No channels yet"}</span>
                  </div>
                )}
              </>
            )}
          </div>
        </ScrollArea>
      </div>
    </aside>
  );
}

interface ChannelItemProps {
  channel: ChatChannelWithMembers;
  isSelected: boolean;
  selectedChannelId: string | null;
  onClick: () => void;
  userId: string;
  teamMembers: TeamMember[];
  isOnline: (userId: string) => boolean;
  isStarred?: boolean;
}

function ChannelItem({ channel, isSelected, selectedChannelId, onClick, userId, teamMembers, isOnline, isStarred = false }: ChannelItemProps) {
  const isDM = channel.type === 'dm';
  const isGeneral = channel.type === 'general';
  // Never show unread badge when user is currently in this channel (defensive: check both isSelected and channel id)
  const isActiveChannel = channel.id === selectedChannelId;
  const hasUnread = !isSelected && !isActiveChannel && (channel.unread_count || 0) > 0;

  const channelName = isDM
    ? getDMChannelName(channel, userId, teamMembers)
    : channel.name || 'Unnamed Channel';

  const otherUser = isDM ? getOtherUserInDM(channel, userId, teamMembers) : null;

  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all duration-200 group relative overflow-hidden",
        "focus:outline-none focus:ring-2 focus:ring-primary/20",
        isSelected
          ? "font-medium z-10"
          : "hover:bg-gray-100 text-gray-600 hover:text-gray-900"
      )}
      style={{
        visibility: 'visible',
        display: 'flex',
        opacity: 1,
        pointerEvents: 'auto',
        backgroundColor: isSelected ? '#e8e8e8' : undefined,
        color: isSelected ? '#1f2937' : undefined,
      }}
    >
      <div className="flex-shrink-0">
        {isDM && otherUser ? (
          <div className="relative">
            <Avatar className="h-7 w-7 border border-border/50">
              <AvatarImage src={otherUser.avatar_url || undefined} />
              <AvatarFallback className="text-[10px] bg-gray-100">
                {getInitials(otherUser.full_name || otherUser.email)}
              </AvatarFallback>
            </Avatar>
            <span
              className={cn(
                "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2",
                isSelected ? "border-[#e8e8e8]" : "border-white",
                isOnline(otherUser.user_id) ? "bg-green-500" : "bg-gray-300"
              )}
            />
          </div>
        ) : (
          <div className={cn(
            "h-7 w-7 rounded-md flex items-center justify-center",
            isSelected ? "bg-gray-200 text-gray-700" : "bg-gray-100 text-gray-500"
          )}>
            <Hash className="h-4 w-4" />
          </div>
        )}
      </div>

      <div className="flex-1 flex items-center gap-1.5 min-w-0">
        <span className={cn("truncate text-left", isSelected && "text-gray-900")}>
          {channelName}
        </span>
        {isStarred && (
          <Star className="h-3 w-3 flex-shrink-0 fill-yellow-400 text-yellow-400" />
        )}
      </div>

      {hasUnread && (
        <Badge
          variant="default"
          className="h-5 min-w-5 px-1.5 text-[10px] shadow-sm text-white rounded-full flex items-center justify-center"
          style={{ backgroundColor: '#2463eb' }}
        >
          {channel.unread_count}
        </Badge>
      )}
    </button>
  );
}

interface TeamMemberDMItemProps {
  member: TeamMember;
  existingChannel?: ChatChannelWithMembers;
  isSelected: boolean;
  hasUnread: boolean;
  onClick: () => void;
  isOnline: (userId: string) => boolean;
}

function TeamMemberDMItem({ member, existingChannel, isSelected, hasUnread, onClick, isOnline }: TeamMemberDMItemProps) {
  const memberName = member.full_name || member.email?.split('@')[0] || 'Unknown';

  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all duration-200 group relative overflow-hidden",
        "focus:outline-none focus:ring-2 focus:ring-primary/20",
        isSelected
          ? "font-medium z-10"
          : "hover:bg-gray-100 text-gray-600 hover:text-gray-900"
      )}
      style={{
        visibility: 'visible',
        display: 'flex',
        opacity: 1,
        pointerEvents: 'auto',
        backgroundColor: isSelected ? '#e8e8e8' : undefined,
        color: isSelected ? '#1f2937' : undefined,
      }}
    >
      <div className="flex-shrink-0">
        <div className="relative">
          <Avatar className="h-7 w-7 border border-border/50">
            <AvatarImage src={member.avatar_url || undefined} />
            <AvatarFallback className="text-[10px] bg-gray-100">
              {getInitials(memberName)}
            </AvatarFallback>
          </Avatar>
          <span
            className={cn(
              "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2",
              isSelected ? "border-[#e8e8e8]" : "border-white",
              isOnline(member.user_id) ? "bg-green-500" : "bg-gray-300"
            )}
          />
        </div>
      </div>

      <span className={cn("flex-1 truncate text-left", isSelected && "text-gray-900")}>
        {memberName}
      </span>

      {hasUnread && existingChannel && (
        <Badge
          variant="default"
          className={cn(
            "h-5 min-w-5 px-1.5 text-[10px] shadow-sm",
            isSelected ? "bg-gray-300 text-gray-700" : "bg-primary text-white"
          )}
        >
          {existingChannel.unread_count}
        </Badge>
      )}
    </button>
  );
}

function getDMChannelName(channel: ChatChannelWithMembers, userId: string, teamMembers: TeamMember[]): string {
  const otherMember = channel.members.find((m: any) => m.user_id !== userId);
  if (!otherMember) return "Unknown";

  const member = teamMembers.find(tm => tm.user_id === otherMember.user_id);
  return member?.full_name || member?.email?.split('@')[0] || "Unknown User";
}

function getOtherUserInDM(channel: ChatChannelWithMembers, userId: string, teamMembers: TeamMember[]) {
  const otherMember = channel.members.find((m: any) => m.user_id !== userId);
  if (!otherMember) return null;

  const member = teamMembers.find(tm => tm.user_id === otherMember.user_id);
  return member ? {
    ...member,
    avatar_url: member.avatar_url || null,
  } : null;
}

function getInitials(name?: string): string {
  if (!name) return "?";
  const parts = name.split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}
