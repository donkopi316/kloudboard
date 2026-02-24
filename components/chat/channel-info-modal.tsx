"use client";

import { useState, useEffect } from "react";
import { ChatChannelWithMembers } from "@/lib/types/chat.types";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api-client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Hash, Users, Calendar, User, Crown,
  UserPlus, UserMinus, Pencil, Check, X, Loader2, Globe, ChevronDown
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string;
  is_owner?: boolean;
  full_name?: string;
}

interface UserPresenceInfo {
  user_id: string;
  timezone?: string;
  online_at?: string;
  availability?: Record<string, { enabled: boolean; start: string; end: string }>;
}

interface ChannelInfoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  channel: ChatChannelWithMembers;
  teamMembers: TeamMember[];
  userId: string;
  isOwner: boolean;
  onChannelUpdated?: () => void;
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
}

export function ChannelInfoModal({
  open,
  onOpenChange,
  channel,
  teamMembers,
  userId,
  isOwner,
  onChannelUpdated,
  isOnline = () => false,
  getUserPresence = () => undefined,
}: ChannelInfoModalProps) {
  const [activeTab, setActiveTab] = useState<"about" | "members">("about");
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(channel.name || "");
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [editDescription, setEditDescription] = useState(channel.description || "");
  const [saving, setSaving] = useState(false);
  const [kickingMember, setKickingMember] = useState<string | null>(null);
  const [memberToKick, setMemberToKick] = useState<any>(null);
  const [selectedMemberToInvite, setSelectedMemberToInvite] = useState<string>("");
  const [inviting, setInviting] = useState(false);
  const [localMemberIds, setLocalMemberIds] = useState<string[]>(
    channel.members?.map((m: any) => m.user_id) || []
  );
  const supabase = createClient();
  const { toast } = useToast();

  const isDM = channel.type === 'dm';
  const canManage = isOwner || channel.created_by === userId;

  useEffect(() => {
    setLocalMemberIds(channel.members?.map((m: any) => m.user_id) || []);
  }, [channel.members]);

  // Sync edit state from channel when prop updates (e.g. after parent refetches).
  // Do not include isEditingDescription in deps: when we save, we set it to false
  // and the effect would overwrite editDescription with stale channel.description.
  useEffect(() => {
    if (!isEditing) setEditName(channel.name || "");
    if (!isEditingDescription) setEditDescription(channel.description || "");
  }, [channel.id, channel.name, channel.description, isEditing]);

  const channelMembers = localMemberIds.map(memberId => {
    const channelMember = channel.members?.find((m: any) => m.user_id === memberId);
    const teamMember = teamMembers.find(tm => tm.user_id === memberId);
    return {
      id: channelMember?.id || memberId,
      user_id: memberId,
      full_name: teamMember?.full_name,
      email: teamMember?.email,
      role: teamMember?.role,
      is_owner: teamMember?.is_owner,
    };
  });

  const creator = teamMembers.find(tm => tm.user_id === channel.created_by);

  const membersNotInChannel = teamMembers.filter(
    tm => !localMemberIds.includes(tm.user_id) && !tm.is_owner
  );

  const handleRename = async () => {
    if (!editName.trim() || editName === channel.name) {
      setIsEditing(false);
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch(
        `/api/projects/${channel.project_id}/chat/channels/${channel.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: editName.trim() }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to rename channel");
      }

      toast({ title: "Channel renamed", description: `Channel is now "${editName.trim()}"` });
      setIsEditing(false);
      onChannelUpdated?.();
    } catch (error) {
      console.error("Error renaming channel:", error);
      toast({ title: "Error", description: "Failed to rename channel", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateDescription = async () => {
    if (editDescription === (channel.description || "")) {
      setIsEditingDescription(false);
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch(
        `/api/projects/${channel.project_id}/chat/channels/${channel.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: editDescription.trim() || null,
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update description");
      }

      toast({ title: "Description updated" });
      setIsEditingDescription(false);
      onChannelUpdated?.();
    } catch (error) {
      console.error("Error updating description:", error);
      toast({ title: "Error", description: "Failed to update description", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleKickMember = async (memberId: string) => {
    setKickingMember(memberId);
    try {
      const { error } = await supabase
        .from("channel_members")
        .delete()
        .eq("channel_id", channel.id)
        .eq("user_id", memberId);

      if (error) {
        const errMsg = error.message || "";
        if (errMsg.includes("does not exist") || error.code === "42P01") {
          toast({ title: "Feature unavailable", description: "Chat tables not yet set up", variant: "destructive" });
          return;
        }
        throw error;
      }

      setLocalMemberIds(prev => prev.filter(id => id !== memberId));

      toast({ title: "Member removed", description: "Member has been removed from the channel" });
      setMemberToKick(null);
      onChannelUpdated?.();
    } catch (error) {
      console.error("Error kicking member:", error);
      toast({ title: "Error", description: "Failed to remove member", variant: "destructive" });
    } finally {
      setKickingMember(null);
    }
  };

  const handleInviteMember = async () => {
    if (!selectedMemberToInvite) return;

    setInviting(true);
    try {
      const { error } = await supabase
        .from("channel_members")
        .insert({
          channel_id: channel.id,
          user_id: selectedMemberToInvite,
        });

      if (error) {
        const errMsg = error.message || "";
        if (errMsg.includes("does not exist") || error.code === "42P01") {
          toast({ title: "Feature unavailable", description: "Chat tables not yet set up", variant: "destructive" });
          return;
        }
        throw error;
      }

      setLocalMemberIds(prev => [...prev, selectedMemberToInvite]);

      const invitedMember = teamMembers.find(tm => tm.user_id === selectedMemberToInvite);
      toast({
        title: "Member added",
        description: `${invitedMember?.full_name || invitedMember?.email} has been added to the channel`
      });
      setSelectedMemberToInvite("");
      onChannelUpdated?.();
    } catch (error) {
      console.error("Error inviting member:", error);
      toast({ title: "Error", description: "Failed to add member", variant: "destructive" });
    } finally {
      setInviting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 sm:max-w-[480px] overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl" aria-describedby="channel-info-description">
        <DialogDescription id="channel-info-description" className="sr-only">
          Channel details and members for {channel.name || "Unnamed Channel"}
        </DialogDescription>
        <DialogTitle className="sr-only">{channel.name || "Channel Info"}</DialogTitle>
        <DialogDescription className="sr-only">View and manage channel settings.</DialogDescription>

        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E4E7EB]">
          <div className="flex items-center gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
              {isDM ? (
                <User className="h-[18px] w-[18px] text-gray-500" />
              ) : (
                <Hash className="h-[18px] w-[18px] text-gray-500" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              {isEditing && !isDM ? (
                <div className="flex items-center gap-1.5">
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="h-8 text-base font-semibold border-[#E4E7EB]"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRename();
                      if (e.key === 'Escape') {
                        setIsEditing(false);
                        setEditName(channel.name || "");
                      }
                    }}
                  />
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-gray-500 hover:text-gray-900" onClick={handleRename} disabled={saving}>
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-gray-400 hover:text-gray-600" onClick={() => { setIsEditing(false); setEditName(channel.name || ""); }}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <h2 className="text-base font-semibold text-gray-900 truncate">
                    {channel.name || "Unnamed Channel"}
                  </h2>
                  {canManage && !isDM && (
                    <button
                      onClick={() => setIsEditing(true)}
                      className="h-6 w-6 flex items-center justify-center rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
              <p className="text-[13px] text-gray-500">
                {isDM ? 'Direct Message' : 'Channel'}
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#E4E7EB] px-5">
          <button
            onClick={() => setActiveTab("about")}
            className={`py-2.5 text-[13px] font-medium transition-colors border-b-2 -mb-px mr-6 ${activeTab === "about"
              ? "border-gray-900 text-gray-900"
              : "border-transparent text-gray-400 hover:text-gray-600"
              }`}
          >
            About
          </button>
          <button
            onClick={() => setActiveTab("members")}
            className={`py-2.5 text-[13px] font-medium transition-colors border-b-2 -mb-px ${activeTab === "members"
              ? "border-gray-900 text-gray-900"
              : "border-transparent text-gray-400 hover:text-gray-600"
              }`}
          >
            Members
            <span className={`ml-1.5 text-[11px] tabular-nums ${activeTab === "members" ? "text-gray-500" : "text-gray-400"
              }`}>
              {channelMembers.length}
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[380px] overflow-y-auto">
          {activeTab === "about" ? (
            <div className="px-5 py-4 space-y-4">
              {/* Description */}
              {!isDM && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Description</p>
                    {canManage && !isEditingDescription && (
                      <button
                        className="h-6 w-6 flex items-center justify-center rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                        onClick={() => {
                          setEditDescription(channel.description || "");
                          setIsEditingDescription(true);
                        }}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  {isEditingDescription ? (
                    <div className="space-y-2">
                      <Textarea
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Add a description for this channel..."
                        className="min-h-[80px] resize-none text-sm border-[#E4E7EB] placeholder:text-[#9CA3AF]"
                        disabled={saving}
                      />
                      <div className="flex gap-2">
                        <Button size="sm" className="h-7 text-xs bg-gray-900 text-white hover:bg-gray-800" onClick={handleUpdateDescription} disabled={saving}>
                          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => {
                            setIsEditingDescription(false);
                            setEditDescription(channel.description || "");
                          }}
                          disabled={saving}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[13px] text-gray-500">
                      {editDescription || "No description"}
                    </p>
                  )}
                </div>
              )}

              {/* Info rows */}
              <div className="rounded-lg border border-[#E4E7EB] divide-y divide-[#E4E7EB] overflow-hidden">
                <div className="flex items-center gap-3 px-3.5 py-2.5">
                  <Users className="h-4 w-4 text-gray-400 flex-shrink-0" />
                  <span className="text-[13px] text-gray-500">Members</span>
                  <span className="text-[13px] font-medium text-gray-900 ml-auto tabular-nums">{channelMembers.length}</span>
                </div>

                <div className="flex items-center gap-3 px-3.5 py-2.5">
                  <Calendar className="h-4 w-4 text-gray-400 flex-shrink-0" />
                  <span className="text-[13px] text-gray-500">Created</span>
                  <span className="text-[13px] font-medium text-gray-900 ml-auto">
                    {format(new Date(channel.created_at), "MMM d, yyyy")}
                  </span>
                </div>

                {creator && (
                  <div className="flex items-center gap-3 px-3.5 py-2.5">
                    <User className="h-4 w-4 text-gray-400 flex-shrink-0" />
                    <span className="text-[13px] text-gray-500">Created by</span>
                    <span className="text-[13px] font-medium text-gray-900 ml-auto">
                      {creator.full_name || creator.email?.split('@')[0]}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="px-5 py-4 space-y-1">
              {/* Add member */}
              {canManage && !isDM && (
                <div className="pb-3 mb-2 border-b border-[#E4E7EB]">
                  <div className="flex items-center gap-2">
                    <Select value={selectedMemberToInvite} onValueChange={setSelectedMemberToInvite}>
                      <SelectTrigger className="flex-1 h-8 text-[13px] border-[#E4E7EB]">
                        <SelectValue placeholder="Add member..." />
                      </SelectTrigger>
                      <SelectContent>
                        {membersNotInChannel.length > 0 ? (
                          membersNotInChannel.map((member) => (
                            <SelectItem key={member.user_id} value={member.user_id}>
                              {member.full_name || member.email?.split('@')[0]}
                            </SelectItem>
                          ))
                        ) : (
                          <div className="px-2 py-4 text-xs text-gray-400 text-center">
                            All team members are in this channel
                          </div>
                        )}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      className="h-8 gap-1.5 text-xs bg-gray-900 text-white hover:bg-gray-800"
                      onClick={handleInviteMember}
                      disabled={!selectedMemberToInvite || inviting || membersNotInChannel.length === 0}
                    >
                      {inviting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
                      Add
                    </Button>
                  </div>
                </div>
              )}

              {/* Member list */}
              {channelMembers.map((member: any) => (
                <MemberItem
                  key={member.id}
                  member={member}
                  userId={userId}
                  isOnline={isOnline}
                  getUserPresence={getUserPresence}
                  canManage={canManage}
                  isDM={isDM}
                  kickingMember={kickingMember}
                  onKick={() => setMemberToKick(member)}
                />
              ))}
            </div>
          )}
        </div>
      </DialogContent>

      <AlertDialog open={!!memberToKick} onOpenChange={(open) => !open && setMemberToKick(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove member from channel?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove{" "}
              <strong>{memberToKick?.full_name || memberToKick?.email?.split('@')[0]}</strong>{" "}
              from this channel? They will no longer be able to see or send messages in this channel.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => memberToKick && handleKickMember(memberToKick.user_id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove Member
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

const MODAL_AVAILABILITY_DAYS = [
  { key: "monday", label: "Mon" },
  { key: "tuesday", label: "Tue" },
  { key: "wednesday", label: "Wed" },
  { key: "thursday", label: "Thu" },
  { key: "friday", label: "Fri" },
  { key: "saturday", label: "Sat" },
  { key: "sunday", label: "Sun" },
];

const MODAL_DEFAULT_AVAILABILITY: Record<string, { enabled: boolean; start: string; end: string }> = {
  monday: { enabled: true, start: "09:00", end: "17:00" },
  tuesday: { enabled: true, start: "09:00", end: "17:00" },
  wednesday: { enabled: true, start: "09:00", end: "17:00" },
  thursday: { enabled: true, start: "09:00", end: "17:00" },
  friday: { enabled: true, start: "09:00", end: "17:00" },
  saturday: { enabled: false, start: "09:00", end: "17:00" },
  sunday: { enabled: false, start: "09:00", end: "17:00" },
};

function modalFormatTime12(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour12 = h % 12 || 12;
  const ampm = h < 12 ? "a" : "p";
  return m === 0 ? `${hour12}${ampm}` : `${hour12}:${String(m).padStart(2, "0")}${ampm}`;
}

function MemberItem({
  member,
  userId,
  isOnline,
  getUserPresence,
  canManage,
  isDM,
  kickingMember,
  onKick,
}: {
  member: any;
  userId: string;
  isOnline: (userId: string) => boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
  canManage: boolean;
  isDM: boolean;
  kickingMember: string | null;
  onKick: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const memberOnline = isOnline(member.user_id);
  const memberPresence = getUserPresence(member.user_id);
  const formatTz = (tz: string) => {
    const parts = tz.split("/");
    return parts[parts.length - 1].replace(/_/g, " ");
  };
  const availability = memberPresence?.availability || MODAL_DEFAULT_AVAILABILITY;

  return (
    <div className="rounded-lg hover:bg-gray-50/80 transition-colors group">
      <div className="flex items-center gap-3 px-2 py-2">
        <div className="relative flex-shrink-0">
          <Avatar className="h-8 w-8">
            <AvatarImage src={undefined} />
            <AvatarFallback className="text-[11px] font-medium bg-gray-100 text-gray-500">
              {getInitials(member.full_name || member.email)}
            </AvatarFallback>
          </Avatar>
          <span className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white ${memberOnline ? "bg-emerald-500" : "bg-gray-300"
            }`} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-[13px] font-medium text-gray-900 truncate">
              {member.full_name || member.email?.split('@')[0] || "Unknown"}
            </p>
            {member.is_owner && (
              <Crown className="h-3 w-3 text-amber-500 flex-shrink-0" />
            )}
            {member.user_id === userId && (
              <span className="text-[11px] font-medium text-gray-400">You</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {member.email && (
              <p className="text-[11px] text-gray-400 truncate">
                {member.email}
              </p>
            )}
            <span className="text-[11px] text-gray-300">&middot;</span>
            <div className="flex items-center gap-1 text-[11px] text-gray-400 flex-shrink-0">
              <Globe className="h-3 w-3" />
              <span>{memberPresence?.timezone ? formatTz(memberPresence.timezone) : "No timezone"}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="h-6 w-6 flex items-center justify-center rounded-md text-gray-300 hover:text-gray-500 transition-colors flex-shrink-0"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>

        {member.role && (
          <span className="h-6 px-2 rounded-md border border-[#E4E7EB] text-[11px] font-medium text-gray-500 flex items-center flex-shrink-0">
            {member.role}
          </span>
        )}

        {canManage && !isDM && member.user_id !== userId && !member.is_owner && (
          <button
            className="h-7 w-7 flex items-center justify-center rounded-md text-gray-400 opacity-0 group-hover:opacity-100 hover:text-red-500 hover:bg-red-50 transition-all flex-shrink-0"
            onClick={onKick}
            disabled={kickingMember === member.user_id}
          >
            {kickingMember === member.user_id ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserMinus className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {expanded && (
        <div className="px-2 pb-2 pl-[52px]">
          <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wide mb-1">Working hours</p>
          <div className="space-y-0.5">
            {MODAL_AVAILABILITY_DAYS.map(({ key, label }) => {
              const day = availability[key];
              const enabled = day?.enabled;
              return (
                <div
                  key={key}
                  className={`flex items-center justify-between text-[11px] ${enabled ? "text-gray-500" : "text-gray-300"
                    }`}
                >
                  <span className="w-7 font-medium">{label}</span>
                  <span>
                    {enabled
                      ? `${modalFormatTime12(day.start)} – ${modalFormatTime12(day.end)}`
                      : "Off"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function getInitials(name?: string): string {
  if (!name) return "?";
  const parts = name.split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}
