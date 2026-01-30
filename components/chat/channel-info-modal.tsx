"use client";

import { useState, useEffect } from "react";
import { ChatChannelWithMembers } from "@/lib/types/chat.types";
import { createClient } from "@/lib/supabase/client";
import { getBackendBase } from "@/lib/chat-api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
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
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Hash, Users, Calendar, User, Crown, Star,
  UserPlus, UserMinus, Pencil, Check, X, Loader2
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

interface ChannelInfoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  channel: ChatChannelWithMembers;
  teamMembers: TeamMember[];
  userId: string;
  isOwner: boolean;
  onChannelUpdated?: () => void | Promise<void>;
}

export function ChannelInfoModal({
  open,
  onOpenChange,
  channel,
  teamMembers,
  userId,
  isOwner,
  onChannelUpdated,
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

  useEffect(() => {
    setEditDescription(channel.description || "");
  }, [channel.description]);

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
      const { error } = await supabase
        .from("chat_channels")
        .update({ name: editName.trim() })
        .eq("id", channel.id);

      if (error) throw error;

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

    if (channel.type === "dm") return;

    setSaving(true);
    try {
      const { getAccessToken } = await import("@/lib/utils/token");
      let accessToken: string | null = getAccessToken();
      if (!accessToken) {
        const session = await supabase.auth.getSession();
        accessToken = session.data.session?.access_token ?? null;
      }
      const base = getBackendBase();
      const url = `${base}/api/projects/${channel.project_id}/chat/channels/${channel.id}`;
      const res = await fetch(url, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          description: editDescription.trim() || null,
        }),
        credentials: "include",
        cache: "no-store",
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = Array.isArray(err?.message) ? err.message[0] : err?.message;
        throw new Error(msg || "Failed to update description");
      }

      const data = await res.json().catch(() => ({}));
      if (data?.channel?.description !== undefined) {
        setEditDescription(data.channel.description ?? "");
      }
      toast({ title: "Description updated" });
      await Promise.resolve(onChannelUpdated?.());
      setIsEditingDescription(false);
    } catch (error) {
      console.error("Error updating description:", error);
      const msg = error instanceof Error ? error.message : "Failed to update description";
      toast({ title: "Error", description: msg, variant: "destructive" });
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

      if (error) throw error;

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

      if (error) throw error;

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
      <DialogContent className="sm:max-w-[500px] bg-[#ffffff]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-md bg-primary/10 flex items-center justify-center">
              {channel.type === 'dm' ? (
                <User className="h-5 w-5 text-primary" />
              ) : (
                <Hash className="h-5 w-5 text-primary" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              {isEditing && !isDM ? (
                <div className="flex items-center gap-2">
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="h-8 text-lg font-semibold"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRename();
                      if (e.key === 'Escape') {
                        setIsEditing(false);
                        setEditName(channel.name || "");
                      }
                    }}
                  />
                  <Button size="icon" variant="ghost" onClick={handleRename} disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => { setIsEditing(false); setEditName(channel.name || ""); }}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-semibold truncate">
                    {channel.name || "Unnamed Channel"}
                  </h2>
                  {canManage && !isDM && (
                    <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setIsEditing(true)}>
                      <Pencil className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              )}
              <p className="text-sm text-muted-foreground">
                {isDM ? 'Direct Message' : 'Channel'}
              </p>
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="flex border-b">
          <button
            onClick={() => setActiveTab("about")}
            className={`flex-1 py-2 text-sm font-medium transition-colors ${activeTab === "about"
                ? "border-b-2 border-primary text-primary"
                : "text-muted-foreground hover:text-foreground"
              }`}
          >
            About
          </button>
          <button
            onClick={() => setActiveTab("members")}
            className={`flex-1 py-2 text-sm font-medium transition-colors ${activeTab === "members"
                ? "border-b-2 border-primary text-primary"
                : "text-muted-foreground hover:text-foreground"
              }`}
          >
            Members ({channelMembers.length})
          </button>
        </div>

        <div className="py-4 max-h-[400px] overflow-y-auto">
          {activeTab === "about" ? (
            <div className="space-y-4">
              {!isDM && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold">Description</h3>
                    {canManage && !isEditingDescription && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6"
                        onClick={() => {
                          setEditDescription(channel.description || "");
                          setIsEditingDescription(true);
                        }}
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                  {isEditingDescription ? (
                    <div className="space-y-2">
                      <Textarea
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Add a description for this channel..."
                        className="min-h-[80px] resize-none"
                        disabled={saving}
                      />
                      <div className="flex gap-2">
                        <Button size="sm" onClick={handleUpdateDescription} disabled={saving}>
                          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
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
                    <p className="text-sm text-muted-foreground">
                      {channel.description || "No description"}
                    </p>
                  )}
                </div>
              )}

              {!isDM && <Separator />}

              <div className="space-y-3">
                <div className="flex items-center gap-3 text-sm">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">Members:</span>
                  <span className="font-medium">{channelMembers.length}</span>
                </div>

                <div className="flex items-center gap-3 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">Created:</span>
                  <span className="font-medium">
                    {format(new Date(channel.created_at), "MMM d, yyyy")}
                  </span>
                </div>

                {creator && (
                  <div className="flex items-center gap-3 text-sm">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Created by:</span>
                    <span className="font-medium">
                      {creator.full_name || creator.email?.split('@')[0]}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {canManage && !isDM && (
                <div className="pb-2 border-b mb-2">
                  <div className="flex items-center gap-2">
                    <Select value={selectedMemberToInvite} onValueChange={setSelectedMemberToInvite}>
                      <SelectTrigger className="flex-1">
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
                          <div className="px-2 py-4 text-sm text-muted-foreground text-center">
                            All team members are already in this channel
                          </div>
                        )}
                      </SelectContent>
                    </Select>
                    <Button size="sm" onClick={handleInviteMember} disabled={!selectedMemberToInvite || inviting || membersNotInChannel.length === 0}>
                      {inviting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
                    </Button>
                  </div>
                </div>
              )}

              {channelMembers.map((member: any) => (
                <div
                  key={member.id}
                  className="flex items-center gap-3 p-2 rounded-md hover:bg-accent transition-colors group"
                >
                  <Avatar className="h-9 w-9">
                    <AvatarImage src={undefined} />
                    <AvatarFallback className="text-xs">
                      {getInitials(member.full_name || member.email)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium truncate">
                        {member.full_name || member.email?.split('@')[0] || "Unknown"}
                      </p>
                      {member.is_owner && (
                        <Crown className="h-3 w-3 text-yellow-500" />
                      )}
                      {member.user_id === userId && (
                        <Badge variant="secondary" className="text-xs">You</Badge>
                      )}
                    </div>
                    {member.email && (
                      <p className="text-xs text-muted-foreground truncate">
                        {member.email}
                      </p>
                    )}
                  </div>

                  {member.role && (
                    <Badge variant="outline" className="text-xs">
                      {member.role}
                    </Badge>
                  )}

                  {canManage && !isDM && member.user_id !== userId && !member.is_owner && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => setMemberToKick(member)}
                      disabled={kickingMember === member.user_id}
                    >
                      {kickingMember === member.user_id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <UserMinus className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                </div>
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

function getInitials(name?: string): string {
  if (!name) return "?";
  const parts = name.split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}
