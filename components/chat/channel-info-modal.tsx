"use client";

import { useState, useEffect } from "react";
import {
  ChannelCategory,
  ChatChannelWithMembers,
} from "@/lib/types/chat.types";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { SimpleTooltip } from "@/components/ui/tooltip";
import {
  Hash, Users, Calendar, User, Crown,
  UserPlus, UserMinus, Pencil, Check, X, Loader2, Globe, ChevronDown,
  Lock, MoreHorizontal, Info,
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
import {
  CHANNEL_PERMISSION_META,
  ChannelPermissionKey,
  ChannelMemberPermissions,
  ChannelMemberPermissionRow,
} from "@/lib/permissions/chat-channel-permissions";
import { useChannelPermissions } from "@/hooks/use-channel-permissions";
import { cn } from "@/lib/utils";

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

interface ChannelInfoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  channel: ChatChannelWithMembers;
  teamMembers: TeamMember[];
  userId: string;
  isOwner: boolean;
  projectId: string;
  onChannelUpdated?: () => void;
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
  globalCan?: (key: string) => boolean;
  initialTab?: "about" | "members" | "permissions";
}

export function ChannelInfoModal({
  open,
  onOpenChange,
  channel,
  teamMembers,
  userId,
  isOwner,
  projectId,
  onChannelUpdated,
  isOnline = () => false,
  getUserPresence = () => undefined,
  globalCan = () => true,
  initialTab,
}: ChannelInfoModalProps) {
  const [activeTab, setActiveTab] = useState<"about" | "members" | "permissions">(initialTab || "about");

  // Sync initialTab when modal opens
  useEffect(() => {
    if (open && initialTab) setActiveTab(initialTab);
  }, [open, initialTab]);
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
  const [profileAvatars, setProfileAvatars] = useState<Record<string, string>>({});
  const [sidebarCategories, setSidebarCategories] = useState<ChannelCategory[]>([]);
  const [categoryMoveSaving, setCategoryMoveSaving] = useState(false);
  const supabase = createClient();
  const { toast } = useToast();

  const isDM = channel.type === 'dm';
  const canManage = isOwner || channel.created_by === userId;

  // For direct messages, derive a human-friendly name for the other participant
  const dmOtherMember = isDM
    ? channel.members?.find((m: any) => m.user_id !== userId)
    : null;
  const dmOtherTeamMember = dmOtherMember
    ? teamMembers.find((tm) => tm.user_id === dmOtherMember.user_id)
    : undefined;
  const dmDisplayName = isDM
    ? dmOtherTeamMember?.full_name ||
    dmOtherTeamMember?.email?.split("@")[0] ||
    "Direct Message"
    : null;

  // Title used in the modal header and accessible descriptions
  const modalTitle =
    isDM ? dmDisplayName || "Direct Message" : channel.name || "Unnamed Channel";

  const {
    memberOverrides,
    channelDefaults,
    loading: permissionsLoading,
    refetch: refetchPermissions,
    updateMemberPermission,
    updateMemberPermissions,
    updateChannelDefaults,
  } = useChannelPermissions({
    channelId: channel.id,
    projectId,
    userId,
    isOwner,
    globalCan: (key: ChannelPermissionKey) => globalCan(key),
  });

  useEffect(() => {
    setLocalMemberIds(channel.members?.map((m: any) => m.user_id) || []);
  }, [channel.members]);

  useEffect(() => {
    if (!open || isDM || !isOwner) return;
    (async () => {
      try {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/categories`
        );
        if (res.ok) {
          const j = (await res.json()) as { categories?: ChannelCategory[] };
          setSidebarCategories(
            [...(j.categories || [])].sort((a, b) => a.position - b.position)
          );
        }
      } catch {
        setSidebarCategories([]);
      }
    })();
  }, [open, isDM, isOwner, projectId]);

  // Fetch avatar URLs from profiles table for members missing avatars
  useEffect(() => {
    if (!open) return;
    const memberIds = channel.members?.map((m: any) => m.user_id) || [];
    const missingIds = memberIds.filter(id => {
      const tm = teamMembers.find(t => t.user_id === id);
      return !tm?.avatar_url;
    });
    if (missingIds.length === 0) return;

    (async () => {
      for (const table of ["profiles", "users"]) {
        try {
          const { data } = await supabase
            .from(table)
            .select("id, avatar_url")
            .in("id", missingIds);
          if (data && data.length > 0) {
            const avatars: Record<string, string> = {};
            data.forEach((row: any) => {
              if (row.avatar_url) avatars[row.id] = row.avatar_url;
            });
            if (Object.keys(avatars).length > 0) setProfileAvatars(avatars);
            return;
          }
        } catch {
          // Table may not exist
        }
      }
    })();
  }, [open, channel.members, teamMembers, supabase]);

  // Sync edit state from channel when prop updates (e.g. after parent refetches).
  // Do not include isEditingDescription in deps: when we save, we set it to false
  // and the effect would overwrite editDescription with stale channel.description.
  useEffect(() => {
    if (!isEditing) setEditName(channel.name || "");
    if (!isEditingDescription) setEditDescription(channel.description || "");
  }, [channel.id, channel.name, channel.description, isEditing]);

  const channelMembers = localMemberIds.map(memberId => {
    const channelMember = channel.members?.find((m: any) => m.user_id === memberId) as any;
    const teamMember = teamMembers.find(tm => tm.user_id === memberId);
    return {
      id: channelMember?.id || memberId,
      user_id: memberId,
      full_name: teamMember?.full_name || channelMember?.user_name || undefined,
      email: teamMember?.email || channelMember?.user_email || undefined,
      avatar_url: teamMember?.avatar_url || profileAvatars[memberId] || channelMember?.avatar_url || channelMember?.user_avatar_url || undefined,
      role: teamMember?.role || undefined,
      is_owner: teamMember?.is_owner || false,
    };
  });

  // For DMs, derive the other person (from channelMembers) for JSX
  const dmOtherMemberInfo = isDM
    ? channelMembers.find(m => m.user_id !== userId) || channelMembers[0]
    : null;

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

  const handleSidebarCategoryChange = async (value: string) => {
    const category_id = value === "__uncat" ? null : value;
    if (
      (category_id === null && !channel.category_id) ||
      category_id === channel.category_id
    ) {
      return;
    }
    setCategoryMoveSaving(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/chat/channels/${channel.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ category_id }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update category");
      }
      toast({ title: "Category updated" });
      onChannelUpdated?.();
    } catch (e) {
      toast({
        title: "Error",
        description:
          e instanceof Error ? e.message : "Failed to update category",
        variant: "destructive",
      });
    } finally {
      setCategoryMoveSaving(false);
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
        .upsert(
          {
            channel_id: channel.id,
            user_id: selectedMemberToInvite,
            joined_at: new Date().toISOString(),
          },
          { onConflict: "channel_id,user_id" }
        );

      if (error) {
        const errMsg = error.message || "";

        // Table missing / migrations not applied
        if (errMsg.includes("does not exist") || error.code === "42P01") {
          toast({
            title: "Feature unavailable",
            description: "Chat tables not yet set up",
            variant: "destructive",
          });
          return;
        }

        // Already a member (unique constraint / conflict)
        if (
          error.code === "23505" || // unique_violation
          error.code === "PGRST116" || // PostgREST conflict
          /duplicate key value/.test(errMsg)
        ) {
          const invitedMember = teamMembers.find(tm => tm.user_id === selectedMemberToInvite);
          toast({
            title: "Already a member",
            description: `${invitedMember?.full_name || invitedMember?.email?.split("@")[0] || "This user"
              } is already in this channel.`,
          });

          // Ensure local state reflects membership so the UI is consistent
          setLocalMemberIds(prev =>
            prev.includes(selectedMemberToInvite) ? prev : [...prev, selectedMemberToInvite]
          );
          setSelectedMemberToInvite("");
          onChannelUpdated?.();
          refetchPermissions();
          return;
        }

        // Row-level security / permissions issue
        if (
          error.code === "42501" ||
          /row-level security policy/.test(errMsg) ||
          /violates row-level security/.test(errMsg)
        ) {
          toast({
            title: "Cannot add member",
            description:
              "Your database permissions don’t allow adding members to this channel. Make sure the channel creator or project owner is a member and RLS policies are applied.",
            variant: "destructive",
          });
          return;
        }

        // Any other error: show a generic message, but don't bubble up to the outer
        // catch (which would show "Failed to add member" again).
        console.error("Unexpected error inviting member:", error);
        toast({
          title: "Error",
          description: "Something went wrong while adding this member.",
          variant: "destructive",
        });
        return;
      }

      // Auto-provision default permissions for new member
      if (channelDefaults && Object.keys(channelDefaults).length > 0) {
        try {
          await supabase
            .from("channel_member_permissions")
            .upsert({
              channel_id: channel.id,
              user_id: selectedMemberToInvite,
              permissions: channelDefaults,
            }, { onConflict: 'channel_id,user_id' });
        } catch {
          // Non-critical — permission table may not exist yet
        }
      }

      // Auto-provision default permissions for new member
      if (channelDefaults && Object.keys(channelDefaults).length > 0) {
        try {
          await supabase
            .from("channel_member_permissions")
            .upsert({
              channel_id: channel.id,
              user_id: selectedMemberToInvite,
              permissions: channelDefaults,
            }, { onConflict: 'channel_id,user_id' });
        } catch {
          // Non-critical — permission table may not exist yet
        }
      }

      setLocalMemberIds(prev => [...prev, selectedMemberToInvite]);

      const invitedMember = teamMembers.find(tm => tm.user_id === selectedMemberToInvite);
      toast({
        title: "Member added",
        description: `${invitedMember?.full_name || invitedMember?.email} has been added to the channel`
      });
      setSelectedMemberToInvite("");
      onChannelUpdated?.();
      refetchPermissions();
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
          {isDM
            ? `Profile, availability, and details for ${modalTitle}`
            : `Channel details and members for ${modalTitle}`}
        </DialogDescription>
        <DialogTitle className="sr-only">
          {isDM ? `${modalTitle} profile` : modalTitle}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {isDM ? "View member profile and working hours." : "View and manage channel settings."}
        </DialogDescription>

        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E4E7EB]">
          <div className="flex items-center gap-3.5">
            {isDM ? (
              <Avatar className="h-10 w-10 rounded-xl bg-gray-100 flex-shrink-0 overflow-hidden">
                <AvatarImage src={dmOtherTeamMember?.avatar_url || undefined} />
                <AvatarFallback className="text-[13px] font-medium bg-gray-100 text-gray-500">
                  {getInitials(dmOtherTeamMember?.full_name || dmOtherTeamMember?.email)}
                </AvatarFallback>
              </Avatar>
            ) : (
              <div className="h-10 w-10 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
                <Hash className="h-[18px] w-[18px] text-gray-500" />
              </div>
            )}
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
                    {modalTitle}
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

        {isDM ? (
          /* DM: compact profile with timezone & availability */
          dmOtherMemberInfo && (() => {
            const presence = getUserPresence(dmOtherMemberInfo.user_id);
            const availability = presence?.availability || MODAL_DEFAULT_AVAILABILITY;
            const formatTz = (tz: string) => {
              const parts = tz.split("/");
              return parts[parts.length - 1].replace(/_/g, " ");
            };
            return (
              <div className="px-5 py-3 space-y-3">
                <div className="flex items-center gap-3">
                  {dmOtherMemberInfo.email && (
                    <p className="text-[13px] text-gray-400 truncate">{dmOtherMemberInfo.email}</p>
                  )}
                  {dmOtherMemberInfo.role && (
                    <span className="ml-auto h-6 px-2 rounded-md border border-[#E4E7EB] text-[11px] font-medium text-gray-500 flex items-center shrink-0">
                      {dmOtherMemberInfo.role}
                    </span>
                  )}
                </div>

                {/* Timezone */}
                {presence?.timezone && (
                  <div className="flex items-center gap-1.5 text-[12px] text-gray-400">
                    <Globe className="h-3.5 w-3.5" />
                    <span>{formatTz(presence.timezone)}</span>
                  </div>
                )}

                {/* Working hours */}
                <div>
                  <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wide mb-1.5">Working hours</p>
                  <div className="space-y-0.5">
                    {MODAL_AVAILABILITY_DAYS.map(({ key, label }) => {
                      const day = availability[key];
                      const enabled = day?.enabled;
                      return (
                        <div
                          key={key}
                          className={`flex items-center justify-between text-[11px] ${enabled ? "text-gray-500" : "text-gray-300"}`}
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
              </div>
            );
          })()
        ) : (
          <>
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
                className={`py-2.5 text-[13px] font-medium transition-colors border-b-2 -mb-px mr-6 ${activeTab === "members"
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
              {canManage && (
                <button
                  onClick={() => setActiveTab("permissions")}
                  className={`py-2.5 text-[13px] font-medium transition-colors border-b-2 -mb-px ${activeTab === "permissions"
                    ? "border-gray-900 text-gray-900"
                    : "border-transparent text-gray-400 hover:text-gray-600"
                    }`}
                >
                  Permissions
                </button>
              )}
            </div>

            {/* Body */}
            <div className="max-h-[380px] overflow-y-auto">
              {activeTab === "permissions" && canManage ? (
                <ChannelPermissionsTab
                  channelMembers={channelMembers}
                  memberOverrides={memberOverrides}
                  channelDefaults={channelDefaults}
                  loading={permissionsLoading}
                  globalCan={(key: ChannelPermissionKey) => globalCan(key)}
                  updateMemberPermission={updateMemberPermission}
                  updateMemberPermissions={updateMemberPermissions}
                />
              ) : activeTab === "about" ? (
                <div className="px-5 py-4 space-y-4">
                  {/* Description */}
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

                  {!isDM && isOwner && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">
                        Sidebar category
                      </p>
                      <Select
                        value={channel.category_id ?? "__uncat"}
                        onValueChange={handleSidebarCategoryChange}
                        disabled={categoryMoveSaving}
                      >
                        <SelectTrigger className="h-9 text-[13px] border-[#E4E7EB]">
                          <SelectValue placeholder="No category" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__uncat">No category</SelectItem>
                          {sidebarCategories.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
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
                  {canManage && (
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
          </>
        )}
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

/* ─── Permissions Tab ─────────────────────────────────────────── */

interface ChannelPermissionsTabProps {
  channelMembers: Array<{
    id: string;
    user_id: string;
    full_name?: string;
    email?: string;
    avatar_url?: string | null;
    role?: string;
    is_owner?: boolean;
  }>;
  memberOverrides: ChannelMemberPermissionRow[];
  channelDefaults: ChannelMemberPermissions | null;
  loading: boolean;
  globalCan: (key: ChannelPermissionKey) => boolean;
  updateMemberPermission: (userId: string, key: ChannelPermissionKey, value: boolean) => Promise<void>;
  updateMemberPermissions: (userId: string, permissions: ChannelMemberPermissions) => Promise<void>;
}

function ChannelPermissionsTab({
  channelMembers,
  memberOverrides,
  channelDefaults,
  loading,
  globalCan,
  updateMemberPermission,
  updateMemberPermissions,
}: ChannelPermissionsTabProps) {
  if (loading) {
    return (
      <div className="px-5 py-8 flex items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <MembersPermissionsSubTab
      channelMembers={channelMembers}
      memberOverrides={memberOverrides}
      channelDefaults={channelDefaults}
      globalCan={globalCan}
      updateMemberPermission={updateMemberPermission}
      updateMemberPermissions={updateMemberPermissions}
    />
  );
}

/* ─── Members Sub-Tab ─────────────────────────────────────────── */

function MembersPermissionsSubTab({
  channelMembers,
  memberOverrides,
  channelDefaults,
  globalCan,
  updateMemberPermission,
  updateMemberPermissions,
}: {
  channelMembers: Array<{
    id: string;
    user_id: string;
    full_name?: string;
    email?: string;
    avatar_url?: string | null;
    role?: string;
    is_owner?: boolean;
  }>;
  memberOverrides: ChannelMemberPermissionRow[];
  channelDefaults: ChannelMemberPermissions | null;
  globalCan: (key: ChannelPermissionKey) => boolean;
  updateMemberPermission: (userId: string, key: ChannelPermissionKey, value: boolean) => Promise<void>;
  updateMemberPermissions: (userId: string, permissions: ChannelMemberPermissions) => Promise<void>;
}) {
  const { toast } = useToast();
  const [pendingByUser, setPendingByUser] = useState<Record<string, ChannelMemberPermissions>>({});
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  // Default to first non-owner member, or first member
  const firstNonOwner = channelMembers.find(m => !m.is_owner);
  const [selectedUserId, setSelectedUserId] = useState<string>(
    firstNonOwner?.user_id || channelMembers[0]?.user_id || ""
  );

  const selectedMember = channelMembers.find(m => m.user_id === selectedUserId);
  const isMemberOwner = selectedMember?.is_owner;
  const memberRow = memberOverrides.find(o => o.user_id === selectedUserId);

  // Reset pending edits when the members or overrides change
  useEffect(() => {
    setPendingByUser({});
  }, [channelMembers, memberOverrides, channelDefaults]);

  const getWorkingPermissions = (userId: string): ChannelMemberPermissions => {
    const base = memberOverrides.find(o => o.user_id === userId)?.permissions || {};
    const pending = pendingByUser[userId];
    return pending ? { ...base, ...pending } : { ...base };
  };

  const arePermissionsEqual = (
    a: ChannelMemberPermissions,
    b: ChannelMemberPermissions
  ): boolean => {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      if ((a as any)[key] !== (b as any)[key]) return false;
    }
    return true;
  };

  const workingPermsForSelected = selectedUserId
    ? getWorkingPermissions(selectedUserId)
    : {};

  const originalPermsForSelected = memberRow?.permissions || {};
  const isDirtyForSelected =
    !!selectedUserId &&
    !arePermissionsEqual(workingPermsForSelected, originalPermsForSelected);

  const handleSaveForSelected = async () => {
    if (!selectedUserId || !isDirtyForSelected) return;
    const pending = workingPermsForSelected;
    setSavingUserId(selectedUserId);
    try {
      await updateMemberPermissions(selectedUserId, pending);
      setPendingByUser(prev => {
        const next = { ...prev };
        delete next[selectedUserId];
        return next;
      });
      toast({
        title: "Permissions saved",
        description: "Channel permissions have been updated.",
      });
    } finally {
      setSavingUserId(current => (current === selectedUserId ? null : current));
    }
  };

  return (
    <div>
      {/* Horizontal member selector */}
      <div className="px-5 py-2.5 border-b border-[#E4E7EB]">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-thin pb-1">
          {channelMembers.map((member) => {
            const isSelected = member.user_id === selectedUserId;
            const isOwner = member.is_owner;
            const displayName = getMemberDisplayPill(member);

            return (
              <button
                key={member.user_id}
                type="button"
                onClick={() => setSelectedUserId(member.user_id)}
                className={cn(
                  "flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap flex-shrink-0",
                  isSelected
                    ? "bg-gray-900 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                )}
              >
                <Avatar className="h-4 w-4 flex-shrink-0">
                  <AvatarImage src={member.avatar_url || undefined} />
                  <AvatarFallback
                    className={cn(
                      "text-[7px] font-semibold leading-none",
                      isSelected ? "bg-gray-700 text-gray-300" : "bg-gray-200 text-gray-500"
                    )}
                  >
                    {getInitials(getMemberName(member))}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate max-w-[80px]">
                  {displayName}
                </span>
                {isOwner && (
                  <Crown className={cn("h-2.5 w-2.5 flex-shrink-0", isSelected ? "text-amber-300" : "text-amber-500")} />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Permission list for selected member */}
      <div className="px-5 py-2">
        {isMemberOwner ? (
          <div className="flex items-center gap-2.5 py-3 px-3 rounded-lg bg-emerald-50/60">
            <Lock className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0" />
            <div>
              <p className="text-[12px] font-medium text-emerald-800">Full access</p>
              <p className="text-[10px] text-emerald-600/70">Owners always have all permissions.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {CHANNEL_PERMISSION_GROUPS.map((group) => {
              const memberPerms = workingPermsForSelected;
              const allChecked = group.keys.every((key) => {
                const hasExplicit = key in memberPerms;
                return hasExplicit ? !!memberPerms[key] : (channelDefaults?.[key] ?? globalCan(key));
              });
              const noneChecked = group.keys.every((key) => {
                const hasExplicit = key in memberPerms;
                const currentValue = hasExplicit ? !!memberPerms[key] : (channelDefaults?.[key] ?? globalCan(key));
                return !currentValue;
              });

              return (
                <div key={group.label}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                      {group.label}
                    </span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          setPendingByUser(prev => {
                            const base = getWorkingPermissions(selectedUserId);
                            const updates: ChannelMemberPermissions = { ...base };
                            for (const key of group.keys) {
                              updates[key] = true;
                            }
                            return { ...prev, [selectedUserId]: updates };
                          });
                        }}
                        className={cn(
                          "hover:underline font-medium",
                          allChecked ? "text-gray-300" : "text-gray-900"
                        )}
                        disabled={allChecked}
                      >
                        Select all
                      </button>
                      <span className="text-gray-200">|</span>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingByUser(prev => {
                            const base = getWorkingPermissions(selectedUserId);
                            const updates: ChannelMemberPermissions = { ...base };
                            for (const key of group.keys) {
                              updates[key] = false;
                            }
                            return { ...prev, [selectedUserId]: updates };
                          });
                        }}
                        className={cn(
                          "hover:underline",
                          noneChecked ? "text-gray-300" : "text-gray-400 hover:text-gray-600"
                        )}
                        disabled={noneChecked}
                      >
                        Deselect all
                      </button>
                    </div>
                  </div>

                  <div className="rounded-lg border border-gray-100 overflow-hidden bg-gray-50/30">
                    <div className="grid grid-cols-2">
                      {group.keys.map((key, idx) => {
                        const meta = CHANNEL_PERMISSION_META[key];
                        const hasExplicit = key in memberPerms;
                        const currentValue = hasExplicit
                          ? !!memberPerms[key]
                          : (channelDefaults?.[key] ?? globalCan(key));
                        const total = group.keys.length;
                        const isLastRow = (total % 2 === 0)
                          ? idx >= total - 2
                          : idx >= total - 1;

                        return (
                          <label
                            key={key}
                            className={cn(
                              "flex items-center gap-2.5 px-3 py-[9px] cursor-pointer transition-colors",
                              !isLastRow && "border-b border-gray-100",
                              idx % 2 === 0 && "border-r border-gray-100",
                              "hover:bg-gray-50",
                            )}
                          >
                            <Checkbox
                              checked={currentValue}
                              onCheckedChange={(checked) => {
                                setPendingByUser(prev => {
                                  const base = getWorkingPermissions(selectedUserId);
                                  const updates: ChannelMemberPermissions = {
                                    ...base,
                                    [key]: checked === true,
                                  };
                                  return { ...prev, [selectedUserId]: updates };
                                });
                              }}
                              className="h-3.5 w-3.5 shrink-0"
                            />
                            <span className={cn(
                              "text-[12px] leading-tight flex-1",
                              currentValue ? "text-gray-900" : "text-gray-400"
                            )}>
                              {meta.label}
                            </span>
                            {hasExplicit && (
                              <span className="h-1.5 w-1.5 rounded-full bg-blue-400 shrink-0" />
                            )}
                            {meta.description && (
                              <SimpleTooltip content={meta.description} side="top" delayDuration={300}>
                                <span className="shrink-0 ml-auto" onClick={(e) => e.preventDefault()}>
                                  <Info className="h-3 w-3 text-gray-300 hover:text-gray-500 transition-colors" />
                                </span>
                              </SimpleTooltip>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex justify-end pt-2">
              <Button
                size="sm"
                className="h-8 px-3 rounded-lg bg-black text-white hover:bg-black/90 disabled:bg-black/40 disabled:text-white/70"
                disabled={!isDirtyForSelected || savingUserId === selectedUserId}
                onClick={handleSaveForSelected}
              >
                {savingUserId === selectedUserId && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                )}
                Save Changes
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Member Item (for Members tab) ───────────────────────────── */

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
  const ampm = h < 12 ? "am" : "pm";
  return m === 0 ? `${hour12}${ampm}` : `${hour12}:${String(m).padStart(2, "0")}${ampm}`;
}

/** Format a member name as "FirstName L." for disambiguation in pills */
function getMemberDisplayPill(member: { full_name?: string | null; email?: string | null; user_id: string }): string {
  const name = getMemberName(member);
  const parts = name.trim().split(" ");
  if (parts.length >= 2) {
    return `${parts[0]} ${parts[1][0]}.`;
  }
  return parts[0];
}

const CHANNEL_PERMISSION_GROUPS: { label: string; keys: ChannelPermissionKey[] }[] = [
  {
    label: "Messages",
    keys: [
      "chat_send_messages",
      "chat_send_attachments",
      "chat_start_threads",
      "chat_delete_own_messages",
      "chat_delete_any_message",
      "chat_mention_everyone",
    ],
  },
  {
    label: "Channel Management",
    keys: ["chat_pin_messages", "chat_manage_channels"],
  },
];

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
      <div
        className="flex items-center gap-3 px-2 py-2 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="relative flex-shrink-0">
          <Avatar className="h-8 w-8">
            <AvatarImage src={member.avatar_url || undefined} />
            <AvatarFallback className="text-[11px] font-medium bg-gray-100 text-gray-500">
              {getInitials(member.full_name || member.email)}
            </AvatarFallback>
          </Avatar>
          <span className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${memberOnline ? "bg-emerald-500" : "bg-gray-300"
            }`} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-[13px] font-medium text-gray-900 truncate">
              {getMemberName(member)}
            </p>
            {member.is_owner && (
              <Crown className="h-3 w-3 text-amber-500 flex-shrink-0" />
            )}
            {member.user_id === userId && (
              <span className="text-[11px] font-medium text-gray-400">You</span>
            )}
          </div>
          {member.email && (
            <p className="text-[11px] text-gray-400 truncate">
              {member.email}
            </p>
          )}
        </div>

        {member.role && (
          <span className="h-6 px-2 rounded-md border border-[#E4E7EB] text-[11px] font-medium text-gray-500 flex items-center flex-shrink-0">
            {member.role}
          </span>
        )}

        {canManage && !isDM && member.user_id !== userId && !member.is_owner && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="h-7 w-7 flex items-center justify-center rounded-md text-gray-400 opacity-0 group-hover:opacity-100 hover:text-gray-600 hover:bg-gray-100 transition-all flex-shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                {kickingMember === member.user_id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <MoreHorizontal className="h-3.5 w-3.5" />
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[180px]">
              <DropdownMenuItem
                className="text-red-600 focus:text-red-600 focus:bg-red-50 gap-2 text-[13px]"
                onClick={(e) => {
                  e.stopPropagation();
                  onKick();
                }}
                disabled={kickingMember === member.user_id}
              >
                <UserMinus className="h-3.5 w-3.5" />
                Remove from channel
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {expanded && (
        <div className="px-2 pb-2 pl-[52px]">
          {memberPresence?.timezone && (
            <div className="flex items-center gap-1.5 text-[11px] text-gray-400 mb-2">
              <Globe className="h-3 w-3" />
              <span>{formatTz(memberPresence.timezone)}</span>
            </div>
          )}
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

/** Derive a display name from whatever data is available */
function getMemberName(member: { full_name?: string | null; email?: string | null; user_id: string }): string {
  if (member.full_name) return member.full_name;
  if (member.email) return member.email.split('@')[0];
  // Last resort: show truncated user_id
  return `User ${member.user_id.slice(0, 6)}`;
}

function getInitials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}
