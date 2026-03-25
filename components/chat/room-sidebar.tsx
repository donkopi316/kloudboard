"use client";

import { useState, useEffect, useRef } from "react";
import { ChatChannelWithMembers } from "@/lib/types/chat.types";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, Hash, Search, Users, Inbox, Star, Clock, Globe, Circle, Mail, Briefcase, Loader2, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
}

interface DayAvailability {
  enabled: boolean;
  start: string;
  end: string;
}

interface UserPresenceInfo {
  user_id: string;
  timezone?: string;
  online_at?: string;
  availability?: Record<string, DayAvailability>;
}

interface MessageSearchResult {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  created_at: string;
}

interface RoomSidebarProps {
  projectId: string;
  channels: ChatChannelWithMembers[];
  selectedChannelId: string | null;
  onChannelSelect: (channelId: string) => void;
  onCreateChannel: () => void;
  onStartDM: () => void;
  onCreateDM?: (userId: string) => void;
  onOpenInbox: () => void;
  userId: string;
  teamMembers: TeamMember[];
  loading?: boolean;
  unreadInboxCount?: number;
  isInboxOpen?: boolean;
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
  can?: (permission: string) => boolean;
  dmAccessMode?: "none" | "all" | "specific";
  dmAllowedMemberIds?: string[];
}

export function RoomSidebar({
  projectId,
  channels,
  selectedChannelId,
  onChannelSelect,
  onCreateChannel,
  onStartDM,
  onCreateDM,
  onOpenInbox,
  userId,
  teamMembers,
  loading = false,
  unreadInboxCount = 0,
  isInboxOpen = false,
  isOnline = () => false,
  getUserPresence = () => undefined,
  can = () => true,
  dmAccessMode = "all",
  dmAllowedMemberIds = [],
}: RoomSidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MessageSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const supabaseRef = useRef(createClient());

  // Debounced message search
  useEffect(() => {
    const query = searchQuery.trim();
    if (!query) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    const channelIds = channels.map(c => c.id);
    if (channelIds.length === 0) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabaseRef.current
          .from("channel_messages")
          .select("id, channel_id, user_id, content, created_at")
          .ilike("content", `%${query}%`)
          .eq("is_deleted", false)
          .in("channel_id", channelIds)
          .order("created_at", { ascending: false })
          .limit(20);

        if (error) throw error;
        setSearchResults(data || []);
      } catch (err) {
        console.error("Message search error:", err);
        setSearchResults([]);
      } finally {
        setSearchLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, channels]);

  const isSearching = searchQuery.trim().length > 0;

  const filteredChannels = channels.filter(channel => {
    if (!isSearching) return true;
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
    <aside className="w-[340px] h-full flex-shrink-0 p-3 pr-0 bg-white">
      <div className="h-full min-h-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        {/* Search */}
        <div className="px-3 pt-3 pb-3">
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
        <div className={cn("px-3 pb-1", isSearching && "hidden")}>
          <button
            type="button"
            onClick={onOpenInbox}
            className={cn(
              "w-full flex items-center gap-3 py-2 px-3 rounded-xl text-sm cursor-pointer transition-all duration-150",
              isInboxOpen
                ? "bg-gray-100"
                : "hover:bg-gray-50"
            )}
          >
            <Inbox size={16} className={cn("flex-shrink-0", isInboxOpen ? "text-gray-700" : "text-gray-400")} />
            <span className={cn("flex-1 text-left text-[13px]", isInboxOpen ? "font-medium text-gray-900" : "text-gray-700")}>Catch-up</span>
            {unreadInboxCount > 0 && (
              <span className="text-[11px] font-medium text-white bg-blue-600 rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center">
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
            ) : isSearching ? (
              <>
                {/* Matching channels */}
                {filteredChannels.length > 0 && (
                  <div className="mb-3">
                    <div className="flex items-center gap-1.5 px-2 py-1.5">
                      <Hash className="h-3 w-3 text-muted-foreground/40" />
                      <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Channels</span>
                    </div>
                    <div className="space-y-px">
                      {filteredChannels.map(channel => (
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
                  </div>
                )}

                {/* Message search results */}
                <div>
                  <div className="flex items-center gap-1.5 px-2 py-1.5">
                    <MessageSquare className="h-3 w-3 text-muted-foreground/40" />
                    <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Messages</span>
                  </div>
                  {searchLoading ? (
                    <div className="flex items-center justify-center py-6">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground/40" />
                    </div>
                  ) : searchResults.length > 0 ? (
                    <div className="space-y-px">
                      {searchResults.map(result => {
                        const channel = channels.find(c => c.id === result.channel_id);
                        const channelName = channel
                          ? channel.type === 'dm'
                            ? getDMChannelName(channel, userId, teamMembers)
                            : channel.name || 'Unknown'
                          : 'Unknown';
                        const sender = teamMembers.find(m => m.user_id === result.user_id);
                        const senderName = sender?.full_name || sender?.email?.split('@')[0] || 'Unknown';

                        return (
                          <button
                            key={result.id}
                            type="button"
                            onClick={() => onChannelSelect(result.channel_id)}
                            className="w-full flex items-start gap-3 py-2 px-2 rounded-lg text-left cursor-pointer transition-all duration-150 hover:bg-gray-50"
                          >
                            <MessageSquare size={14} className="flex-shrink-0 text-gray-400 mt-0.5" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] text-muted-foreground/60 truncate">
                                  {senderName} in <span className="font-medium text-muted-foreground">{channelName}</span>
                                </span>
                                <span className="text-[11px] text-muted-foreground/40 flex-shrink-0">
                                  {formatTime(result.created_at)}
                                </span>
                              </div>
                              <p className="text-[13px] text-foreground truncate mt-0.5">
                                {highlightMatch(result.content, searchQuery)}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <Search className="h-5 w-5 text-muted-foreground/20 mb-2" />
                      <p className="text-[13px] text-muted-foreground/40">No messages found</p>
                    </div>
                  )}
                </div>
              </>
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
                    {can("chat_create_channels") && (
                      <button
                        onClick={onCreateChannel}
                        className="h-5 w-5 rounded flex items-center justify-center text-muted-foreground/30 hover:text-muted-foreground transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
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
                    <div className="flex items-center gap-3 py-2 px-3 text-[13px] text-muted-foreground/40">
                      <Hash size={16} className="text-gray-300 flex-shrink-0" />
                      <span>No channels yet</span>
                    </div>
                  )}
                </div>

                {/* Direct Messages Section — hidden when DM access is "none" */}
                {dmAccessMode !== "none" && (
                <div>
                  <div className="px-2 py-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Direct Messages</span>
                  </div>
                  {(() => {
                    // Filter members based on DM access mode
                    const visibleMembers = dmAccessMode === "specific"
                      ? otherMembers.filter(m => dmAllowedMemberIds.includes(m.user_id) || dmAllowedMemberIds.includes(m.id))
                      : otherMembers;

                    return visibleMembers.length > 0 ? (
                    <div className="space-y-px">
                      {visibleMembers.map(member => {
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
                              } else if (onCreateDM) {
                                onCreateDM(member.user_id);
                              } else {
                                onStartDM();
                              }
                            }}
                            isOnline={isOnline}
                            getUserPresence={getUserPresence}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 py-2 px-3 text-[13px] text-muted-foreground/40">
                      <Users size={16} className="text-gray-300 flex-shrink-0" />
                      <span>No team members</span>
                    </div>
                  );
                  })()}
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
      <Hash size={16} className={cn("flex-shrink-0", isSelected ? "text-gray-700" : "text-gray-400")} />

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={cn(
              "text-[13px] truncate",
              hasUnread ? "font-semibold text-foreground" : "text-foreground"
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
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

function DMConversationItem({ member, existingChannel, isSelected, hasUnread, onClick, isOnline, getUserPresence }: DMConversationItemProps) {
  const memberName = member.full_name || member.email?.split('@')[0] || 'Unknown';
  const online = isOnline(member.user_id);
  const lastMessage = existingChannel ? (existingChannel as any).last_message : null;
  const lastMessageTime = lastMessage?.created_at ? formatTime(lastMessage.created_at) : '';
  const lastMessagePreview = lastMessage?.content || 'Start a conversation';

  return (
    <div className="flex items-center">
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
        {/* Avatar with status popover */}
        <UserAvatarWithStatus
          member={member}
          memberName={memberName}
          online={online}
          getUserPresence={getUserPresence}
        />

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={cn(
                "text-[13px] truncate",
                hasUnread ? "font-semibold text-foreground" : "text-foreground"
              )}>
                {memberName}
              </span>
              <span className={cn(
                "h-1.5 w-1.5 rounded-full flex-shrink-0",
                online ? "bg-emerald-500" : "bg-gray-300"
              )} />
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
    </div>
  );
}

/* ── User avatar with click-to-show availability popover ── */

interface UserAvatarWithStatusProps {
  member: TeamMember;
  memberName: string;
  online: boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

function UserAvatarWithStatus({ member, memberName, online, getUserPresence }: UserAvatarWithStatusProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);

  const openPopover = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    setPopoverOpen(true);
  };

  return (
    <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
      <PopoverTrigger asChild>
        <span
          role="button"
          tabIndex={0}
          className="relative flex-shrink-0 focus:outline-none cursor-pointer inline-flex"
          onClick={openPopover}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPopover(e);
            }
          }}
        >
          <Avatar className="h-9 w-9">
            <AvatarImage src={member.avatar_url || undefined} />
            <AvatarFallback className="text-xs bg-gray-100 text-muted-foreground">
              {getInitials(memberName)}
            </AvatarFallback>
          </Avatar>
          {/* Status indicator dot */}
          <span className={cn(
            "absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white",
            online ? "bg-emerald-500" : "bg-gray-300"
          )} />
        </span>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        className="w-64 p-0 rounded-xl shadow-lg border border-gray-200"
        onClick={(e) => e.stopPropagation()}
      >
        <UserAvailabilityCard
          member={member}
          memberName={memberName}
          online={online}
          getUserPresence={getUserPresence}
        />
      </PopoverContent>
    </Popover>
  );
}

/* ── Availability card shown inside the popover ── */

interface UserAvailabilityCardProps {
  member: TeamMember;
  memberName: string;
  online: boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

function UserAvailabilityCard({ member, memberName, online, getUserPresence }: UserAvailabilityCardProps) {
  const presence = getUserPresence(member.user_id);
  const [currentTime, setCurrentTime] = useState<string>("");

  useEffect(() => {
    function updateTime() {
      if (presence?.timezone) {
        try {
          const time = new Date().toLocaleTimeString("en-US", {
            timeZone: presence.timezone,
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
          });
          setCurrentTime(time);
        } catch {
          setCurrentTime("");
        }
      }
    }

    updateTime();
    const interval = setInterval(updateTime, 30000); // update every 30s
    return () => clearInterval(interval);
  }, [presence?.timezone]);

  const formatTimezone = (tz: string) => {
    // Convert "America/New_York" to "New York" or "Europe/Oslo" to "Oslo"
    const parts = tz.split("/");
    return parts[parts.length - 1].replace(/_/g, " ");
  };

  return (
    <div className="p-4">
      {/* User info header */}
      <div className="flex items-center gap-3 mb-3">
        <div className="relative">
          <Avatar className="h-10 w-10">
            <AvatarImage src={member.avatar_url || undefined} />
            <AvatarFallback className="text-sm bg-gray-100 text-muted-foreground">
              {getInitials(memberName)}
            </AvatarFallback>
          </Avatar>
          <span className={cn(
            "absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white",
            online ? "bg-emerald-500" : "bg-gray-300"
          )} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground truncate">{memberName}</p>
          <p className="text-xs text-muted-foreground">{member.role || "Member"}</p>
        </div>
      </div>

      {/* Status */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm">
          <Circle
            size={8}
            className={cn(
              "flex-shrink-0",
              online
                ? "fill-emerald-500 text-emerald-500"
                : "fill-gray-300 text-gray-300"
            )}
          />
          <span className={cn(
            "text-[13px]",
            online ? "text-emerald-600" : "text-muted-foreground"
          )}>
            {online ? "Online" : "Offline"}
          </span>
        </div>

        {member.email && (
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Mail size={12} className="flex-shrink-0 text-muted-foreground/50" />
            <span className="truncate">{member.email}</span>
          </div>
        )}

        {/* Timezone & local time */}
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Globe size={12} className="flex-shrink-0 text-muted-foreground/50" />
          <span>{presence?.timezone ? formatTimezone(presence.timezone) : "No timezone set"}</span>
        </div>

        {presence?.timezone && currentTime && (
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Clock size={12} className="flex-shrink-0 text-muted-foreground/50" />
            <span>Local time: {currentTime}</span>
          </div>
        )}

        {!online && presence?.online_at && (
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Clock size={12} className="flex-shrink-0 text-muted-foreground/50" />
            <span>Last seen {formatLastSeen(presence.online_at)}</span>
          </div>
        )}
      </div>

      {/* Working hours */}
      <AvailabilitySummary availability={presence?.availability} />
    </div>
  );
}

const AVAILABILITY_DAYS = [
  { key: "monday", label: "Mon" },
  { key: "tuesday", label: "Tue" },
  { key: "wednesday", label: "Wed" },
  { key: "thursday", label: "Thu" },
  { key: "friday", label: "Fri" },
  { key: "saturday", label: "Sat" },
  { key: "sunday", label: "Sun" },
];

const DEFAULT_AVAILABILITY: Record<string, DayAvailability> = {
  monday: { enabled: true, start: "09:00", end: "17:00" },
  tuesday: { enabled: true, start: "09:00", end: "17:00" },
  wednesday: { enabled: true, start: "09:00", end: "17:00" },
  thursday: { enabled: true, start: "09:00", end: "17:00" },
  friday: { enabled: true, start: "09:00", end: "17:00" },
  saturday: { enabled: false, start: "09:00", end: "17:00" },
  sunday: { enabled: false, start: "09:00", end: "17:00" },
};

function formatTime12(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour12 = h % 12 || 12;
  const ampm = h < 12 ? "a" : "p";
  return m === 0 ? `${hour12}${ampm}` : `${hour12}:${String(m).padStart(2, "0")}${ampm}`;
}

function AvailabilitySummary({ availability }: { availability?: Record<string, DayAvailability> }) {
  const data = availability || DEFAULT_AVAILABILITY;

  return (
    <div className="mt-3 pt-3 border-t border-gray-100">
      <div className="flex items-center gap-1.5 mb-2">
        <Briefcase size={11} className="text-muted-foreground/40" />
        <p className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Working hours</p>
      </div>
      <div className="space-y-0.5">
        {AVAILABILITY_DAYS.map(({ key, label }) => {
          const day = data[key];
          const enabled = day?.enabled;
          return (
            <div
              key={key}
              className={cn(
                "flex items-center justify-between py-0.5 text-[12px]",
                enabled ? "text-gray-600" : "text-gray-300",
              )}
            >
              <span className="w-8 font-medium">{label}</span>
              <span>
                {enabled
                  ? `${formatTime12(day.start)} – ${formatTime12(day.end)}`
                  : "Off"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function highlightMatch(content: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return content;

  const idx = content.toLowerCase().indexOf(trimmed.toLowerCase());
  if (idx === -1) return content.length > 100 ? content.slice(0, 100) + "..." : content;

  // Show a window around the match
  const matchStart = idx;
  const matchEnd = idx + trimmed.length;
  const windowStart = Math.max(0, matchStart - 30);
  const windowEnd = Math.min(content.length, matchEnd + 50);

  const before = (windowStart > 0 ? "..." : "") + content.slice(windowStart, matchStart);
  const match = content.slice(matchStart, matchEnd);
  const after = content.slice(matchEnd, windowEnd) + (windowEnd < content.length ? "..." : "");

  return (
    <>
      {before}
      <span className="bg-yellow-100 text-yellow-900 rounded-sm px-0.5">{match}</span>
      {after}
    </>
  );
}

function formatLastSeen(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "yesterday";
  return `${diffDays}d ago`;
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
