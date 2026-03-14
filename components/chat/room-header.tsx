"use client";

import { useState, useEffect } from "react";
import { ChatChannelWithMembers } from "@/lib/types/chat.types";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Hash, Lock, Users, Settings, Star, Info } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { ChannelInfoModal } from "./channel-info-modal";
import { useToast } from "@/hooks/use-toast";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string | null;
  is_owner?: boolean;
  full_name?: string | null;
  avatar_url?: string | null;
}

interface UserPresenceInfo {
  user_id: string;
  timezone?: string;
  online_at?: string;
  availability?: Record<string, { enabled: boolean; start: string; end: string }>;
}

interface RoomHeaderProps {
  channel: ChatChannelWithMembers;
  userId: string;
  isOwner: boolean;
  teamMembers: TeamMember[];
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
  onChannelUpdated?: () => void;
  projectId?: string;
  globalCan?: (key: string) => boolean;
}

export function RoomHeader({
  channel,
  userId,
  isOwner,
  teamMembers,
  isOnline = () => false,
  getUserPresence = () => undefined,
  onChannelUpdated,
  projectId = '',
  globalCan = () => true,
}: RoomHeaderProps) {
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [infoModalTab, setInfoModalTab] = useState<"about" | "members" | "permissions">("about");
  const [starred, setStarred] = useState(false);
  const [starLoading, setStarLoading] = useState(false);
  const supabase = createClient();
  const { toast } = useToast();

  const isDM = channel.type === 'dm';
  const isGeneral = channel.type === 'general';

  useEffect(() => {
    async function loadStarredState() {
      try {
        const CACHE_KEY = 'channel_members_is_starred_exists';
        const cachedValue = typeof window !== 'undefined' ? localStorage.getItem(CACHE_KEY) : null;

        if (cachedValue === 'false') {
          setStarred(false);
          return;
        }

        const { data, error } = await supabase
          .from("channel_members")
          .select("is_starred")
          .eq("channel_id", channel.id)
          .eq("user_id", userId)
          .maybeSingle();

        if (error) {
          const tableOrColumnMissing =
            error.code === 'PGRST116' ||
            error.code === 'PGRST205' ||
            error.code === '42P01' ||
            error.message?.includes('column') ||
            error.message?.includes('406') ||
            error.message?.includes('does not exist') ||
            error.message?.includes('Could not find the table');
          if (tableOrColumnMissing) {
            if (typeof window !== 'undefined') {
              localStorage.setItem(CACHE_KEY, 'false');
            }
            setStarred(false);
            return;
          }
          throw error;
        }

        if (data) {
          setStarred(data.is_starred || false);
          if (typeof window !== 'undefined') {
            localStorage.setItem(CACHE_KEY, 'true');
          }
        }
      } catch (error) {
        console.warn("Error loading starred state:", error);
        setStarred(false);
      }
    }
    loadStarredState();
  }, [channel.id, userId, supabase]);

  const handleToggleStar = async () => {
    setStarLoading(true);
    const newStarred = !starred;

    try {
      const { error } = await supabase
        .from("channel_members")
        .update({ is_starred: newStarred })
        .eq("channel_id", channel.id)
        .eq("user_id", userId);

      if (error) {
        const tableMissing =
          error.message?.includes("does not exist") ||
          error.message?.includes("Could not find the table") ||
          error.code === "42P01" ||
          error.code === "PGRST205";
        if (tableMissing) return;
        throw error;
      }

      setStarred(newStarred);
      toast({
        title: newStarred ? "Added to favorites" : "Removed from favorites",
        description: newStarred
          ? "This channel will appear in your favorites"
          : "Channel removed from favorites",
      });
      onChannelUpdated?.();
    } catch (error) {
      console.error("Error toggling favorite:", error);
      toast({
        title: "Error",
        description: "Failed to update favorite status",
        variant: "destructive",
      });
    } finally {
      setStarLoading(false);
    }
  };

  const channelName = isDM
    ? getDMChannelName(channel, userId, teamMembers)
    : channel.name || 'Unnamed Channel';

  const channelDescription = channel.description || (
    isDM ? 'Direct message' :
      isGeneral ? 'Team-wide announcements and discussions' :
        'Channel'
  );

  const otherUser = isDM ? getOtherUserInDM(channel, userId, teamMembers) : null;

  return (
    <div className="h-14 bg-card px-6 flex items-center justify-between border-b border-[#E4E7EB] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {isDM && otherUser ? (
          <button
            onClick={() => { setInfoModalTab("about"); setInfoModalOpen(true); }}
            className="flex items-center gap-3 min-w-0 -ml-1.5 pl-1.5 pr-3 py-1 rounded-lg hover:bg-gray-100 transition-colors group/profile cursor-pointer"
          >
            <div className="relative">
              <Avatar className="h-8 w-8 ring-2 ring-transparent group-hover/profile:ring-gray-200 transition-all">
                <AvatarImage src={otherUser.avatar_url || undefined} />
                <AvatarFallback>
                  {getInitials(otherUser.full_name || otherUser.email)}
                </AvatarFallback>
              </Avatar>
              <div
                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${isOnline(otherUser.user_id) ? 'bg-green-500' : 'bg-gray-300'}`}
                title={isOnline(otherUser.user_id) ? 'Online' : 'Offline'}
              />
            </div>
            <div className="min-w-0 text-left">
              <div className="flex items-center gap-1.5">
                <h1 className="font-semibold text-[15px] truncate">
                  {channelName}
                </h1>
                <span className="text-[10px] text-gray-400 opacity-0 group-hover/profile:opacity-100 transition-opacity">
                  View profile
                </span>
              </div>
              <p className="text-xs text-gray-500 truncate">
                {otherUser.role || channelDescription}
              </p>
            </div>
          </button>
        ) : (
          <>
            <div className="h-8 w-8 rounded-md bg-gray-100 flex items-center justify-center">
              <Hash className="h-4 w-4 text-gray-500" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-[15px] truncate">
                  {channelName}
                </h1>
                {isGeneral && (
                  <Badge variant="secondary" className="text-xs">
                    General
                  </Badge>
                )}
              </div>
              <p className="text-xs text-gray-500 truncate">
                {channelDescription}
              </p>
            </div>
          </>
        )}
      </div>

      { }
      <div className="flex items-center gap-2">
        { }
        {!isDM && (
          <Button
            variant="ghost"
            size="sm"
            className="gap-2"
            onClick={() => { setInfoModalTab("members"); setInfoModalOpen(true); }}
          >
            <Users className="h-4 w-4" />
            <span className="text-sm">{channel.members?.length || 0}</span>
          </Button>
        )}

        { }
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <Settings className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={() => { setInfoModalTab("about"); setInfoModalOpen(true); }}>
              <Settings className="h-4 w-4 mr-2" />
              Channel Settings
            </DropdownMenuItem>
            { }
            {!isDM && (
              <DropdownMenuItem onClick={handleToggleStar} disabled={starLoading}>
                <Star className={`h-4 w-4 mr-2 ${starred ? 'fill-yellow-400 text-yellow-400' : ''}`} />
                {starred ? 'Unfavorite' : 'Favorite'} Channel
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      { }
      <ChannelInfoModal
        open={infoModalOpen}
        onOpenChange={setInfoModalOpen}
        channel={channel}
        teamMembers={teamMembers}
        userId={userId}
        isOwner={isOwner}
        projectId={projectId}
        onChannelUpdated={onChannelUpdated}
        isOnline={isOnline}
        getUserPresence={getUserPresence}
        globalCan={globalCan}
        initialTab={infoModalTab}
      />
    </div>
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
