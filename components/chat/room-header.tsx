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
  role?: string;
  is_owner?: boolean;
  full_name?: string;
  avatar_url?: string | null;
}

interface RoomHeaderProps {
  channel: ChatChannelWithMembers;
  userId: string;
  isOwner: boolean;
  teamMembers: TeamMember[];
  isOnline?: (userId: string) => boolean;
  onChannelUpdated?: () => void;
  onChannelStarred?: (channelId: string, isStarred: boolean) => void;
}

export function RoomHeader({
  channel,
  userId,
  isOwner,
  teamMembers,
  isOnline = () => false,
  onChannelUpdated,
  onChannelStarred,
}: RoomHeaderProps) {
  const [infoModalOpen, setInfoModalOpen] = useState(false);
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
          .single();

        if (error) {
          if (error.code === 'PGRST116' || error.message?.includes('column') || error.message?.includes('406')) {
            if (typeof window !== 'undefined') {
              localStorage.setItem(CACHE_KEY, 'false');
            }
            console.warn("is_starred column not available, defaulting to false");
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
    const CACHE_KEY = 'channel_members_is_starred_exists';

    setStarLoading(true);
    const newStarred = !starred;

    try {
      const { error } = await supabase
        .from("channel_members")
        .update({ is_starred: newStarred })
        .eq("channel_id", channel.id)
        .eq("user_id", userId);

      if (error) {
        const columnMissing =
          error.code === 'PGRST116' ||
          error.code === '42703' ||
          (typeof error.message === 'string' &&
            (error.message.includes('is_starred') || error.message.includes('column') || error.message.includes('406')));
        if (columnMissing) {
          if (typeof window !== 'undefined') {
            localStorage.setItem(CACHE_KEY, 'false');
          }
          console.warn("is_starred column not available, favorite feature disabled");
          toast({
            title: "Feature unavailable",
            description: "The favorite feature is not available in this environment. Ensure the database migration for is_starred has been run.",
            variant: "destructive",
          });
          return;
        }
        throw error;
      }

      setStarred(newStarred);
      onChannelStarred?.(channel.id, newStarred);
      if (typeof window !== 'undefined') {
        localStorage.setItem(CACHE_KEY, 'true');

        // Persist favorite channels per user/project in localStorage so they survive refreshes,
        // even if the backend doesn't yet return is_starred.
        try {
          const FAVORITES_KEY = `favorite_channels_${channel.project_id}_${userId}`;
          const raw = localStorage.getItem(FAVORITES_KEY);
          const parsed = raw ? JSON.parse(raw) : [];
          const current: string[] = Array.isArray(parsed) ? parsed : [];
          const exists = current.includes(channel.id);
          const next = newStarred
            ? (exists ? current : [...current, channel.id])
            : current.filter((id) => id !== channel.id);
          localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
        } catch {
          // Ignore localStorage errors (e.g. unavailable in some environments)
        }
      }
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
    <div className="h-16 border-b border-[#e2e5e9] bg-card px-6 flex items-center justify-between">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {isDM && otherUser ? (
          <Avatar className="h-8 w-8">
            <AvatarImage src={otherUser.avatar_url || undefined} />
            <AvatarFallback>
              {getInitials(otherUser.full_name || otherUser.email)}
            </AvatarFallback>
          </Avatar>
        ) : (
          <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center">
            {isGeneral ? (
              <Hash className="h-4 w-4 text-primary" />
            ) : (
              <Hash className="h-4 w-4 text-primary" />
            )}
          </div>
        )}

        { }
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-semibold text-lg truncate">
              {channelName}
            </h1>
            {isGeneral && (
              <Badge variant="secondary" className="text-xs">
                General
              </Badge>
            )}
            {isDM && otherUser && (
              <div
                className={`h-2 w-2 rounded-full ${isOnline(otherUser.user_id) ? 'bg-green-500' : 'bg-gray-300'}`}
                title={isOnline(otherUser.user_id) ? 'Online' : 'Offline'}
              />
            )}
          </div>
          <p className="text-sm text-muted-foreground truncate">
            {channelDescription}
          </p>
        </div>
      </div>

      { }
      <div className="flex items-center gap-2">
        { }
        {!isDM && (
          <Button
            variant="ghost"
            size="sm"
            className="gap-2"
            onClick={() => setInfoModalOpen(true)}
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
            <DropdownMenuItem onClick={() => setInfoModalOpen(true)}>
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
        onChannelUpdated={onChannelUpdated}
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
