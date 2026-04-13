"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Loader2, Trash2, ChevronRight, ChevronDown, DollarSign, Users, Briefcase, Eye, Mail, SlidersHorizontal, UserCheck, User, Ban, Repeat, Banknote, Plus, X, CalendarDays } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ProjectMember, ProjectInvitation } from "@/lib/types/team.types";
import { InviteMemberDialog, FREE_WORKSPACE_SEAT_LIMIT } from "@/components/team/invite-member-dialog";
import { TemplateManagementDialog } from "@/components/team/template-management-dialog";
import {
  PermissionEditor,
  DEFAULT_CHANNEL_PERMS,
  type DmAccessMode,
  type BoardAccessMode,
} from "@/components/permissions/permission-editor";
import { normalizeChannelPermissions } from "@/lib/permissions/chat-channel-permissions";
import { RoleTier, Permissions, PermissionKey, PartialPermissions } from "@/lib/permissions";
import { getDefaultPermissions, sanitizeEconomyPermissions } from "@/lib/permissions/defaults";
import { fromDbPermissions } from "@/lib/permissions/legacy-compat";
import { apiFetch } from "@/lib/api-client";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { getDisplayName, getUserInitials } from "@/lib/utils/user";
import { format, addDays, startOfDay, getDay } from "date-fns";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { useProjectTeamWithInvitations } from "@/hooks/use-project-team";
import { getRoleLabel } from "@/lib/permissions/role-labels";

function isLegacyPermissions(obj: Record<string, unknown>): boolean {
  return "can_view_videos" in obj || "can_view_dashboard" in obj;
}

const getBackendBase = () => {
  const rawBase =
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    "http://localhost:5000";
  return rawBase.replace(/\/$/, "").replace(/\/api$/, "");
};

interface PayoutConfig {
  type: "recurring" | "per_item" | "none";
  amount: number;
  frequency?: "weekly" | "biweekly" | "monthly";
}

interface PayoutRule {
  id: string;
  type: "recurring" | "per_item";
  amount: number;
  frequency?: "weekly" | "biweekly" | "monthly";
  schedule?: "weekly" | "biweekly" | "monthly" | "semi_monthly" | "custom_weekdays" | "custom_month_days";
  startDate?: string;
  weekdays?: number[];
  monthDays?: number[];
  repeatEvery?: number;
  repeatUnit?: "day" | "week" | "month" | "year";
  monthMode?: "day_of_month" | "nth_weekday";
  nthWeekday?: { n: number; weekday: number };
  endMode?: "never" | "on_date" | "after_count";
  endDate?: string;
  endAfterCount?: number;
}

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_LABELS_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const NTH_LABELS = ["", "first", "second", "third", "fourth", "fifth"];

function getNthWeekdayInfo(date: Date): { n: number; weekday: number } {
  return { n: Math.ceil(date.getDate() / 7), weekday: getDay(date) };
}

function formatNthWeekday(n: number, weekday: number): string {
  return `the ${NTH_LABELS[n] || ordinal(n)} ${WEEKDAY_LABELS_FULL[weekday]}`;
}

function getUnitLabel(unit: "day" | "week" | "month" | "year", count: number): string {
  if (count === 1) return unit;
  return unit + "s";
}

function getNextPayouts(
  schedule: PayoutRule["schedule"],
  start: Date,
  weekdays: number[],
  monthDays: number[],
  count: number = 3
): Date[] {
  const results: Date[] = [];
  const today = startOfDay(start);

  if (schedule === "weekly" || schedule === "biweekly" || schedule === "custom_weekdays") {
    const sortedDays = [...weekdays].sort((a, b) => a - b);
    if (sortedDays.length === 0) return [];

    let cursor = today;
    let weekCount = 0;

    while (results.length < count) {
      const dayOfWeek = getDay(cursor);
      if (sortedDays.includes(dayOfWeek)) {
        if (schedule === "biweekly") {
          if (weekCount % 2 === 0) {
            results.push(new Date(cursor));
          }
        } else {
          results.push(new Date(cursor));
        }
      }

      const nextCursor = addDays(cursor, 1);
      if (getDay(nextCursor) === 0 && schedule === "biweekly") {
        weekCount++;
      }
      cursor = nextCursor;

      if (results.length === 0 && cursor > addDays(today, 365)) break;
      if (results.length > 0 && cursor > addDays(today, 730)) break;
    }
  } else if (schedule === "monthly" || schedule === "semi_monthly" || schedule === "custom_month_days") {
    const sortedDays = [...monthDays].filter(d => d > 0).sort((a, b) => a - b);
    if (sortedDays.length === 0) return [];

    let cursor = new Date(today);
    let monthsChecked = 0;

    while (results.length < count && monthsChecked < 24) {
      const year = cursor.getFullYear();
      const month = cursor.getMonth();
      const daysInMonth = new Date(year, month + 1, 0).getDate();

      // Collect all payout days for this month (clamp to last day if needed)
      const monthPayouts: Date[] = [];

      for (const day of sortedDays) {
        const clampedDay = Math.min(day, daysInMonth);
        const candidate = new Date(year, month, clampedDay);
        if (candidate >= today) {
          // Avoid duplicate if clamped day already exists
          if (!monthPayouts.some(d => d.getTime() === candidate.getTime())) {
            monthPayouts.push(candidate);
          }
        }
      }

      // Sort within month and add to results
      monthPayouts.sort((a, b) => a.getTime() - b.getTime());
      for (const payout of monthPayouts) {
        if (results.length < count) {
          results.push(payout);
        }
      }

      cursor = new Date(year, month + 1, 1);
      monthsChecked++;
    }
  }

  return results;
}

function getScheduleDescription(rule: PayoutRule): string {
  if (rule.type !== "recurring") return "";
  const interval = rule.repeatEvery || 1;
  const unit = rule.repeatUnit || "month";

  // Handle new-style rules with repeatUnit
  if (unit === "day") {
    return interval === 1 ? "Daily" : `Every ${interval} days`;
  }
  if (unit === "year") {
    return interval === 1 ? "Annually" : `Every ${interval} years`;
  }
  if (unit === "week" || rule.schedule === "custom_weekdays" || rule.schedule === "weekly" || rule.schedule === "biweekly") {
    const prefix = interval === 1 ? "Every week" : interval === 2 ? "Every 2 weeks" : `Every ${interval} weeks`;
    return rule.weekdays?.length
      ? `${prefix} on ${rule.weekdays.map(d => WEEKDAY_LABELS[d]).join(", ")}`
      : prefix;
  }
  if (unit === "month" || rule.schedule === "custom_month_days" || rule.schedule === "monthly" || rule.schedule === "semi_monthly") {
    const prefix = interval === 1 ? "Monthly" : `Every ${interval} months`;
    if (rule.monthMode === "nth_weekday" && rule.nthWeekday) {
      return `${prefix} on ${formatNthWeekday(rule.nthWeekday.n, rule.nthWeekday.weekday)}`;
    }
    return rule.monthDays?.length
      ? `${prefix} on the ${rule.monthDays.map(d => ordinal(d)).join(", ")}`
      : prefix;
  }
  return "Recurring";
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const PAYOUT_RULE_TYPES = [
  { id: "per_item", label: "Per Project", description: "Fixed amount per completed delivery", icon: Banknote },
  { id: "recurring", label: "Recurring", description: "Scheduled payments on specific days", icon: Repeat },
] as const;

interface MembersSectionProps {
  projectId: string;
  isOwner: boolean;
  /** If true, show Invite Member and allow inviting. Defaults to isOwner when not provided. */
  canInviteMembers?: boolean;
}

export function MembersSection({ projectId, isOwner, canInviteMembers = isOwner }: MembersSectionProps) {
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [invitations, setInvitations] = useState<ProjectInvitation[]>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<string | null>(null);
  const [editingMember, setEditingMember] = useState<ProjectMember | null>(null);
  const [memberTier, setMemberTier] = useState<RoleTier>('member');
  const [memberPermissions, setMemberPermissions] = useState<Partial<Permissions>>({});
  const [payoutRules, setPayoutRules] = useState<PayoutRule[]>([]);
  const [isAddingRule, setIsAddingRule] = useState(false);
  const [newRuleType, setNewRuleType] = useState<PayoutRule["type"] | null>(null);
  const [newRuleAmount, setNewRuleAmount] = useState(0);
  const [newRuleStartDate, setNewRuleStartDate] = useState<Date | undefined>(undefined);
  const [newRuleSchedulePreset, setNewRuleSchedulePreset] = useState<string>("monthly");
  const [newRuleRepeatEvery, setNewRuleRepeatEvery] = useState(1);
  const [newRuleRepeatUnit, setNewRuleRepeatUnit] = useState<"day" | "week" | "month" | "year">("week");
  const [newRuleWeekdays, setNewRuleWeekdays] = useState<number[]>([1]);
  const [newRuleMonthDays, setNewRuleMonthDays] = useState<number[]>([1]);
  const [newRuleMonthMode, setNewRuleMonthMode] = useState<"day_of_month" | "nth_weekday">("day_of_month");
  const [newRuleEndsMode, setNewRuleEndsMode] = useState<"never" | "on_date" | "after_count">("never");
  const [newRuleEndDate, setNewRuleEndDate] = useState<Date | undefined>(undefined);
  const [newRuleEndAfterCount, setNewRuleEndAfterCount] = useState(13);

  const seatLimit = FREE_WORKSPACE_SEAT_LIMIT;
  const billableSeatCount = members.filter((m) => !m.is_owner).length;
  const nonOwnerMembersCount = billableSeatCount;
  const billablePendingInvites = invitations.filter(
    (invitation) => invitation.status === "pending",
  ).length;
  const isSeatLimitReached = billableSeatCount >= seatLimit;
  const isSeatReservedByPendingInvite =
    !isSeatLimitReached &&
    billableSeatCount === seatLimit - 1 &&
    billablePendingInvites > 0;
  const [scheduleDropdownOpen, setScheduleDropdownOpen] = useState(false);
  const [unitDropdownOpen, setUnitDropdownOpen] = useState(false);
  const [monthModeDropdownOpen, setMonthModeDropdownOpen] = useState(false);
  const [customRecurrenceOpen, setCustomRecurrenceOpen] = useState(false);
  const [customSnapshot, setCustomSnapshot] = useState<{
    preset: string;
    repeatEvery: number;
    repeatUnit: "day" | "week" | "month" | "year";
    weekdays: number[];
    monthDays: number[];
    monthMode: "day_of_month" | "nth_weekday";
    endsMode: "never" | "on_date" | "after_count";
    endDate: Date | undefined;
    endAfterCount: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  const [showAdminConfirm, setShowAdminConfirm] = useState(false);

  const [originalTier, setOriginalTier] = useState<RoleTier>('member');
  const [originalPayoutRules, setOriginalPayoutRules] = useState<PayoutRule[]>([]);
  const [originalPermissions, setOriginalPermissions] = useState<Partial<Permissions>>({});

  // Channel permissions
  const [channels, setChannels] = useState<{ id: string; name: string; type: string }[]>([]);
  const [channelPermissions, setChannelPermissions] = useState<Record<string, Record<string, boolean>>>({});
  const [originalChannelPermissions, setOriginalChannelPermissions] = useState<Record<string, Record<string, boolean>>>({});

  // Guest drive file access
  const [driveItems, setDriveItems] = useState<{ id: string; name: string; type: "file" | "folder" | "doc"; mime_type?: string; parent_id?: string | null }[]>([]);
  const [guestFileIds, setGuestFileIds] = useState<Set<string>>(new Set());
  const [originalGuestFileIds, setOriginalGuestFileIds] = useState<Set<string>>(new Set());

  // Guest DM access
  const [dmAccessMode, setDmAccessMode] = useState<DmAccessMode>("none");
  const [originalDmAccessMode, setOriginalDmAccessMode] = useState<DmAccessMode>("none");
  const [dmAllowedMemberIds, setDmAllowedMemberIds] = useState<Set<string>>(new Set());
  const [originalDmAllowedMemberIds, setOriginalDmAllowedMemberIds] = useState<Set<string>>(new Set());

  // Guest board access
  const [boardAccessMode, setBoardAccessMode] = useState<BoardAccessMode>("assigned");
  const [originalBoardAccessMode, setOriginalBoardAccessMode] = useState<BoardAccessMode>("assigned");
  const [boardLabels, setBoardLabels] = useState<{ id: string; name: string; color: string }[]>([]);
  const [guestLabelIds, setGuestLabelIds] = useState<Set<string>>(new Set());
  const [originalGuestLabelIds, setOriginalGuestLabelIds] = useState<Set<string>>(new Set());

  const handleDriveItemToggle = (itemId: string, enabled: boolean) => {
    setGuestFileIds((prev) => {
      const next = new Set(prev);
      if (enabled) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  };

  const handleBulkDriveToggle = (enabled: boolean) => {
    setGuestFileIds(enabled ? new Set(driveItems.map((i) => i.id)) : new Set());
  };

  const handleDmMemberToggle = (memberId: string, enabled: boolean) => {
    setDmAllowedMemberIds((prev) => {
      const next = new Set(prev);
      if (enabled) next.add(memberId);
      else next.delete(memberId);
      return next;
    });
  };

  const handleBoardLabelToggle = (labelId: string, enabled: boolean) => {
    setGuestLabelIds((prev) => {
      const next = new Set(prev);
      if (enabled) next.add(labelId);
      else next.delete(labelId);
      return next;
    });
  };

  // Roles management
  const [showRolesDialog, setShowRolesDialog] = useState(false);
  const [roleTemplates, setRoleTemplates] = useState<any[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const { toast } = useToast();
  const {
    data: teamData,
    isLoading: loading,
    refetch: refetchTeam,
  } = useProjectTeamWithInvitations(projectId);
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setCurrentUserId(data.user.id);
    });
  }, [supabase]);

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
        return [];
      }
      const channelList = data || [];
      setChannels(channelList);
      return channelList;
    } catch (error) {
      console.error("Error loading channels:", error);
      return [];
    }
  }, [supabase, projectId]);

  const loadDriveItems = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/projects/${projectId}/drive/files?all_files=true`);
      if (!res.ok) return [];
      const data = await res.json();
      const items = (data.files || []).map((f: any) => ({
        id: f.id,
        name: f.name,
        type: f.type as "file" | "folder" | "doc",
        mime_type: f.mime_type,
        parent_id: f.parent_id,
      }));
      setDriveItems(items);
      return items;
    } catch (error) {
      console.error("Error loading drive items:", error);
      return [];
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

  // Preload channels and drive items on mount so edit dialog opens instantly
  const channelsPreloadedRef = useRef(false);
  const driveItemsPreloadedRef = useRef(false);

  useEffect(() => {
    if (!projectId || channelsPreloadedRef.current) return;
    channelsPreloadedRef.current = true;
    loadChannels();
  }, [projectId, loadChannels]);

  useEffect(() => {
    if (!projectId || driveItemsPreloadedRef.current) return;
    driveItemsPreloadedRef.current = true;
    loadDriveItems();
  }, [projectId, loadDriveItems]);

  const permissionsChanged = () => {
    const currentKeys = Object.keys(memberPermissions) as PermissionKey[];
    const originalKeys = Object.keys(originalPermissions) as PermissionKey[];
    const allKeys = new Set([...currentKeys, ...originalKeys]);

    for (const key of allKeys) {
      if (memberPermissions[key] !== originalPermissions[key]) {
        return true;
      }
    }
    return false;
  };

  const guestFileIdsChanged = () => {
    if (guestFileIds.size !== originalGuestFileIds.size) return true;
    for (const id of guestFileIds) {
      if (!originalGuestFileIds.has(id)) return true;
    }
    return false;
  };

  const hasUnsavedChanges = editingMember && (
    memberTier !== originalTier ||
    JSON.stringify(payoutRules) !== JSON.stringify(originalPayoutRules) ||
    permissionsChanged() ||
    JSON.stringify(channelPermissions) !== JSON.stringify(originalChannelPermissions) ||
    guestFileIdsChanged() ||
    dmAccessMode !== originalDmAccessMode ||
    (() => { if (dmAllowedMemberIds.size !== originalDmAllowedMemberIds.size) return true; for (const id of dmAllowedMemberIds) { if (!originalDmAllowedMemberIds.has(id)) return true; } return false; })() ||
    boardAccessMode !== originalBoardAccessMode ||
    (() => { if (guestLabelIds.size !== originalGuestLabelIds.size) return true; for (const id of guestLabelIds) { if (!originalGuestLabelIds.has(id)) return true; } return false; })()
  );

  const loadTeamData = useCallback(async () => {
    await refetchTeam();
  }, [refetchTeam]);

  const loadRoleTemplates = useCallback(async (updated?: { role: string; permissions: unknown }) => {
    if (updated) {
      setRoleTemplates((prev) =>
        prev.map((r) =>
          r.role === updated.role ? { ...r, permissions: updated.permissions } : r
        )
      );
      return;
    }
    setRolesLoading(true);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(
        `/api/projects/${projectId}/permissions?_=${Date.now()}`,
        {
          headers: { ...headers, "Content-Type": "application/json" },
          credentials: "include",
          cache: "no-store",
        }
      );
      if (response.ok) {
        const data = await response.json();
        const templateData = (data.roles || []).filter(
          (r: any) => r.role !== "Owner" && r.permissions?.is_template === true
        );
        setRoleTemplates(templateData);
      }
    } catch (error) {
      console.error("Error loading templates:", error);
    } finally {
      setRolesLoading(false);
    }
  }, [projectId, getAuthHeaders]);

  useEffect(() => {
    if (teamData) {
      setMembers((teamData.members as ProjectMember[]) || []);
      setInvitations((teamData.invitations as ProjectInvitation[]) || []);
    }
  }, [teamData]);

  async function handleDeleteTemplate(templateName: string) {
    if (!confirm(`Delete template "${templateName}"?`)) return;

    setDeletingRoleId(templateName);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(
        `/api/projects/${projectId}/permissions/${encodeURIComponent(templateName)}`,
        {
          method: "DELETE",
          headers,
          credentials: "include",
        }
      );
      if (response.ok) {
        toast({ title: "Template deleted" });
        loadRoleTemplates();
      } else {
        const data = await response.json();
        toast({ title: "Error", description: data.error, variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Failed to delete", variant: "destructive" });
    } finally {
      setDeletingRoleId(null);
    }
  }

  async function openEditDialog(member: ProjectMember) {
    setEditingMember(member);
    const tier = apiRoleTierToUi(member.role_tier);
    setMemberTier(tier);
    setOriginalTier(tier);

    const savedPermissions = (member as any).permissions;
    // Use the actual DB tier (e.g. "admin") for defaults, not the UI-mapped tier ("member"),
    // because MEMBER_DEFAULTS is all-false while TEAM_MEMBER_ADMIN_DEFAULTS has sensible defaults.
    const dbTier = (member.role_tier || "freelancer") as RoleTier;
    let perms: Partial<Permissions>;
    if (savedPermissions && Object.keys(savedPermissions).length > 0) {
      perms = isLegacyPermissions(savedPermissions as Record<string, unknown>)
        ? fromDbPermissions(savedPermissions as Parameters<typeof fromDbPermissions>[0])
        : (savedPermissions as Partial<Permissions>);
    } else {
      perms = getDefaultPermissions(dbTier);
    }
    // Sanitize economy/wallet permissions: zeros out child permissions when their page gate is off.
    perms = sanitizeEconomyPermissions(perms) as Partial<Permissions>;
    setMemberPermissions(perms);
    setOriginalPermissions(perms);

    // Use preloaded channels or fetch if not yet available
    const channelList = channels.length > 0 ? channels : await loadChannels();
    const savedChannelPerms = (member as any).permissions?.channel_permissions as Record<string, Record<string, boolean>> | undefined;
    if (savedChannelPerms && channelList.length > 0) {
      const normalized = normalizeChannelPermissions(savedChannelPerms);
      const merged: Record<string, Record<string, boolean>> = {};
      channelList.forEach(ch => {
        if (normalized[ch.id]) {
          merged[ch.id] = { ...DEFAULT_CHANNEL_PERMS, ...normalized[ch.id] };
        } else {
          merged[ch.id] = { ...DEFAULT_CHANNEL_PERMS };
        }
      });
      setChannelPermissions(merged);
      setOriginalChannelPermissions(merged);
    } else if (channelList.length > 0) {
      const defaultPerms: Record<string, Record<string, boolean>> = {};
      channelList.forEach(ch => { defaultPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
      setChannelPermissions(defaultPerms);
      setOriginalChannelPermissions(defaultPerms);
    }

    // Use preloaded drive items or fetch if not yet available
    if (tier === 'guest') {
      if (driveItems.length === 0) await loadDriveItems();
      const savedFileIds = (member as any).permissions?.guest_file_ids as string[] | undefined;
      const savedFolderIds = (member as any).permissions?.guest_folder_ids as string[] | undefined;
      const ids = new Set([...(savedFileIds || []), ...(savedFolderIds || [])]);
      setGuestFileIds(ids);
      setOriginalGuestFileIds(ids);
    } else {
      setDriveItems([]);
      setGuestFileIds(new Set());
      setOriginalGuestFileIds(new Set());
    }

    // Load DM access settings for guests
    if (tier === 'guest') {
      const savedDmMode = ((member as any).permissions?.dm_access_mode as DmAccessMode) || "none";
      const savedDmMembers = (member as any).permissions?.dm_allowed_member_ids as string[] | undefined;
      setDmAccessMode(savedDmMode);
      setOriginalDmAccessMode(savedDmMode);
      setDmAllowedMemberIds(new Set(savedDmMembers || []));
      setOriginalDmAllowedMemberIds(new Set(savedDmMembers || []));
    } else {
      setDmAccessMode("none");
      setOriginalDmAccessMode("none");
      setDmAllowedMemberIds(new Set());
      setOriginalDmAllowedMemberIds(new Set());
    }

    // Load board access settings for guests
    if (tier === 'guest') {
      await loadBoardLabels();
      const savedBoardMode = ((member as any).permissions?.board_access_mode as BoardAccessMode) || "assigned";
      const savedLabelIds = (member as any).permissions?.guest_label_ids as string[] | undefined;
      setBoardAccessMode(savedBoardMode);
      setOriginalBoardAccessMode(savedBoardMode);
      setGuestLabelIds(new Set(savedLabelIds || []));
      setOriginalGuestLabelIds(new Set(savedLabelIds || []));
    } else {
      setBoardAccessMode("assigned");
      setOriginalBoardAccessMode("assigned");
      setGuestLabelIds(new Set());
      setOriginalGuestLabelIds(new Set());
    }

    try {
      const headers = await getAuthHeaders();
      if (!headers.Authorization) {
        setPayoutRules([]);
        setOriginalPayoutRules([]);
      } else {
        const res = await fetch(`${getBackendBase()}/api/projects/${projectId}/team/${member.id}/payout-config`, {
          headers,
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          const row = data.config ?? null;
          // configs may come back as array or as JSON string from DB
          let configsArray: any[] | null = null;
          if (row?.configs != null) {
            if (Array.isArray(row.configs)) {
              configsArray = row.configs;
            } else if (typeof row.configs === "string") {
              try {
                const parsed = JSON.parse(row.configs);
                configsArray = Array.isArray(parsed) ? parsed : null;
              } catch {
                configsArray = null;
              }
            }
          }
          const primaryConfig = row?.config;
          let rules: PayoutRule[] = [];
          if (configsArray && configsArray.length > 0) {
            rules = configsArray
              .map((c: any) => {
                const type = c.type === "recurring" || c.type === "per_item" ? c.type : "per_item";
                const amount = typeof c.amount === "number" ? c.amount : Number(c.amount) || 0;
                return {
                  id: c.id || crypto.randomUUID(),
                  type,
                  amount,
                  frequency: c.frequency,
                  schedule: c.schedule,
                  startDate: c.startDate,
                  weekdays: c.weekdays,
                  monthDays: c.monthDays,
                  repeatEvery: c.repeatEvery,
                  repeatUnit: c.repeatUnit,
                  monthMode: c.monthMode,
                  nthWeekday: c.nthWeekday,
                  endMode: c.endMode,
                  endDate: c.endDate,
                  endAfterCount: c.endAfterCount,
                };
              });
          } else if (primaryConfig && primaryConfig.type !== "none") {
            rules = [{
              id: crypto.randomUUID(),
              type: primaryConfig.type,
              amount: primaryConfig.amount,
              frequency: primaryConfig.frequency,
              schedule: primaryConfig.schedule,
              startDate: primaryConfig.startDate,
              weekdays: primaryConfig.weekdays,
              monthDays: primaryConfig.monthDays,
              repeatEvery: primaryConfig.repeatEvery,
              repeatUnit: primaryConfig.repeatUnit,
              monthMode: primaryConfig.monthMode,
              nthWeekday: primaryConfig.nthWeekday,
              endMode: primaryConfig.endMode,
              endDate: primaryConfig.endDate,
              endAfterCount: primaryConfig.endAfterCount,
            }];
          }
          setPayoutRules(rules);
          setOriginalPayoutRules(rules);
        } else {
          setPayoutRules([]);
          setOriginalPayoutRules([]);
        }
      }
    } catch {
      setPayoutRules([]);
      setOriginalPayoutRules([]);
    }
    setIsAddingRule(false);
    setNewRuleType(null);
    setNewRuleAmount(0);
    setNewRuleStartDate(undefined);
    setNewRuleSchedulePreset("monthly");
    setNewRuleRepeatEvery(1);
    setNewRuleRepeatUnit("week");
    setNewRuleWeekdays([1]);
    setNewRuleMonthDays([1]);
    setNewRuleMonthMode("day_of_month");
    setNewRuleEndsMode("never");
    setNewRuleEndDate(undefined);
    setNewRuleEndAfterCount(13);
  }

  function handleCloseDialog() {
    if (hasUnsavedChanges) {
      setShowUnsavedWarning(true);
    } else {
      setEditingMember(null);
    }
  }

  function handleDiscardChanges() {
    setShowUnsavedWarning(false);
    setEditingMember(null);
  }

  function handleTierChange(newTier: RoleTier) {
    setMemberTier(newTier);
    // Use the API tier for defaults so "member" (UI) maps to "admin" (API) defaults,
    // which has sensible permissions enabled, unlike MEMBER_DEFAULTS which is all-false.
    const apiTier = uiRoleTierToApi(newTier);
    setMemberPermissions(getDefaultPermissions(apiTier));

    if (newTier === 'guest' && driveItems.length === 0) {
      loadDriveItems();
      setGuestFileIds(new Set());
      setOriginalGuestFileIds(new Set());
    } else if (newTier !== 'guest') {
      setGuestFileIds(new Set());
      setOriginalGuestFileIds(new Set());
    }

    if (newTier === 'guest' && boardLabels.length === 0) {
      loadBoardLabels();
      setBoardAccessMode("assigned");
      setOriginalBoardAccessMode("assigned");
      setGuestLabelIds(new Set());
      setOriginalGuestLabelIds(new Set());
    } else if (newTier !== 'guest') {
      setBoardAccessMode("assigned");
      setOriginalBoardAccessMode("assigned");
      setGuestLabelIds(new Set());
      setOriginalGuestLabelIds(new Set());
    }
  }

  function handlePermissionChange(key: PermissionKey, value: boolean) {
    setMemberPermissions(prev => ({ ...prev, [key]: value }));
  }

  function handleBulkPermissionChange(updates: PartialPermissions) {
    setMemberPermissions(prev => ({ ...prev, ...updates }));
  }

  function handleChannelToggle(channelId: string, enabled: boolean) {
    setChannelPermissions(prev => {
      if (enabled) {
        return { ...prev, [channelId]: { ...DEFAULT_CHANNEL_PERMS } };
      } else {
        const next = { ...prev };
        delete next[channelId];
        return next;
      }
    });
  }

  function handleChannelPermChange(channelId: string, permKey: string, value: boolean) {
    setChannelPermissions(prev => ({
      ...prev,
      [channelId]: { ...prev[channelId], [permKey]: value },
    }));
  }

  function handleBulkChannelToggle(enabled: boolean) {
    if (enabled) {
      const allPerms: Record<string, Record<string, boolean>> = {};
      channels.forEach(ch => { allPerms[ch.id] = { ...DEFAULT_CHANNEL_PERMS }; });
      setChannelPermissions(allPerms);
    } else {
      setChannelPermissions({});
    }
  }

  // Synthetic owner: prepended by backend with id = user_id; they have no project_members row and cannot be updated here
  const isSyntheticOwner = Boolean(editingMember?.is_owner && editingMember?.id === editingMember?.user_id);

  async function handleSaveMember(skipAdminConfirm = false) {
    if (!editingMember) return;
    if (isSyntheticOwner) {
      toast({
        title: "Cannot update owner",
        description: "Project owner settings cannot be changed via team member settings.",
        variant: "destructive",
      });
      return;
    }

    const targetApiTier = uiRoleTierToApi(memberTier);
    const isPromotingToAdmin =
      !skipAdminConfirm &&
      originalTier !== "member" &&
      memberTier === "member" &&
      targetApiTier === "admin";

    // If we are promoting this member to admin for the first time (non-member → member tier), require explicit confirmation.
    if (isPromotingToAdmin) {
      setShowAdminConfirm(true);
      return;
    }

    setSaving(true);
    try {
      const headers = await getAuthHeaders();

      const rawPermissions = memberPermissions;
      // When Economy is disabled, force all economy-related keys to false so project_members.permissions in Supabase has no Economy permissions set to true.
      const permissionsToSave = sanitizeEconomyPermissions(rawPermissions);

      const response = await fetch(`${getBackendBase()}/api/projects/${projectId}/team/${editingMember.id}`, {
        method: "PATCH",
        headers,
        credentials: "include",
        body: JSON.stringify({
          role_tier: targetApiTier,
          permissions: { ...permissionsToSave, channel_permissions: channelPermissions },
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to update member");
      }

      const primaryConfig: PayoutConfig = payoutRules.length > 0
        ? { type: payoutRules[0].type, amount: payoutRules[0].amount, frequency: payoutRules[0].frequency }
        : { type: "none", amount: 0 };

      const payoutRes = await fetch(`${getBackendBase()}/api/projects/${projectId}/team/${editingMember.id}/payout-config`, {
        method: "PUT",
        headers,
        credentials: "include",
        body: JSON.stringify({
          config: primaryConfig,
          configs: payoutRules.map(r => ({
            id: r.id,
            type: r.type,
            amount: r.amount,
            frequency: r.frequency,
            schedule: r.schedule,
            startDate: r.startDate,
            weekdays: r.weekdays,
            monthDays: r.monthDays,
            repeatEvery: r.repeatEvery,
            repeatUnit: r.repeatUnit,
            monthMode: r.monthMode,
            nthWeekday: r.nthWeekday,
            endMode: r.endMode,
            endDate: r.endDate,
            endAfterCount: r.endAfterCount,
          })),
        }),
      });

      if (!payoutRes.ok) {
        const errBody = await payoutRes.json().catch(() => ({}));
        throw new Error(errBody.message || errBody.error || "Failed to save payout config");
      }

      toast({
        title: "Member updated",
        description: "Member settings have been saved",
      });
      setEditingMember(null);
      await loadTeamData();
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    setActionLoading(memberId);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${getBackendBase()}/api/projects/${projectId}/team/${memberId}`, {
        method: "DELETE",
        headers,
        credentials: "include",
      });

      if (response.ok) {
        toast({
          title: "Member removed",
          description: "Team member has been removed successfully",
        });
        await loadTeamData();
      } else {
        const error = await response.json();
        toast({
          title: "Error",
          description: error.error || "Failed to remove member",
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
      setActionLoading(null);
    }
  }

  async function handleCancelInvitation(invitationId: string) {
    setActionLoading(invitationId);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${getBackendBase()}/api/projects/${projectId}/invitations/${invitationId}`, {
        method: "DELETE",
        headers,
        credentials: "include",
      });

      if (response.ok) {
        toast({
          title: "Invitation cancelled",
          description: "The invitation has been cancelled",
        });
        await loadTeamData();
      } else {
        const error = await response.json().catch(() => ({ error: "Unknown error" }));
        const message = error?.message ?? error?.error ?? "Failed to cancel invitation";
        toast({
          title: "Error",
          description: message,
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to cancel invitation",
        variant: "destructive",
      });
    } finally {
      setActionLoading(null);
    }
  }

  function getInitials(member: { full_name?: string | null; email?: string }) {
    return getUserInitials(getDisplayName(member));
  }

  function formatDate(dateString: string) {
    if (!dateString) return "";
    const d = new Date(dateString);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  function getExpiresIn(expiresAt: string) {
    const now = new Date();
    const expires = new Date(expiresAt);
    const diffMs = expires.getTime() - now.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return "Expired";
    if (diffDays === 0) return "Expires today";
    if (diffDays === 1) return "Expires tomorrow";
    return `Expires in ${diffDays} days`;
  }

  /** Map API role_tier (admin | freelancer | guest) to frontend RoleTier (member | guest) for permission editor. */
  function apiRoleTierToUi(roleTier: string | undefined): RoleTier {
    if (!roleTier) return 'member';
    const t = roleTier.toLowerCase();
    if (t === 'guest') return 'guest';
    return 'member'; // admin, freelancer, or any other -> member (full permission toggles)
  }

  /** Map frontend RoleTier to API role_tier. Backend expects admin | freelancer | guest; sending 'member' is treated as freelancer and strips economy permissions. */
  function uiRoleTierToApi(tier: RoleTier): 'admin' | 'freelancer' | 'guest' {
    if (tier === 'guest') return 'guest';
    return 'admin'; // member -> admin so economy permissions are preserved
  }

  function getRoleBadge(tier: string | null | undefined, isOwner: boolean) {
    const { label } = getRoleLabel({
      roleTier: tier ?? undefined,
      isOwner,
    });

    if (label === "Owner") {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium text-blue-600 bg-blue-50 border border-blue-200">
          <User className="h-2.5 w-2.5" />
          Owner
        </span>
      );
    }

    if (label === "Admin") {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium text-red-700 bg-red-50 border border-red-200">
          Admin
        </span>
      );
    }

    if (label === "Guest") {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium text-gray-600 bg-gray-100">
          Guest
        </span>
      );
    }

    // Member (default)
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium text-purple-700 bg-purple-50 border border-purple-200">
        Member
      </span>
    );
  }

  if (loading) {
    return (
      <div>
        <div className="py-6">
          <div className="flex items-center justify-between pb-5">
            <div className="space-y-1">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-3.5 w-56" />
            </div>
            <Skeleton className="h-9 w-28 rounded-lg" />
          </div>
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className={`flex items-center gap-3 py-3.5 px-4 ${i < 3 ? 'border-b border-gray-100' : ''}`}
              >
                <Skeleton className="h-9 w-9 rounded-full" />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-48" />
                </div>
                <Skeleton className="h-8 w-8 rounded-md" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Active Members */}
      <div className="py-6">
        <div className="flex items-center justify-between pb-5">
          <div>
            <h3 className="text-sm font-medium text-foreground">
              Team Members
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Four members in this project excluding the owner
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isOwner && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowRolesDialog(true);
                  loadRoleTemplates();
                }}
                className="gap-1.5 text-gray-500 hover:text-gray-700"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Permission Templates
              </Button>
            )}
            {canInviteMembers && (
              <InviteMemberDialog
                projectId={projectId}
                onInviteSent={loadTeamData}
                maxSeatsReached={isSeatLimitReached}
                maxSeats={seatLimit}
                {...({ seatReservedByPendingInvite: isSeatReservedByPendingInvite } as any)}
              />
            )}
          </div>
        </div>

        {members.length === 0 ? (
          <div className="border border-gray-200 rounded-xl py-10 text-center">
            <Users className="h-8 w-8 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">
              No team members yet
            </p>
          </div>
        ) : (
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            {members.map((member, index) => {
              const memberIsOwner = member.is_owner || (isOwner && member.user_id === currentUserId);
              return (
                <div
                  key={member.id}
                  className={`flex items-center justify-between py-3.5 px-4 transition-all ${index < members.length - 1 ? 'border-b border-gray-100' : ''
                    } ${memberIsOwner ? '' : 'hover:bg-gray-50 cursor-pointer transition-colors'}`}
                  onClick={() => !memberIsOwner && isOwner && openEditDialog(member)}
                >
                  <div className="flex items-center gap-3 flex-1">
                    <Avatar className="h-9 w-9">
                      <AvatarImage src={member.avatar_url || undefined} />
                      <AvatarFallback className="text-sm bg-primary/10 text-primary">
                        {getInitials(member)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium truncate">{getDisplayName(member)}</p>
                        {getRoleBadge(member.role_tier || member.role || null, memberIsOwner)}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {[member.email, getRoleLabel({
                          roleTier: member.role_tier,
                          role: member.role,
                          userType: member.user_type,
                          isOwner: memberIsOwner,
                        }).label, (() => {
                          const dateStr = formatDate(member.joined_at || member.created_at || "");
                          return dateStr ? `Joined ${dateStr}` : "";
                        })()].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>

                  {isOwner && !memberIsOwner && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMemberToRemove(member.id);
                        }}
                        disabled={actionLoading === member.id}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                      >
                        {actionLoading === member.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pending Invitations */}
      {isOwner && invitations.length > 0 && (
        <>
          <div className="border-t border-gray-200" />
          <div className="py-6">
            <div className="pb-5">
              <h3 className="text-sm font-medium text-foreground">
                Pending Invitations
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                {invitations.length} pending {invitations.length === 1 ? 'invitation' : 'invitations'}
              </p>
            </div>
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              {invitations.map((invitation, index) => (
                <div
                  key={invitation.id}
                  className={`flex items-center justify-between py-3.5 px-4 hover:bg-gray-50 transition-colors ${index < invitations.length - 1 ? 'border-b border-gray-100' : ''
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{invitation.email}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {invitation.role} · {getExpiresIn(invitation.expires_at)}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCancelInvitation(invitation.id)}
                    disabled={actionLoading === invitation.id}
                    className="h-auto px-3 py-2 text-sm font-medium text-muted-foreground hover:text-destructive"
                  >
                    {actionLoading === invitation.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Cancel"
                    )}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <Dialog open={!!editingMember} onOpenChange={(open) => !open && handleCloseDialog()}>
        <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl max-h-[85vh] flex flex-col">
          <DialogTitle className="sr-only">{editingMember?.email}</DialogTitle>
          <DialogDescription className="sr-only">Edit member settings</DialogDescription>

          {/* Header */}
          <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB] shrink-0">
            <Avatar className="h-9 w-9">
              <AvatarImage src={editingMember?.avatar_url || undefined} />
              <AvatarFallback className="text-sm bg-gray-100 text-gray-700">
                {editingMember ? getInitials(editingMember) : "?"}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-gray-900">{editingMember ? getDisplayName(editingMember) : ""}</h2>
              <p className="text-sm text-gray-500">
                Joined {editingMember?.joined_at ? formatDate(editingMember.joined_at) : ""}
              </p>
            </div>
          </div>

          {/* Tabs */}
          <Tabs defaultValue="role" className="flex-1 flex flex-col min-h-0">
            <div className="px-5 pt-4 shrink-0">
              <TabsList className="w-full h-auto p-1 grid grid-cols-3 gap-1">
                <TabsTrigger value="role" className="py-2 text-sm">Role</TabsTrigger>
                <TabsTrigger value="permissions" className="py-2 text-sm">Permissions</TabsTrigger>
                <TabsTrigger value="payout" className="py-2 text-sm">Payout</TabsTrigger>
              </TabsList>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto h-[420px]">

              <TabsContent value="role" className="px-5 py-4 space-y-4 mt-0 ">
                <div className="space-y-2">
                  {[
                    {
                      id: "member" as RoleTier,
                      title: "Member",
                      description: "Full access to most features including economy, settings, and team management.",
                      icon: Users,
                    },
                    {
                      id: "guest" as RoleTier,
                      title: "Guest",
                      description: "Chat access only (send messages, delete own messages). All other features are disabled.",
                      icon: Eye,
                    },
                  ].map((role) => {
                    const Icon = role.icon;
                    const isSelected = memberTier === role.id;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => handleTierChange(role.id)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-colors ${isSelected
                          ? "border-gray-900 bg-gray-50"
                          : "border-[#E4E7EB] hover:border-gray-300 hover:bg-gray-50"
                          }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className={`mt-0.5 h-8 w-8 rounded-full flex items-center justify-center ${isSelected ? "bg-gray-900" : "bg-gray-100"}`}>
                            <Icon className={`h-3.5 w-3.5 ${isSelected ? "text-white" : "text-gray-500"}`} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-gray-900">{role.title}</span>
                              {isSelected && (
                                <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-900 bg-gray-200 px-1.5 py-0.5 rounded">Selected</span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5">{role.description}</p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </TabsContent>

              <TabsContent value="permissions" className="px-5 py-4 mt-0 ">
                <PermissionEditor
                  permissions={memberPermissions}
                  tier={memberTier}
                  onChange={handlePermissionChange}
                  onBulkChange={handleBulkPermissionChange}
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
                  teamMembers={members
                    .filter(m => m.id !== editingMember?.id && m.id !== currentUserId)
                    .map(m => ({
                      id: m.id,
                      name: m.full_name || '',
                      email: m.email || '',
                      avatar_url: m.avatar_url,
                    }))}
                  boardAccessMode={boardAccessMode}
                  onBoardAccessModeChange={setBoardAccessMode}
                  boardLabels={boardLabels}
                  guestLabelIds={guestLabelIds}
                  onBoardLabelToggle={handleBoardLabelToggle}
                />
              </TabsContent>

              <TabsContent value="payout" className="px-5 py-4 mt-0 ">
                {/* Existing rules list */}
                {payoutRules.length > 0 && (
                  <div className="space-y-2 mb-4">
                    <Label className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">
                      Active Rules ({payoutRules.length})
                    </Label>
                    <div className="space-y-2">
                      {payoutRules.map((rule) => {
                        const ruleConfig = PAYOUT_RULE_TYPES.find(t => t.id === rule.type);
                        const RuleIcon = ruleConfig?.icon || Banknote;
                        return (
                          <div
                            key={rule.id}
                            className="group flex items-center gap-3 px-3.5 py-3 rounded-xl border border-[#E4E7EB] bg-white hover:shadow-sm transition-all"
                          >
                            <div className="h-9 w-9 rounded-xl bg-gray-900 flex items-center justify-center shrink-0">
                              <RuleIcon className="h-4 w-4 text-white" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-[13px] font-semibold text-gray-900">{ruleConfig?.label || rule.type}</span>
                                <span className="text-[11px] font-medium text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-md">
                                  ${rule.amount.toFixed(2)}
                                </span>
                              </div>
                              <p className="text-xs text-gray-500 mt-0.5">
                                {rule.type === "recurring" && getScheduleDescription(rule)}
                                {rule.type === "per_item" && "Per completed project"}

                              </p>
                              {rule.type === "recurring" && rule.startDate && (
                                <p className="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1">
                                  <CalendarDays className="h-3 w-3" />
                                  Starts {rule.startDate}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setPayoutRules(prev => prev.filter(r => r.id !== rule.id))}
                              className="h-8 w-8 rounded-lg flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-red-50 transition-all"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-gray-400 hover:text-red-500 transition-colors" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Add rule flow */}
                {!isAddingRule ? (
                  <div>
                    {payoutRules.length === 0 && (
                      <div className="text-center py-8 mb-3">
                        <div className="h-12 w-12 rounded-2xl bg-gray-50 border border-[#E4E7EB] flex items-center justify-center mx-auto mb-3">
                          <Banknote className="h-5 w-5 text-gray-400" />
                        </div>
                        <p className="text-sm font-semibold text-gray-900 mb-1">No payout rules</p>
                        <p className="text-xs text-gray-500 max-w-[220px] mx-auto">Add rules to configure how this member gets paid</p>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingRule(true);
                        setNewRuleType(null);
                        setNewRuleAmount(0);
                        setNewRuleStartDate(undefined);
                        setNewRuleSchedulePreset("monthly");
                        setNewRuleRepeatEvery(1);
                        setNewRuleRepeatUnit("week");
                        setNewRuleWeekdays([1]);
                        setNewRuleMonthDays([1]);
                        setNewRuleMonthMode("day_of_month");
                        setNewRuleEndsMode("never");
                        setNewRuleEndDate(undefined);
                        setNewRuleEndAfterCount(13);
                      }}
                      className="w-full p-3.5 rounded-xl border-2 border-dashed border-gray-200 hover:border-gray-300 hover:bg-gray-50/50 transition-all flex items-center justify-center gap-2 text-sm font-medium text-gray-400 hover:text-gray-600"
                    >
                      <Plus className="h-4 w-4" />
                      Add payout rule
                    </button>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Close button */}
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">New Rule</Label>
                      <button
                        type="button"
                        onClick={() => { setIsAddingRule(false); setNewRuleType(null); }}
                        className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-gray-100 transition-colors"
                      >
                        <X className="h-3.5 w-3.5 text-gray-400" />
                      </button>
                    </div>

                    {/* Type selector — flat segmented row */}
                    <div className="p-1 bg-gray-100 rounded-xl flex gap-0.5">
                      {PAYOUT_RULE_TYPES.map((type) => {
                        const isActive = newRuleType === type.id;
                        const TypeIcon = type.icon;
                        return (
                          <button
                            key={type.id}
                            type="button"
                            onClick={() => setNewRuleType(type.id as PayoutRule["type"])}
                            className={cn(
                              "flex-1 flex flex-col items-center gap-1 py-2.5 rounded-lg text-center transition-all",
                              isActive
                                ? "bg-white shadow-sm"
                                : "hover:bg-gray-50"
                            )}
                          >
                            <TypeIcon className={cn("h-4 w-4", isActive ? "text-gray-900" : "text-gray-400")} />
                            <span className={cn("text-[11px] font-semibold", isActive ? "text-gray-900" : "text-gray-400")}>
                              {type.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Type description */}
                    {newRuleType && (
                      <p className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
                        {PAYOUT_RULE_TYPES.find(t => t.id === newRuleType)?.description}
                      </p>
                    )}

                    {/* Amount input — shown for all types */}
                    {newRuleType && (
                      <>
                        <div className="space-y-2">
                          <Label className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">
                            Amount
                          </Label>
                          <div className="relative">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-gray-400">$</span>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              value={newRuleAmount || ""}
                              onChange={(e) => setNewRuleAmount(parseFloat(e.target.value) || 0)}
                              className="pl-8 text-base font-medium h-11 border-[#E4E7EB] rounded-xl"
                              placeholder="0.00"
                              autoFocus
                            />
                          </div>
                        </div>

                        {/* Recurring-specific: Google Calendar-style schedule */}
                        {newRuleType === "recurring" && (() => {
                          const refDate = newRuleStartDate || new Date();
                          const refDay = refDate.getDate();
                          const refWeekday = getDay(refDate);
                          const refNth = getNthWeekdayInfo(refDate);

                          return (
                            <>
                              {/* Schedule dropdown — like Google Calendar's recurrence picker */}
                              <div className="space-y-2">
                                <Label className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Schedule</Label>
                                <Popover open={scheduleDropdownOpen} onOpenChange={setScheduleDropdownOpen}>
                                  <PopoverTrigger asChild>
                                    <button
                                      type="button"
                                      className="w-full h-10 px-3.5 rounded-xl border border-[#E4E7EB] bg-white flex items-center justify-between text-left hover:border-gray-300 transition-colors"
                                    >
                                      <span className="text-sm font-medium text-gray-700">
                                        {(() => {
                                          switch (newRuleSchedulePreset) {
                                            case "daily": return "Daily";
                                            case "weekly": return `Weekly on ${WEEKDAY_LABELS_FULL[refWeekday]}`;
                                            case "monthly_day": return `Monthly on day ${refDay}`;
                                            case "monthly_nth": return `Monthly on ${formatNthWeekday(refNth.n, refNth.weekday)}`;
                                            case "every_weekday": return "Every weekday (Mon–Fri)";
                                            case "custom": {
                                              if (newRuleRepeatUnit === "day") return newRuleRepeatEvery === 1 ? "Daily (custom)" : `Every ${newRuleRepeatEvery} days`;
                                              if (newRuleRepeatUnit === "week") {
                                                const p = newRuleRepeatEvery === 1 ? "Weekly" : `Every ${newRuleRepeatEvery} weeks`;
                                                return newRuleWeekdays.length ? `${p} on ${[...newRuleWeekdays].sort((a, b) => a - b).map(d => WEEKDAY_LABELS[d]).join(", ")}` : p;
                                              }
                                              if (newRuleRepeatUnit === "month") {
                                                const p = newRuleRepeatEvery === 1 ? "Monthly" : `Every ${newRuleRepeatEvery} months`;
                                                return newRuleMonthMode === "nth_weekday" ? `${p} on ${formatNthWeekday(refNth.n, refNth.weekday)}` : `${p} on day ${newRuleMonthDays[0] || refDay}`;
                                              }
                                              return newRuleRepeatEvery === 1 ? "Annually" : `Every ${newRuleRepeatEvery} years`;
                                            }
                                            default: return "Select schedule";
                                          }
                                        })()}
                                      </span>
                                      <ChevronDown className="h-4 w-4 text-gray-400 shrink-0" />
                                    </button>
                                  </PopoverTrigger>
                                  <PopoverContent className="!w-auto min-w-0 max-w-[280px] p-1.5" align="start" style={{ width: 'fit-content' }}>
                                    {[
                                      { id: "daily", label: "Daily" },
                                      { id: "weekly", label: `Weekly on ${WEEKDAY_LABELS_FULL[refWeekday]}` },
                                      { id: "monthly_day", label: `Monthly on day ${refDay}` },
                                      { id: "monthly_nth", label: `Monthly on ${formatNthWeekday(refNth.n, refNth.weekday)}` },
                                      { id: "every_weekday", label: "Every weekday (Mon–Fri)" },
                                      { id: "custom", label: "Custom..." },
                                    ].map((option) => (
                                      <button
                                        key={option.id}
                                        type="button"
                                        onClick={() => {
                                          setNewRuleSchedulePreset(option.id);
                                          if (option.id === "daily") {
                                            setNewRuleRepeatEvery(1);
                                            setNewRuleRepeatUnit("day");
                                          } else if (option.id === "weekly") {
                                            setNewRuleRepeatEvery(1);
                                            setNewRuleRepeatUnit("week");
                                            setNewRuleWeekdays([refWeekday]);
                                          } else if (option.id === "monthly_day") {
                                            setNewRuleRepeatEvery(1);
                                            setNewRuleRepeatUnit("month");
                                            setNewRuleMonthMode("day_of_month");
                                            setNewRuleMonthDays([refDay]);
                                          } else if (option.id === "monthly_nth") {
                                            setNewRuleRepeatEvery(1);
                                            setNewRuleRepeatUnit("month");
                                            setNewRuleMonthMode("nth_weekday");
                                          } else if (option.id === "every_weekday") {
                                            setNewRuleRepeatEvery(1);
                                            setNewRuleRepeatUnit("week");
                                            setNewRuleWeekdays([1, 2, 3, 4, 5]);
                                          } else if (option.id === "custom") {
                                            setCustomSnapshot({
                                              preset: newRuleSchedulePreset,
                                              repeatEvery: newRuleRepeatEvery,
                                              repeatUnit: newRuleRepeatUnit,
                                              weekdays: [...newRuleWeekdays],
                                              monthDays: [...newRuleMonthDays],
                                              monthMode: newRuleMonthMode,
                                              endsMode: newRuleEndsMode,
                                              endDate: newRuleEndDate,
                                              endAfterCount: newRuleEndAfterCount,
                                            });
                                            if (newRuleSchedulePreset !== "custom") {
                                              setNewRuleRepeatEvery(1);
                                              setNewRuleRepeatUnit("week");
                                              setNewRuleWeekdays([refWeekday || 1]);
                                            }
                                            setCustomRecurrenceOpen(true);
                                          }
                                          setScheduleDropdownOpen(false);
                                        }}
                                        className={cn(
                                          "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                                          newRuleSchedulePreset === option.id
                                            ? "bg-gray-100 text-gray-900 font-medium"
                                            : "text-gray-600 hover:bg-gray-50"
                                        )}
                                      >
                                        {option.label}
                                      </button>
                                    ))}
                                  </PopoverContent>
                                </Popover>
                              </div>

                              {/* Custom recurrence dialog — like Google Calendar */}
                              <Dialog open={customRecurrenceOpen} onOpenChange={(open) => {
                                if (!open && customSnapshot) {
                                  setNewRuleSchedulePreset(customSnapshot.preset);
                                  setNewRuleRepeatEvery(customSnapshot.repeatEvery);
                                  setNewRuleRepeatUnit(customSnapshot.repeatUnit);
                                  setNewRuleWeekdays(customSnapshot.weekdays);
                                  setNewRuleMonthDays(customSnapshot.monthDays);
                                  setNewRuleMonthMode(customSnapshot.monthMode);
                                  setNewRuleEndsMode(customSnapshot.endsMode);
                                  setNewRuleEndDate(customSnapshot.endDate);
                                  setNewRuleEndAfterCount(customSnapshot.endAfterCount);
                                }
                                setCustomRecurrenceOpen(open);
                              }}>
                                <DialogContent className="p-0 gap-0 max-w-sm overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
                                  <DialogTitle className="sr-only">Custom recurrence</DialogTitle>
                                  <DialogDescription className="sr-only">Configure custom recurrence pattern</DialogDescription>
                                  <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E7EB]">
                                    <h2 className="text-lg font-semibold text-gray-900">Custom recurrence</h2>
                                  </div>
                                  <div className="px-5 py-4 space-y-5">
                                    {/* Repeat every N [unit] */}
                                    <div className="flex items-center gap-3">
                                      <span className="text-sm font-medium text-gray-700">Repeat every</span>
                                      <div className="flex items-center gap-2">
                                        <Input
                                          type="number"
                                          min="1"
                                          max="99"
                                          value={newRuleRepeatEvery}
                                          onChange={(e) => setNewRuleRepeatEvery(Math.max(1, parseInt(e.target.value) || 1))}
                                          className="w-16 h-9 text-center text-sm font-medium border-[#E4E7EB] rounded-lg bg-white"
                                        />
                                        <Popover open={unitDropdownOpen} onOpenChange={setUnitDropdownOpen}>
                                          <PopoverTrigger asChild>
                                            <button
                                              type="button"
                                              className="h-9 px-3 rounded-lg border border-[#E4E7EB] bg-white flex items-center gap-2 text-sm font-medium text-gray-700 hover:border-gray-300 transition-colors"
                                            >
                                              {getUnitLabel(newRuleRepeatUnit, newRuleRepeatEvery)}
                                              <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
                                            </button>
                                          </PopoverTrigger>
                                          <PopoverContent className="!w-auto min-w-0 max-w-[120px] p-1.5" align="start" style={{ width: 'fit-content' }}>
                                            {(["day", "week", "month", "year"] as const).map((unit) => (
                                              <button
                                                key={unit}
                                                type="button"
                                                onClick={() => {
                                                  setNewRuleRepeatUnit(unit);
                                                  setUnitDropdownOpen(false);
                                                }}
                                                className={cn(
                                                  "w-full text-left px-3 py-1.5 rounded-md text-sm transition-colors",
                                                  newRuleRepeatUnit === unit
                                                    ? "bg-gray-100 text-gray-900 font-medium"
                                                    : "text-gray-600 hover:bg-gray-50"
                                                )}
                                              >
                                                {unit}
                                              </button>
                                            ))}
                                          </PopoverContent>
                                        </Popover>
                                      </div>
                                    </div>

                                    {/* Weekday circles (for week unit) — like Google Calendar */}
                                    {newRuleRepeatUnit === "week" && (
                                      <div className="space-y-2">
                                        <span className="text-sm font-medium text-gray-700">Repeat on</span>
                                        <div className="flex gap-1.5">
                                          {[0, 1, 2, 3, 4, 5, 6].map((day) => {
                                            const isSelected = newRuleWeekdays.includes(day);
                                            return (
                                              <button
                                                key={day}
                                                type="button"
                                                onClick={() => {
                                                  setNewRuleWeekdays(prev => {
                                                    if (isSelected && prev.length > 1) return prev.filter(d => d !== day);
                                                    if (!isSelected) return [...prev, day];
                                                    return prev;
                                                  });
                                                }}
                                                className={cn(
                                                  "h-9 w-9 rounded-full text-[12px] font-semibold transition-all",
                                                  isSelected
                                                    ? "bg-gray-900 text-white shadow-sm"
                                                    : "bg-white border border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700"
                                                )}
                                              >
                                                {WEEKDAY_LETTERS[day]}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}

                                    {/* Month mode dropdown (for month unit) — like Google Calendar */}
                                    {newRuleRepeatUnit === "month" && (
                                      <Popover open={monthModeDropdownOpen} onOpenChange={setMonthModeDropdownOpen}>
                                        <PopoverTrigger asChild>
                                          <button
                                            type="button"
                                            className="h-9 px-3 rounded-lg border border-[#E4E7EB] bg-white flex items-center gap-2 text-sm font-medium text-gray-700 hover:border-gray-300 transition-colors"
                                          >
                                            {newRuleMonthMode === "day_of_month"
                                              ? `Monthly on day ${refDay}`
                                              : `Monthly on ${formatNthWeekday(refNth.n, refNth.weekday)}`}
                                            <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
                                          </button>
                                        </PopoverTrigger>
                                        <PopoverContent className="!w-auto min-w-0 max-w-[280px] p-1.5" align="start" style={{ width: 'fit-content' }}>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setNewRuleMonthMode("day_of_month");
                                              setNewRuleMonthDays([refDay]);
                                              setMonthModeDropdownOpen(false);
                                            }}
                                            className={cn(
                                              "w-full text-left px-3 py-1.5 rounded-md text-sm transition-colors",
                                              newRuleMonthMode === "day_of_month"
                                                ? "bg-gray-100 text-gray-900 font-medium"
                                                : "text-gray-600 hover:bg-gray-50"
                                            )}
                                          >
                                            Monthly on day {refDay}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setNewRuleMonthMode("nth_weekday");
                                              setMonthModeDropdownOpen(false);
                                            }}
                                            className={cn(
                                              "w-full text-left px-3 py-1.5 rounded-md text-sm transition-colors",
                                              newRuleMonthMode === "nth_weekday"
                                                ? "bg-gray-100 text-gray-900 font-medium"
                                                : "text-gray-600 hover:bg-gray-50"
                                            )}
                                          >
                                            Monthly on {formatNthWeekday(refNth.n, refNth.weekday)}
                                          </button>
                                        </PopoverContent>
                                      </Popover>
                                    )}

                                    {/* Ends section — like Google Calendar */}
                                    <div className="space-y-3">
                                      <span className="text-sm font-medium text-gray-700">Ends</span>
                                      <div className="space-y-2.5">
                                        {/* Never */}
                                        <button
                                          type="button"
                                          onClick={() => setNewRuleEndsMode("never")}
                                          className="flex items-center gap-3 w-full text-left"
                                        >
                                          <div className={cn(
                                            "h-[18px] w-[18px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors",
                                            newRuleEndsMode === "never" ? "border-gray-900" : "border-gray-300"
                                          )}>
                                            {newRuleEndsMode === "never" && <div className="h-2.5 w-2.5 rounded-full bg-gray-900" />}
                                          </div>
                                          <span className="text-sm text-gray-700">Never</span>
                                        </button>

                                        {/* On date */}
                                        <div className="flex items-center gap-3">
                                          <button
                                            type="button"
                                            onClick={() => setNewRuleEndsMode("on_date")}
                                            className="flex items-center gap-3"
                                          >
                                            <div className={cn(
                                              "h-[18px] w-[18px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors",
                                              newRuleEndsMode === "on_date" ? "border-gray-900" : "border-gray-300"
                                            )}>
                                              {newRuleEndsMode === "on_date" && <div className="h-2.5 w-2.5 rounded-full bg-gray-900" />}
                                            </div>
                                            <span className="text-sm text-gray-700">On</span>
                                          </button>
                                          <Popover>
                                            <PopoverTrigger asChild>
                                              <button
                                                type="button"
                                                onClick={() => setNewRuleEndsMode("on_date")}
                                                className={cn(
                                                  "h-8 px-3 rounded-lg border border-[#E4E7EB] bg-white text-sm transition-colors",
                                                  newRuleEndsMode === "on_date" ? "text-gray-900 font-medium" : "text-gray-400"
                                                )}
                                              >
                                                {newRuleEndDate ? format(newRuleEndDate, "MMM d, yyyy") : format(addDays(new Date(), 90), "MMM d, yyyy")}
                                              </button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0" align="start">
                                              <CalendarComponent
                                                mode="single"
                                                selected={newRuleEndDate}
                                                onSelect={(date) => {
                                                  setNewRuleEndDate(date || undefined);
                                                  setNewRuleEndsMode("on_date");
                                                }}
                                                initialFocus
                                              />
                                            </PopoverContent>
                                          </Popover>
                                        </div>

                                        {/* After N occurrences */}
                                        <div className="flex items-center gap-3">
                                          <button
                                            type="button"
                                            onClick={() => setNewRuleEndsMode("after_count")}
                                            className="flex items-center gap-3"
                                          >
                                            <div className={cn(
                                              "h-[18px] w-[18px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors",
                                              newRuleEndsMode === "after_count" ? "border-gray-900" : "border-gray-300"
                                            )}>
                                              {newRuleEndsMode === "after_count" && <div className="h-2.5 w-2.5 rounded-full bg-gray-900" />}
                                            </div>
                                            <span className="text-sm text-gray-700">After</span>
                                          </button>
                                          <Input
                                            type="number"
                                            min="1"
                                            max="999"
                                            value={newRuleEndAfterCount}
                                            onFocus={() => setNewRuleEndsMode("after_count")}
                                            onChange={(e) => {
                                              setNewRuleEndAfterCount(Math.max(1, parseInt(e.target.value) || 1));
                                              setNewRuleEndsMode("after_count");
                                            }}
                                            className={cn(
                                              "w-14 h-8 text-center text-sm border-[#E4E7EB] rounded-lg bg-white",
                                              newRuleEndsMode === "after_count" ? "font-medium" : "text-gray-400"
                                            )}
                                          />
                                          <span className={cn(
                                            "text-sm",
                                            newRuleEndsMode === "after_count" ? "text-gray-700" : "text-gray-400"
                                          )}>occurrences</span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
                                    <Button type="button" variant="ghost" size="sm" onClick={() => {
                                      if (customSnapshot) {
                                        setNewRuleSchedulePreset(customSnapshot.preset);
                                        setNewRuleRepeatEvery(customSnapshot.repeatEvery);
                                        setNewRuleRepeatUnit(customSnapshot.repeatUnit);
                                        setNewRuleWeekdays(customSnapshot.weekdays);
                                        setNewRuleMonthDays(customSnapshot.monthDays);
                                        setNewRuleMonthMode(customSnapshot.monthMode);
                                        setNewRuleEndsMode(customSnapshot.endsMode);
                                        setNewRuleEndDate(customSnapshot.endDate);
                                        setNewRuleEndAfterCount(customSnapshot.endAfterCount);
                                      }
                                      setCustomRecurrenceOpen(false);
                                    }}>Cancel</Button>
                                    <Button type="button" variant="dark" size="sm" onClick={() => setCustomRecurrenceOpen(false)}>Done</Button>
                                  </div>
                                </DialogContent>
                              </Dialog>

                              {/* Start date picker */}
                              <div className="space-y-2 mt-1">
                                <Label className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Start Date</Label>
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <button
                                      type="button"
                                      className={cn(
                                        "w-full h-10 px-3.5 rounded-xl border border-[#E4E7EB] bg-white flex items-center gap-2.5 text-left hover:border-gray-300 transition-colors",
                                        !newRuleStartDate && "text-gray-400"
                                      )}
                                    >
                                      <CalendarDays className="h-4 w-4 text-gray-400 shrink-0" />
                                      <span className="text-sm font-medium">
                                        {newRuleStartDate ? format(newRuleStartDate, "MMMM d, yyyy") : "Select start date"}
                                      </span>
                                    </button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-auto p-0" align="start">
                                    <CalendarComponent
                                      mode="single"
                                      selected={newRuleStartDate}
                                      onSelect={(date) => setNewRuleStartDate(date || undefined)}
                                      initialFocus
                                    />
                                  </PopoverContent>
                                </Popover>
                              </div>

                              {/* Payout preview */}
                              {(() => {
                                const start = newRuleStartDate || new Date();
                                const today = startOfDay(start);
                                const upcoming: { date: Date; label: string }[] = [];

                                // Resolve mode from preset or custom settings
                                let mode: "day" | "week" | "month" | "year";
                                let interval: number;
                                let weekdays: number[];
                                let monthDays: number[];
                                let monthMode: "day_of_month" | "nth_weekday" = "day_of_month";

                                switch (newRuleSchedulePreset) {
                                  case "daily":
                                    mode = "day"; interval = 1; weekdays = []; monthDays = [];
                                    break;
                                  case "weekly":
                                    mode = "week"; interval = 1; weekdays = [refWeekday]; monthDays = [];
                                    break;
                                  case "monthly_day":
                                    mode = "month"; interval = 1; weekdays = []; monthDays = [refDay]; monthMode = "day_of_month";
                                    break;
                                  case "monthly_nth":
                                    mode = "month"; interval = 1; weekdays = []; monthDays = []; monthMode = "nth_weekday";
                                    break;
                                  case "every_weekday":
                                    mode = "week"; interval = 1; weekdays = [1, 2, 3, 4, 5]; monthDays = [];
                                    break;
                                  case "custom":
                                  default:
                                    mode = newRuleRepeatUnit;
                                    interval = newRuleRepeatEvery;
                                    weekdays = newRuleWeekdays;
                                    monthDays = newRuleMonthDays;
                                    monthMode = newRuleMonthMode;
                                    break;
                                }

                                if (mode === "day") {
                                  let cursor = new Date(today);
                                  while (upcoming.length < 3) {
                                    upcoming.push({ date: new Date(cursor), label: format(cursor, "EEEE") });
                                    cursor = addDays(cursor, interval);
                                  }
                                } else if (mode === "week") {
                                  const days = [...weekdays].sort((a, b) => a - b);
                                  let cursor = new Date(today);
                                  let weekIndex = 0;
                                  while (upcoming.length < 3 && cursor < addDays(today, 365)) {
                                    if (days.includes(getDay(cursor))) {
                                      if (weekIndex % interval === 0) {
                                        upcoming.push({ date: new Date(cursor), label: WEEKDAY_LABELS_FULL[getDay(cursor)] });
                                      }
                                    }
                                    cursor = addDays(cursor, 1);
                                    if (getDay(cursor) === 0) weekIndex++;
                                  }
                                } else if (mode === "month") {
                                  if (monthMode === "nth_weekday") {
                                    const { n: nthN, weekday: nthW } = refNth;
                                    for (let m = 0; m < 36 && upcoming.length < 3; m++) {
                                      if (m % interval !== 0) continue;
                                      const year = today.getFullYear();
                                      const mo = today.getMonth() + m;
                                      const actualYear = year + Math.floor(mo / 12);
                                      const actualMonth = mo % 12;
                                      // Find the Nth weekday of that month
                                      let count = 0;
                                      for (let d = 1; d <= 31; d++) {
                                        const candidate = new Date(actualYear, actualMonth, d);
                                        if (candidate.getMonth() !== actualMonth) break;
                                        if (getDay(candidate) === nthW) {
                                          count++;
                                          if (count === nthN && candidate >= today) {
                                            upcoming.push({ date: candidate, label: `${formatNthWeekday(nthN, nthW)}` });
                                            break;
                                          }
                                        }
                                      }
                                    }
                                  } else {
                                    const days = [...monthDays].sort((a, b) => a - b);
                                    for (let m = 0; m < 36 && upcoming.length < 3; m++) {
                                      if (m % interval !== 0) continue;
                                      const year = today.getFullYear();
                                      const mo = today.getMonth() + m;
                                      const actualYear = year + Math.floor(mo / 12);
                                      const actualMonth = mo % 12;
                                      const daysInMonth = new Date(actualYear, actualMonth + 1, 0).getDate();
                                      for (const day of days) {
                                        const clamped = Math.min(day, daysInMonth);
                                        const candidate = new Date(actualYear, actualMonth, clamped);
                                        if (candidate >= today && upcoming.length < 3) {
                                          upcoming.push({ date: candidate, label: `${ordinal(day)} of month` });
                                        }
                                      }
                                    }
                                  }
                                } else if (mode === "year") {
                                  for (let y = 0; y < 5 && upcoming.length < 3; y++) {
                                    const candidate = new Date(today.getFullYear() + y, today.getMonth(), today.getDate());
                                    if (candidate >= today) {
                                      upcoming.push({ date: candidate, label: format(candidate, "MMMM d") });
                                    }
                                  }
                                }

                                if (upcoming.length === 0) return null;
                                return (
                                  <div className="space-y-2 mt-1">
                                    <Label className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Upcoming payouts</Label>
                                    <div className="rounded-xl bg-gray-50 border border-[#E4E7EB] overflow-hidden divide-y divide-[#E4E7EB]">
                                      {upcoming.map((item, i) => {
                                        const isFirst = i === 0;
                                        const daysUntil = Math.ceil((item.date.getTime() - startOfDay(new Date()).getTime()) / (1000 * 60 * 60 * 24));
                                        const daysLabel = daysUntil === 0 ? "Today" : daysUntil === 1 ? "Tomorrow" : `In ${daysUntil} days`;
                                        return (
                                          <div key={i} className={cn(
                                            "flex items-center justify-between px-3.5 py-3",
                                            isFirst ? "bg-white" : "bg-gray-50/50"
                                          )}>
                                            <div className="flex items-center gap-3">
                                              <div className={cn(
                                                "h-1.5 w-1.5 rounded-full shrink-0",
                                                isFirst ? "bg-blue-500" : "bg-gray-300"
                                              )} />
                                              <div>
                                                <span className={cn(
                                                  "text-sm font-medium block leading-tight",
                                                  isFirst ? "text-gray-900" : "text-gray-500"
                                                )}>
                                                  {format(item.date, "EEE, MMM d, yyyy")}
                                                </span>
                                                <span className="text-[11px] text-gray-400 leading-tight">{item.label}</span>
                                              </div>
                                            </div>
                                            <span className={cn(
                                              "text-xs font-medium shrink-0",
                                              isFirst ? "text-blue-500" : "text-gray-400"
                                            )}>
                                              {daysLabel}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })()}
                            </>
                          );
                        })()}

                        {/* Add Rule button */}
                        <Button
                          type="button"
                          variant="dark"
                          size="sm"
                          className="w-full h-10 rounded-xl text-[13px] font-semibold"
                          disabled={!newRuleAmount || newRuleAmount <= 0}
                          onClick={() => {
                            const refDate = newRuleStartDate || new Date();
                            const refDay = refDate.getDate();
                            const refWeekday = getDay(refDate);
                            const refNth = getNthWeekdayInfo(refDate);

                            const endFields = {
                              endMode: newRuleEndsMode,
                              endDate: newRuleEndsMode === "on_date" && newRuleEndDate ? format(newRuleEndDate, "yyyy-MM-dd") : undefined,
                              endAfterCount: newRuleEndsMode === "after_count" ? newRuleEndAfterCount : undefined,
                            };

                            const scheduleFields = newRuleType === "recurring" ? (() => {
                              switch (newRuleSchedulePreset) {
                                case "daily":
                                  return { schedule: "custom_weekdays" as const, frequency: "weekly" as const, repeatEvery: 1, repeatUnit: "day" as const };
                                case "weekly":
                                  return { schedule: "custom_weekdays" as const, weekdays: [refWeekday], frequency: "weekly" as const, repeatEvery: 1, repeatUnit: "week" as const };
                                case "monthly_day":
                                  return { schedule: "custom_month_days" as const, monthDays: [refDay], frequency: "monthly" as const, repeatEvery: 1, repeatUnit: "month" as const, monthMode: "day_of_month" as const };
                                case "monthly_nth":
                                  return { schedule: "custom_month_days" as const, frequency: "monthly" as const, repeatEvery: 1, repeatUnit: "month" as const, monthMode: "nth_weekday" as const, nthWeekday: { n: refNth.n, weekday: refNth.weekday } };
                                case "every_weekday":
                                  return { schedule: "custom_weekdays" as const, weekdays: [1, 2, 3, 4, 5], frequency: "weekly" as const, repeatEvery: 1, repeatUnit: "week" as const };
                                case "custom":
                                default:
                                  if (newRuleRepeatUnit === "day") {
                                    return { schedule: "custom_weekdays" as const, frequency: "weekly" as const, repeatEvery: newRuleRepeatEvery, repeatUnit: "day" as const };
                                  } else if (newRuleRepeatUnit === "week") {
                                    return { schedule: "custom_weekdays" as const, weekdays: newRuleWeekdays, frequency: "weekly" as const, repeatEvery: newRuleRepeatEvery, repeatUnit: "week" as const };
                                  } else if (newRuleRepeatUnit === "month") {
                                    if (newRuleMonthMode === "nth_weekday") {
                                      return { schedule: "custom_month_days" as const, frequency: "monthly" as const, repeatEvery: newRuleRepeatEvery, repeatUnit: "month" as const, monthMode: "nth_weekday" as const, nthWeekday: { n: refNth.n, weekday: refNth.weekday } };
                                    }
                                    return { schedule: "custom_month_days" as const, monthDays: newRuleMonthDays.length > 0 ? newRuleMonthDays : [refDay], frequency: "monthly" as const, repeatEvery: newRuleRepeatEvery, repeatUnit: "month" as const, monthMode: "day_of_month" as const };
                                  } else {
                                    return { schedule: "custom_month_days" as const, frequency: "monthly" as const, repeatEvery: newRuleRepeatEvery, repeatUnit: "year" as const };
                                  }
                              }
                            })() : {};

                            const newRule: PayoutRule = {
                              id: crypto.randomUUID(),
                              type: newRuleType,
                              amount: newRuleAmount,
                              startDate: newRuleStartDate ? format(newRuleStartDate, "yyyy-MM-dd") : undefined,
                              ...scheduleFields,
                              ...endFields,
                            };
                            setPayoutRules(prev => [...prev, newRule]);
                            setIsAddingRule(false);
                            setNewRuleType(null);
                            setNewRuleAmount(0);
                            setNewRuleStartDate(undefined);
                            setNewRuleSchedulePreset("monthly_day");
                            setNewRuleRepeatEvery(1);
                            setNewRuleRepeatUnit("week");
                            setNewRuleWeekdays([1]);
                            setNewRuleMonthDays([1]);
                            setNewRuleMonthMode("day_of_month");
                            setNewRuleEndsMode("never");
                            setNewRuleEndDate(undefined);
                            setNewRuleEndAfterCount(13);
                          }}
                        >
                          Add Rule
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </TabsContent>
            </div>
          </Tabs>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-between shrink-0">
            {hasUnsavedChanges ? (
              <p className="text-xs text-amber-600 font-medium">Unsaved changes</p>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={handleCloseDialog} disabled={saving}>
                Cancel
              </Button>
              <Button
                variant="dark"
                size="sm"
                onClick={() => { void handleSaveMember(); }}
                disabled={saving || isSyntheticOwner}
              >
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Changes'
                )}
              </Button>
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

      {/* Remove Member Confirmation */}
      <AlertDialog open={!!memberToRemove} onOpenChange={(open) => !open && setMemberToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove team member</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove this member from the project? They will lose access to all project resources.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setMemberToRemove(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (memberToRemove) {
                  handleRemoveMember(memberToRemove);
                  setMemberToRemove(null);
                }
              }}
              className="bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Promote to Admin Confirmation */}
      <AlertDialog open={showAdminConfirm} onOpenChange={setShowAdminConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {editingMember ? `Make ${getDisplayName(editingMember)} an admin?` : "Make this member an admin?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Admins can manage project settings, billing, team members, and other high-impact permissions. Only make someone an admin if you fully trust them with these controls.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setShowAdminConfirm(false);
              }}
              className="h-8 px-4 text-sm"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowAdminConfirm(false);
                void handleSaveMember(true);
              }}
              className="bg-black text-white hover:bg-black/90 focus-visible:ring-black h-8 px-4 text-sm"
            >
              Yes, make admin
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Roles Management Dialog */}
      <Dialog open={showRolesDialog} onOpenChange={setShowRolesDialog}>
        <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">Permission Templates</DialogTitle>
          <DialogDescription className="sr-only">Create reusable permission templates to quickly assign roles to team members.</DialogDescription>

          {/* Header */}
          <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="h-4 w-4 text-gray-500" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-gray-900">Permission Templates</h2>
              <p className="text-sm text-gray-500">Create and manage reusable templates</p>
            </div>
          </div>

          {/* Content */}
          <div className="px-5 py-4">
            {rolesLoading ? (
              <div className="space-y-3 px-5 py-4">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-lg" />
                ))}
              </div>
            ) : roleTemplates.length === 0 ? (
              <div className="text-center py-8">
                <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
                  <SlidersHorizontal className="h-4 w-4 text-gray-500" />
                </div>
                <p className="text-sm font-medium text-gray-900 mb-1">No roles yet</p>
                <p className="text-xs text-gray-500 mb-4">Create a template to get started</p>
                <TemplateManagementDialog projectId={projectId} onSaved={loadRoleTemplates} />
              </div>
            ) : (
              <div className="space-y-1">
                {roleTemplates.map((template) => {
                  const tier = template.permissions?.role_tier || 'member';
                  const permCount = Object.entries(template.permissions || {}).filter(([key, value]) => value === true && key.startsWith('can_')).length;
                  return (
                    <div key={template.role} className="flex items-center rounded-xl hover:bg-gray-50 transition-colors">
                      <div className="flex-1 flex items-center gap-3 px-3 py-2.5">
                        {tier === 'member' ? <Users className="h-4 w-4 text-gray-400" /> :
                          tier === 'guest' ? <User className="h-4 w-4 text-gray-400" /> :
                            <Users className="h-4 w-4 text-gray-400" />}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{template.role}</p>
                          <p className="text-xs text-gray-500">
                            {tier === 'member' ? 'Member' : tier === 'guest' ? 'Guest' : 'Member'} · {permCount} permissions
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 px-3">
                        <TemplateManagementDialog
                          projectId={projectId}
                          mode="edit"
                          existingTemplate={template}
                          onSaved={loadRoleTemplates}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => handleDeleteTemplate(template.role)}
                          disabled={deletingRoleId === template.role}
                        >
                          {deletingRoleId === template.role ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4 text-gray-400 hover:text-red-500" />
                          )}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-between">
            <Button variant="ghost" size="sm" onClick={() => setShowRolesDialog(false)}>
              Close
            </Button>
            {roleTemplates.length > 0 && (
              <TemplateManagementDialog projectId={projectId} onSaved={loadRoleTemplates} />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
