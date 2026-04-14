"use client";

import { useState, useEffect, useCallback } from "react";

import { apiFetch } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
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
import { UserPlus, Loader2, Save, Users, UserCheck, User } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  PermissionEditor,
  DEFAULT_CHANNEL_PERMS,
} from "@/components/permissions";
import type { DmAccessMode, BoardAccessMode } from "@/components/permissions";
import { normalizeChannelPermissions } from "@/lib/permissions/chat-channel-permissions";
import { createClient } from "@/lib/supabase/client";
import {
  PermissionKey,
  Permissions,
  getDefaultPermissions,
  fromDbPermissions,
  toDbPermissions,
} from "@/lib/permissions";
import { PLAN_LIMITS } from "@/lib/pricing";
import { useSubscription } from "@/hooks/use-subscription";
import posthog from "posthog-js";

interface TemplateData {
  role: string;
  role_tier: 'member' | 'guest';
  permissions: any;
}

export const FREE_WORKSPACE_SEAT_LIMIT = 5;

interface InviteMemberDialogProps {
  projectId: string;
  projectName?: string;
  onInviteSent: (invitation?: any) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** When true, invitations are disabled because the workspace seat limit is reached. */
  maxSeatsReached?: boolean;
  /** The numeric seat limit to reference in messages (defaults to FREE_WORKSPACE_SEAT_LIMIT). */
  maxSeats?: number;
  /** When true, the last remaining seat is reserved by a pending invitation. */
  seatReservedByPendingInvite?: boolean;
}

export function InviteMemberDialog({
  projectId,
  projectName,
  onInviteSent,
  open: controlledOpen,
  onOpenChange,
  maxSeatsReached = false,
  maxSeats,
  seatReservedByPendingInvite = false,
}: InviteMemberDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;

  const [email, setEmail] = useState("");
  const [templates, setTemplates] = useState<TemplateData[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [userType, setUserType] = useState<'member' | 'guest'>('member');
  const [permissions, setPermissions] = useState<Partial<Permissions>>(() =>
    getDefaultPermissions('member')
  );
  const [channels, setChannels] = useState<{ id: string; name: string; type: string }[]>([]);
  const [channelPermissions, setChannelPermissions] = useState<Record<string, Record<string, boolean>>>({});
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  // Guest drive & DM state
  const [driveItems, setDriveItems] = useState<{ id: string; name: string; type: "file" | "folder" | "doc"; mime_type?: string; parent_id?: string | null }[]>([]);
  const [guestFileIds, setGuestFileIds] = useState<Set<string>>(new Set());
  const [dmAccessMode, setDmAccessMode] = useState<DmAccessMode>("none");
  const [dmAllowedMemberIds, setDmAllowedMemberIds] = useState<Set<string>>(new Set());
  const [teamMembersForDm, setTeamMembersForDm] = useState<{ id: string; name: string; email: string; avatar_url?: string }[]>([]);
  // Guest board access state
  const [boardAccessMode, setBoardAccessMode] = useState<BoardAccessMode>("assigned");
  const [boardLabels, setBoardLabels] = useState<{ id: string; name: string; color: string }[]>([]);
  const [guestLabelIds, setGuestLabelIds] = useState<Set<string>>(new Set());
  const { toast } = useToast();
  const supabase = createClient();

  const { isSubscribed } = useSubscription();
  const isPro = isSubscribed === true;
  const seatLimit = isPro ? Infinity : (maxSeats ?? FREE_WORKSPACE_SEAT_LIMIT);

  const getAuthHeaders = useCallback(async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      let currentSession = session;

      if (
        currentSession?.expires_at &&
        currentSession.expires_at <= Math.floor(Date.now() / 1000) + 60
      ) {
        const { data, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError) {
          console.error("Error refreshing session:", refreshError);
        } else {
          currentSession = data.session ?? currentSession;
        }
      }

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (currentSession?.access_token) {
        headers.Authorization = `Bearer ${currentSession.access_token}`;
      } else if (error) {
        console.error("Error getting session:", error);
      }
      return headers;
    } catch (error) {
      console.error("Error in getAuthHeaders:", error);
      return { "Content-Type": "application/json" };
    }
  }, [supabase]);

  const loadTemplates = useCallback(async () => {
    setLoadingTemplates(true);
    try {
      // Use same-origin fetch so we hit the Next.js API (same as Permission Templates dialog).
      // apiFetch targets the backend URL and may return a different/empty list.
      const headers = await getAuthHeaders();
      const response = await fetch(`/api/projects/${projectId}/permissions`, {
        headers: { ...headers, "Content-Type": "application/json" },
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) return;

      const data = await response.json();
      const templateData = (data.roles || [])
        .filter((r: any) => r.role !== "Owner" && r.permissions?.is_template === true)
        .map((r: any) => ({
          role: r.role,
          role_tier: r.permissions?.role_tier || 'member',
          permissions: r.permissions,
        }));
      setTemplates(templateData);
    } catch (error) {
      console.error("Error loading templates:", error);
    } finally {
      setLoadingTemplates(false);
    }
  }, [projectId, getAuthHeaders]);

  const loadChannels = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("chat_channels")
        .select("id, name, type")
        .eq("project_id", projectId)
        .in("type", ["general", "channel"])
        .order("created_at");

      if (error) {
        console.error("Error loading channels:", error);
        return;
      }

      const channelList = data || [];
      setChannels(channelList);
      // Default: all channels enabled with default perms
      const defaultPerms: Record<string, Record<string, boolean>> = {};
      channelList.forEach(ch => { defaultPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
      setChannelPermissions(defaultPerms);
    } catch (error) {
      console.error("Error loading channels:", error);
    }
  }, [supabase, projectId]);

  useEffect(() => {
    if (open && projectId) {
      loadTemplates();
      loadChannels();
    }
  }, [open, projectId, loadTemplates, loadChannels]);

  useEffect(() => {
    setPermissions(getDefaultPermissions(userType));
  }, [userType]);

  const applyTemplate = useCallback((templateRole: string) => {
    setSelectedTemplate(templateRole);
    const template = templates.find(t => t.role === templateRole);
    if (template) {
      setUserType(template.role_tier);
      const newPerms = fromDbPermissions(template.permissions);
      setPermissions(newPerms);

      // Load channel_permissions from template if present (normalize legacy short keys to full chat_* keys)
      if (template.permissions?.channel_permissions) {
        const raw = template.permissions.channel_permissions as Record<string, Record<string, boolean>>;
        const templatePerms = normalizeChannelPermissions(raw);
        const merged: Record<string, Record<string, boolean>> = {};
        channels.forEach(ch => {
          if (templatePerms[ch.id]) {
            merged[ch.id] = { ...DEFAULT_CHANNEL_PERMS, ...templatePerms[ch.id] };
          } else {
            merged[ch.id] = { ...DEFAULT_CHANNEL_PERMS };
          }
        });
        setChannelPermissions(merged);
      }
    }
  }, [templates, channels]);

  const handlePermissionChange = useCallback((key: PermissionKey, value: boolean) => {
    setPermissions(prev => ({ ...prev, [key]: value }));
  }, []);

  const handleBulkPermissionChange = useCallback((updates: Partial<Permissions>) => {
    setPermissions(prev => ({ ...prev, ...updates }));
  }, []);

  const handleChannelToggle = useCallback((channelId: string, enabled: boolean) => {
    setChannelPermissions(prev => {
      if (enabled) {
        return { ...prev, [channelId]: { ...DEFAULT_CHANNEL_PERMS } };
      } else {
        const next = { ...prev };
        delete next[channelId];
        return next;
      }
    });
  }, []);

  const handleChannelPermChange = useCallback((channelId: string, permKey: string, value: boolean) => {
    setChannelPermissions(prev => ({
      ...prev,
      [channelId]: { ...prev[channelId], [permKey]: value },
    }));
  }, []);

  const handleBulkChannelToggle = useCallback((enabled: boolean) => {
    if (enabled) {
      const allPerms: Record<string, Record<string, boolean>> = {};
      channels.forEach(ch => { allPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
      setChannelPermissions(allPerms);
    } else {
      setChannelPermissions({});
    }
  }, [channels]);

  const loadDriveItems = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/projects/${projectId}/drive/files?all_files=true`);
      if (!res.ok) return;
      const data = await res.json();
      setDriveItems((data.files || []).map((f: any) => ({
        id: f.id, name: f.name, type: f.type, mime_type: f.mime_type, parent_id: f.parent_id,
      })));
    } catch (error) {
      console.error("Error loading drive items:", error);
    }
  }, [projectId]);

  const loadTeamMembersForDm = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/projects/${projectId}/team`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      const members = data?.data?.members ?? data?.members ?? [];
      setTeamMembersForDm(Array.isArray(members) ? members.map((m: any) => ({
        id: m.id || m.user_id || "",
        name: m.full_name || "",
        email: m.email || "",
        avatar_url: m.avatar_url,
      })) : []);
    } catch (error) {
      console.error("Error loading team members for DM:", error);
    }
  }, [projectId]);

  const loadBoardLabels = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/projects/${projectId}/labels`, {
        credentials: "include",
        headers,
      });
      if (!res.ok) return;
      const data = await res.json();
      setBoardLabels((data.labels || data || []).map((l: any) => ({
        id: l.id, name: l.name, color: l.color,
      })));
    } catch (error) {
      console.error("Error loading board labels:", error);
    }
  }, [projectId, getAuthHeaders]);

  // Load drive items, team members, and board labels when switching to guest
  useEffect(() => {
    if (userType === 'guest' && open) {
      loadDriveItems();
      loadTeamMembersForDm();
      loadBoardLabels();
    }
  }, [userType, open, loadDriveItems, loadTeamMembersForDm, loadBoardLabels]);

  const handleDriveItemToggle = useCallback((itemId: string, enabled: boolean) => {
    setGuestFileIds(prev => {
      const next = new Set(prev);
      if (enabled) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  }, []);

  const handleBulkDriveToggle = useCallback((enabled: boolean) => {
    if (enabled) setGuestFileIds(new Set(driveItems.map(i => i.id)));
    else setGuestFileIds(new Set());
  }, [driveItems]);

  const handleDmMemberToggle = useCallback((memberId: string, enabled: boolean) => {
    setDmAllowedMemberIds(prev => {
      const next = new Set(prev);
      if (enabled) next.add(memberId);
      else next.delete(memberId);
      return next;
    });
  }, []);

  const handleBoardLabelToggle = useCallback((labelId: string, enabled: boolean) => {
    setGuestLabelIds(prev => {
      const next = new Set(prev);
      if (enabled) next.add(labelId);
      else next.delete(labelId);
      return next;
    });
  }, []);

  const handleSaveAsTemplate = useCallback(async () => {
    if (!templateName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a template name",
        variant: "destructive",
      });
      return;
    }

    setSavingTemplate(true);
    try {
      const dbPermissions = toDbPermissions(permissions, userType);
      const response = await apiFetch(`/api/projects/${projectId}/permissions`, {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          role: templateName,
          role_tier: userType,
          permissions: { ...dbPermissions, channel_permissions: channelPermissions },
        }),
      });

      if (response.ok) {
        toast({
          title: "Template saved!",
          description: `"${templateName}" has been saved.`,
        });
        setSaveAsTemplate(false);
        setTemplateName("");
        loadTemplates();
      } else {
        const data = await response.json();
        toast({
          title: "Error",
          description: data?.error || data?.message || "Failed to save template",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "An error occurred",
        variant: "destructive",
      });
    } finally {
      setSavingTemplate(false);
    }
  }, [templateName, permissions, userType, projectId, toast, loadTemplates]);

  const handleInvite = useCallback(async () => {
    setInlineError(null);
    if (!email) {
      setInlineError("Please enter an email address.");
      return;
    }

    setLoading(true);
    try {
      // Check if email is already a member or has a pending invitation
      const teamRes = await fetch(`/api/projects/${projectId}/team`, {
        headers: await getAuthHeaders(),
      });
      if (teamRes.ok) {
        const teamData = await teamRes.json();
        const existingMembers = teamData.members || teamData?.data?.members || [];
        const existingInvitations = teamData.invitations || teamData?.data?.invitations || [];
        const normalizedEmail = email.trim().toLowerCase();

        const isAlreadyMember = existingMembers.some(
          (m: any) => m.email?.toLowerCase() === normalizedEmail
        );
        if (isAlreadyMember) {
          setInlineError("This person is already a member of this project.");
          setLoading(false);
          return;
        }

        const hasPendingInvite = existingInvitations.some(
          (inv: any) => inv.email?.toLowerCase() === normalizedEmail && inv.status === "pending"
        );
        if (hasPendingInvite) {
          setInlineError("This person already has a pending invitation.");
          setLoading(false);
          return;
        }

        // Enforce free plan seat limit (Pro = unlimited)
        if (userType === 'member' && !isPro) {
          const memberCount = existingMembers.filter(
            (m: any) => m.role_tier !== 'guest'
          ).length;
          if (memberCount >= PLAN_LIMITS.free.seats) {
            toast({
              title: "Seat limit reached",
              description: `Free plan allows ${PLAN_LIMITS.free.seats} workspace seats. Upgrade to Pro for unlimited seats.`,
              variant: "destructive",
            });
            setLoading(false);
            return;
          }
        }
      }

      const dbPermissions = toDbPermissions(permissions, userType);

      // Add guest-specific permissions
      if (userType === 'guest') {
        (dbPermissions as any).channel_permissions = channelPermissions;
        (dbPermissions as any).guest_file_ids = Array.from(guestFileIds).filter(id => driveItems.find(i => i.id === id && i.type !== 'folder'));
        (dbPermissions as any).guest_folder_ids = Array.from(guestFileIds).filter(id => driveItems.find(i => i.id === id && i.type === 'folder'));
        (dbPermissions as any).dm_access_mode = dmAccessMode;
        (dbPermissions as any).dm_allowed_member_ids = dmAccessMode === 'specific' ? Array.from(dmAllowedMemberIds) : [];
        (dbPermissions as any).board_access_mode = boardAccessMode;
        (dbPermissions as any).guest_label_ids = boardAccessMode === 'label' ? Array.from(guestLabelIds) : [];
      } else {
        (dbPermissions as any).channel_permissions = channelPermissions;
      }

      const response = await apiFetch(`/api/projects/${projectId}/team/invite`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({
          email,
          user_type: userType,
          permissions: { ...dbPermissions, channel_permissions: channelPermissions },
        }),
      });

      const data = await response.json();

      if (response.ok) {
        const inviteLink = `${window.location.origin}/invite/${data.invitation.token}`;

        posthog.capture("member_invited", {
          role_type: userType,
          project_id: projectId,
        });

        try {
          await navigator.clipboard.writeText(inviteLink);
          toast({
            title: "Invitation sent!",
            description: `Invitation email sent and link copied to clipboard`,
            duration: 5000,
          });
        } catch (clipboardError) {
          toast({
            title: "Invitation sent!",
            description: `Invitation email sent to ${email}`,
            duration: 5000,
          });
        }

        setEmail("");
        setUserType('member');
        setPermissions(getDefaultPermissions('member'));
        setSelectedTemplate("");
        setSaveAsTemplate(false);
        setTemplateName("");
        // Reset channel permissions to all enabled with defaults
        const resetPerms: Record<string, Record<string, boolean>> = {};
        channels.forEach(ch => { resetPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
        setChannelPermissions(resetPerms);
        setGuestFileIds(new Set());
        setDmAccessMode("none");
        setDmAllowedMemberIds(new Set());
        setBoardAccessMode("assigned");
        setGuestLabelIds(new Set());
        setOpen(false);
        onInviteSent(data.invitation);
      } else {
        toast({
          title: "Error",
          description: data?.error || data?.message || "Failed to send invitation",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "An error occurred",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [email, permissions, userType, projectId, toast, setOpen, onInviteSent]);

  const defaultPermsForType = getDefaultPermissions(userType);
  const hasUnsavedChanges =
    email.trim() !== "" ||
    selectedTemplate !== "" ||
    saveAsTemplate ||
    templateName.trim() !== "" ||
    userType !== 'member' ||
    JSON.stringify(permissions) !== JSON.stringify(defaultPermsForType) ||
    Object.keys(channelPermissions).length !== channels.length ||
    Object.values(channelPermissions).some(
      cp => JSON.stringify(cp) !== JSON.stringify(DEFAULT_CHANNEL_PERMS)
    );

  function handleCloseDialog() {
    if (hasUnsavedChanges) {
      setShowUnsavedWarning(true);
    } else {
      setOpen(false);
    }
  }

  function handleDiscardChanges() {
    setShowUnsavedWarning(false);
    setInlineError(null);
    setEmail("");
    setUserType('member');
    setPermissions(getDefaultPermissions('member'));
    setSelectedTemplate("");
    setSaveAsTemplate(false);
    setTemplateName("");
    const resetPerms: Record<string, Record<string, boolean>> = {};
    channels.forEach(ch => { resetPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
    setChannelPermissions(resetPerms);
    setGuestFileIds(new Set());
    setDmAccessMode("none");
    setDmAllowedMemberIds(new Set());
    setBoardAccessMode("assigned");
    setGuestLabelIds(new Set());
    setOpen(false);
  }

  const isGuest = userType === 'guest';

  return (
    <Dialog open={open} onOpenChange={(newOpen) => {
      if (!newOpen) {
        handleCloseDialog();
      } else {
        setOpen(true);
      }
    }}>
      {!isControlled && (
        <DialogTrigger asChild>
          <Button variant="dark" size="sm" className="gap-2">
            <UserPlus className="h-4 w-4" />
            Invite Member
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl max-h-[85vh] flex flex-col">
        <DialogTitle className="sr-only">Invite Team Member</DialogTitle>
        <DialogDescription className="sr-only">Send an invitation to add a new member to your project team.</DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <UserPlus className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Invite Member</h2>
            <p className="text-sm text-gray-500">Add a new member to your project</p>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="px-5 py-4 space-y-4">
            {/* Email */}
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs text-muted-foreground">Email Address</Label>
              <Input
                id="email"
                type="email"
                placeholder="member@example.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setInlineError(null); }}
                disabled={loading}
                aria-invalid={!!inlineError}
              />
              {inlineError && (
                <p className="text-[12px] text-red-500 mt-1">{inlineError}</p>
              )}
            </div>

            {/* Template */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Template (optional)</Label>
              <Select
                value={selectedTemplate}
                onValueChange={applyTemplate}
                disabled={loading || loadingTemplates}
              >
                <SelectTrigger>
                  <SelectValue placeholder={loadingTemplates ? "Loading..." : "Choose template..."} />
                </SelectTrigger>
                <SelectContent>
                  {templates.map((t) => (
                    <SelectItem key={t.role} value={t.role}>
                      {t.role}
                    </SelectItem>
                  ))}
                  {templates.length === 0 && !loadingTemplates && (
                    <div className="px-2 py-1.5 text-sm text-muted-foreground">
                      No templates yet
                    </div>
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* User Type - compact inline pills */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Role</Label>
              <div className="flex gap-1.5 p-1 bg-gray-100 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setUserType('member')}
                  disabled={loading}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-all ${userType === 'member'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Member
                </button>
                <button
                  type="button"
                  onClick={() => setUserType('guest')}
                  disabled={loading}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-all ${userType === 'guest'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  <User className="h-3.5 w-3.5" />
                  Guest
                </button>
              </div>
            </div>

            {/* Permissions */}
            <PermissionEditor
              permissions={permissions}
              tier={userType}
              onChange={handlePermissionChange}
              onBulkChange={handleBulkPermissionChange}
              disabled={loading}
              channels={channels}
              channelPermissions={channelPermissions}
              onChannelToggle={handleChannelToggle}
              onChannelPermChange={handleChannelPermChange}
              onBulkChannelToggle={handleBulkChannelToggle}
              driveItems={driveItems}
              guestFileIds={guestFileIds}
              onDriveItemToggle={handleDriveItemToggle}
              onBulkDriveToggle={handleBulkDriveToggle}
              dmAccessMode={dmAccessMode}
              onDmAccessModeChange={setDmAccessMode}
              dmAllowedMemberIds={dmAllowedMemberIds}
              onDmMemberToggle={handleDmMemberToggle}
              teamMembers={teamMembersForDm}
              boardAccessMode={boardAccessMode}
              onBoardAccessModeChange={setBoardAccessMode}
              boardLabels={boardLabels}
              guestLabelIds={guestLabelIds}
              onBoardLabelToggle={handleBoardLabelToggle}
            />

            {/* Save as template */}
            {!isGuest && (
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="saveTemplate"
                    checked={saveAsTemplate}
                    onCheckedChange={(checked) => setSaveAsTemplate(checked === true)}
                    disabled={loading || savingTemplate}
                  />
                  <label htmlFor="saveTemplate" className="text-[13px] text-gray-600 cursor-pointer">
                    Save as template
                  </label>
                </div>
                {saveAsTemplate && (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Template name (e.g., Editor)"
                      value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                      disabled={loading || savingTemplate}
                      className="h-8 text-sm"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-2.5"
                      onClick={handleSaveAsTemplate}
                      disabled={loading || savingTemplate || !templateName.trim()}
                    >
                      {savingTemplate ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}

        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between shrink-0">
          {hasUnsavedChanges && !maxSeatsReached && !seatReservedByPendingInvite ? (
            <p className="text-xs text-amber-600 font-medium">Unsaved changes</p>
          ) : (
            <div />
          )}
          <div className="flex flex-col items-stretch sm:flex-row sm:items-center sm:gap-2">
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={handleCloseDialog} disabled={loading}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="dark"
                size="sm"
                onClick={handleInvite}
                disabled={loading || maxSeatsReached || seatReservedByPendingInvite}
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  "Send Invitation"
                )}
              </Button>
            </div>
            {maxSeatsReached && !seatReservedByPendingInvite && (
              <p className="mt-2 text-xs text-red-600 sm:mt-0 sm:ml-3">
                You’ve reached the free plan limit of {seatLimit} team members.{" "}
                <a href="/pricing" className="underline font-medium hover:text-red-800">
                  Upgrade to Pro
                </a>{" "}
                for unlimited seats.
              </p>
            )}
            {seatReservedByPendingInvite && (
              <p className="mt-2 text-xs text-amber-500 sm:mt-0 sm:ml-3">
                There is currently one user in a pending state.
              </p>
            )}
          </div>
        </div>
      </DialogContent>

      <AlertDialog open={showUnsavedWarning} onOpenChange={setShowUnsavedWarning}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>You have unsaved changes</AlertDialogTitle>
            <AlertDialogDescription>
              Your changes will be lost if you don&apos;t save them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowUnsavedWarning(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDiscardChanges}
              className="bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
