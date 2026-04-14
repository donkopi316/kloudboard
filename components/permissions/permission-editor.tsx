"use client";

import { useState, useCallback } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  ChevronRight,
  ChevronDown,
  Lock,
  Home,
  MessageSquare,
  CalendarDays,
  FolderOpen,
  LineChart,
  SlidersHorizontal,
  Users,
  FileText,
  Wallet,
  Info,
  Hash,
  MessageCircle,
} from "lucide-react";
import { BoardIcon } from "@/components/icons/board-icon";
import {
  PermissionKey,
  RoleTier,
  Permissions,
  PartialPermissions,
  isPermissionAvailableForTier,
} from "@/lib/permissions";
import {
  CHANNEL_PERMISSION_KEYS,
  CHANNEL_PERMISSION_META,
  DEFAULT_CHANNEL_PERMISSIONS,
  type ChannelPermissionKey,
} from "@/lib/permissions/chat-channel-permissions";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

// DM and board access configuration types used across settings UI
export type DmAccessMode = "none" | "all" | "specific";
export type BoardAccessMode = "all" | "assigned" | "label";

/** Re-export for backward compat; use canonical keys so chat page and permission editor stay in sync. */
export const DEFAULT_CHANNEL_PERMS: Record<string, boolean> = DEFAULT_CHANNEL_PERMISSIONS as Record<string, boolean>;

interface ChannelInfo {
  id: string;
  name: string;
  type: string;
}

interface DriveItemInfo {
  id: string;
  name: string;
  type: "file" | "folder" | "doc";
  mime_type?: string;
  parent_id?: string | null;
}

// Per-channel permission items derived from canonical chat-channel-permissions (same keys used on chat page)
const CHANNEL_PERM_ITEMS: { key: ChannelPermissionKey; label: string }[] = CHANNEL_PERMISSION_KEYS.map(
  (key) => ({ key, label: CHANNEL_PERMISSION_META[key].label })
);

interface PermissionEditorProps {
  permissions: Partial<Permissions>;
  tier: RoleTier;
  onChange: (key: PermissionKey, value: boolean) => void;
  onBulkChange?: (updates: PartialPermissions) => void;
  disabled?: boolean;
  channels?: ChannelInfo[];
  channelPermissions?: Record<string, Record<string, boolean>>;
  onChannelToggle?: (channelId: string, enabled: boolean) => void;
  onChannelPermChange?: (channelId: string, permKey: string, value: boolean) => void;
  onBulkChannelToggle?: (enabled: boolean) => void;
  /** Drive files/folders available for guest access control */
  driveItems?: DriveItemInfo[];
  /** Set of file/folder IDs the guest has access to */
  guestFileIds?: Set<string>;
  onDriveItemToggle?: (itemId: string, enabled: boolean) => void;
  onBulkDriveToggle?: (enabled: boolean) => void;
  /** DM access control for guests */
  dmAccessMode?: DmAccessMode;
  onDmAccessModeChange?: (mode: DmAccessMode) => void;
  /** Members the guest can DM (when mode is "specific") */
  dmAllowedMemberIds?: Set<string>;
  onDmMemberToggle?: (memberId: string, enabled: boolean) => void;
  /** Team members list for the DM member picker */
  teamMembers?: {
    id: string;
    email?: string;
    full_name?: string;
    avatar_url?: string | null;
  }[];
  /** Board card visibility mode for guests */
  boardAccessMode?: BoardAccessMode;
  onBoardAccessModeChange?: (mode: BoardAccessMode) => void;
  /** Labels available on the board for filtering */
  boardLabels?: {
    id: string;
    name: string;
    color: string;
  }[];
  /** Label IDs the guest can see cards for (when mode is "label") */
  guestLabelIds?: Set<string>;
  onBoardLabelToggle?: (labelId: string, enabled: boolean) => void;
}

interface PermItem {
  key: PermissionKey;
  label: string;
  description?: string;
  section: 'viewing' | 'actions';
}

interface PageConfig {
  id: string;
  label: string;
  icon: any;
  accessKey: PermissionKey;
  permissions: PermItem[];
}

const PAGES: PageConfig[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: Home,
    accessKey: "page_dashboard",
    permissions: [
      { key: "dashboard_view_stats", label: "View stat cards", description: "See the overview stat cards: Total Followers, Total Content, Total Views, and Likes", section: "viewing" },
      { key: "dashboard_view_analytics", label: "View analytics chart", description: "See the analytics chart with metric tabs (Followers, Views, Likes, Watch Hours) and time filters", section: "viewing" },
      { key: "dashboard_view_inbox", label: "View inbox", description: "See the inbox sidebar with overdue items, due-soon reminders, and task notifications", section: "viewing" },
      { key: "dashboard_view_platforms", label: "View platform performance", description: "See the connected platform performance table with followers, content, and views per channel", section: "viewing" },
      { key: "dashboard_view_revenue", label: "View revenue", description: "See revenue figures in the platform performance stats", section: "viewing" },
      { key: "dashboard_export_reports", label: "Export reports", description: "Download dashboard data as CSV or PDF reports", section: "actions" },
      { key: "dashboard_manage_channels", label: "Manage channels", description: "Connect and disconnect social media platforms via the Manage Channels button", section: "actions" },
      { key: "dashboard_refresh_stats", label: "Refresh stats", description: "Refresh platform statistics using the Refresh button", section: "actions" },
    ],
  },
  {
    id: "board",
    label: "Board",
    icon: BoardIcon,
    accessKey: "page_board",
    permissions: [
      { key: "board_create_video", label: "Create new items", description: "Add new cards to the board in any stage", section: "actions" },
      { key: "board_edit_video", label: "Edit item details", description: "Modify titles, descriptions, labels, and other item fields", section: "actions" },
      { key: "board_delete_video", label: "Delete items", description: "Permanently remove items from the board", section: "actions" },
      { key: "board_move_video", label: "Move between stages", description: "Drag or move items from one stage column to another", section: "actions" },
      { key: "board_assign_members", label: "Assign team members", description: "Add or remove team members assigned to board items", section: "actions" },
      { key: "board_complete_video", label: "Mark as complete", description: "Mark items as finished and move them to the completed state", section: "actions" },
      { key: "board_archive_video", label: "Archive items", description: "Archive items to remove them from the active board view", section: "actions" },
      { key: "board_duplicate_video", label: "Duplicate items", description: "Create a copy of an existing board item", section: "actions" },
      { key: "board_set_deadlines", label: "Set deadlines", description: "Add or change due dates on board items", section: "actions" },
      { key: "board_set_priority", label: "Set priority", description: "Set the priority level (low, medium, high) on items", section: "actions" },
      { key: "board_manage_stages", label: "Manage board stages", description: "Create, rename, reorder, or delete stage columns on the board", section: "actions" },
      { key: "board_bulk_actions", label: "Bulk actions", description: "Select and perform actions on multiple board items at once", section: "actions" },
      { key: "board_add_comments", label: "Add comments", description: "Post comments and notes on board items", section: "actions" },
      { key: "board_manage_files", label: "Manage files", description: "Upload, view, and remove file attachments on board items", section: "actions" },
    ],
  },
  {
    id: "templates",
    label: "Templates",
    icon: FileText,
    accessKey: "page_templates",
    permissions: [
      { key: "templates_view", label: "View templates", description: "Browse available board templates", section: "viewing" },
      { key: "templates_apply", label: "Apply templates", description: "Use a template to set up a new board with predefined stages", section: "actions" },
      { key: "templates_create", label: "Create templates", description: "Save a board layout as a reusable template", section: "actions" },
      { key: "templates_edit", label: "Edit templates", description: "Modify existing template stages and configuration", section: "actions" },
      { key: "templates_delete", label: "Delete templates", description: "Permanently remove templates from the project", section: "actions" },
    ],
  },
  {
    id: "economy",
    label: "Economy",
    icon: LineChart,
    accessKey: "page_economy",
    permissions: [
      { key: "economy_view_overview", label: "View financial overview", description: "See the main economy dashboard with summary cards and totals", section: "viewing" },
      { key: "economy_view_income", label: "View income", description: "See all income entries and the total income stat card", section: "viewing" },
      { key: "economy_view_expenses", label: "View expenses", description: "See all expense entries and the total expenses stat card", section: "viewing" },
      { key: "economy_view_chart", label: "View financial chart", description: "See the income vs. expenses chart over time", section: "viewing" },
      { key: "economy_view_subscriptions", label: "View subscriptions", description: "See the active subscriptions panel in the economy sidebar", section: "viewing" },
      { key: "economy_view_activity", label: "View recent activity", description: "See the recent transactions and activity feed", section: "viewing" },
      { key: "economy_view_payouts", label: "View all payouts", description: "See all team member payout history and pending payouts", section: "viewing" },
      { key: "economy_view_team_earnings", label: "View team earnings", description: "See how much each team member has earned", section: "viewing" },
      { key: "economy_view_upcoming", label: "View recurring expenses on calendar", description: "See upcoming subscription renewals and recurring expenses on the calendar", section: "viewing" },
      { key: "economy_add_income", label: "Add income entries", description: "Create new income records with amount, category, and date", section: "actions" },
      { key: "economy_add_expense", label: "Add expense entries", description: "Create new expense records with amount, category, and date", section: "actions" },
      { key: "economy_add_payout", label: "Add payouts", description: "Create new payout entries for team members", section: "actions" },
      { key: "economy_edit_entries", label: "Edit entries", description: "Modify existing income and expense records", section: "actions" },
      { key: "economy_delete_entries", label: "Delete entries", description: "Permanently remove income and expense records", section: "actions" },
      { key: "economy_approve_payouts", label: "Approve payouts", description: "Approve pending payout requests from team members", section: "actions" },
      { key: "economy_reject_payouts", label: "Reject payouts", description: "Reject pending payout requests with a reason", section: "actions" },
      { key: "economy_execute_payouts", label: "Execute payouts", description: "Process approved payouts and send payments", section: "actions" },
      { key: "economy_set_rates", label: "Set payout rates", description: "Define per-task or hourly payout rates for team members", section: "actions" },
      { key: "economy_export_data", label: "Export financial data", description: "Download income, expenses, and payout data as CSV", section: "actions" },
      { key: "economy_share_analytics", label: "Share analytics", description: "Share financial charts and reports with others", section: "actions" },
    ],
  },
  {
    id: "wallet",
    label: "My Earnings",
    icon: Wallet,
    accessKey: "page_wallet",
    permissions: [
      { key: "economy_view_wallet", label: "View personal earnings", description: "See your own earnings balance and payout information", section: "viewing" },
      { key: "wallet_view_stats", label: "View earnings stats", description: "See stat cards with total earned, pending, and paid out amounts", section: "viewing" },
      { key: "wallet_view_chart", label: "View earnings chart", description: "See a chart of your earnings over time", section: "viewing" },
      { key: "wallet_view_tasks", label: "View completed tasks", description: "See which completed tasks contributed to your earnings", section: "viewing" },
      { key: "wallet_view_history", label: "View payment history", description: "See a log of all past payouts and payment statuses", section: "viewing" },
      { key: "economy_request_payout", label: "Request payouts", description: "Submit a payout request for your earned balance", section: "actions" },
    ],
  },
  {
    id: "chat",
    label: "Chat",
    icon: MessageSquare,
    accessKey: "page_chat",
    permissions: [
      { key: "chat_create_channels", label: "Create channels", description: "Create new chat channels for the team", section: "viewing" },
      { key: "chat_manage_permissions", label: "Manage channel permissions", description: "Edit per-channel permission overrides", section: "viewing" },
      { key: "chat_send_messages", label: "Send messages", description: "Write and send messages in chat channels", section: "actions" },
      { key: "chat_send_attachments", label: "Send attachments", description: "Upload and share files, images, and documents in chat", section: "actions" },
      { key: "chat_start_threads", label: "Start threads", description: "Create threaded replies on messages for focused discussions", section: "actions" },
      { key: "chat_delete_own_messages", label: "Delete own messages", description: "Remove messages you have sent", section: "actions" },
      { key: "chat_delete_any_message", label: "Delete any message", description: "Remove any message in a channel, including those from other members", section: "actions" },
      { key: "chat_mention_everyone", label: "Mention @everyone", description: "Use @everyone to notify all channel members at once", section: "actions" },
      { key: "chat_pin_messages", label: "Pin messages", description: "Pin important messages to the top of a channel for easy reference", section: "actions" },
      { key: "chat_manage_channels", label: "Edit/delete channels", description: "Rename, archive, or delete existing chat channels", section: "actions" },
    ],
  },
  {
    id: "team",
    label: "Team",
    icon: Users,
    accessKey: "page_team",
    permissions: [
      { key: "team_view_members", label: "View team members", description: "See the list of all project members and their roles", section: "viewing" },
      { key: "team_view_roles", label: "View roles", description: "See the list of roles and their permission configurations", section: "viewing" },
      { key: "team_view_invitations", label: "View invitations", description: "See pending invitations that have been sent", section: "viewing" },
      { key: "team_invite_members", label: "Invite new members", description: "Send email invitations to add people to the project", section: "actions" },
      { key: "team_remove_members", label: "Remove members", description: "Remove existing members from the project", section: "actions" },
      { key: "team_change_roles", label: "Edit member permissions", description: "Change a member's role and customize their permissions", section: "actions" },
      { key: "team_create_roles", label: "Create roles", description: "Create new custom roles for the project", section: "actions" },
      { key: "team_edit_roles", label: "Edit roles", description: "Modify existing role names and permission settings", section: "actions" },
      { key: "team_delete_roles", label: "Delete roles", description: "Remove custom roles from the project", section: "actions" },
      { key: "team_cancel_invitations", label: "Cancel invitations", description: "Revoke pending invitations before they are accepted", section: "actions" },
      { key: "team_resend_invitations", label: "Resend invitations", description: "Send invitation emails again to pending invitees", section: "actions" },
    ],
  },
  {
    id: "calendar",
    label: "Calendar",
    icon: CalendarDays,
    accessKey: "page_calendar",
    permissions: [
      { key: "calendar_view_schedule", label: "View schedule", description: "See events and meetings on the calendar", section: "viewing" },
      { key: "calendar_view_subscriptions", label: "View subscriptions", description: "See subscription renewal dates on the calendar", section: "viewing" },
      { key: "calendar_view_expenses", label: "View expenses", description: "See expense entries displayed on their dates in the calendar", section: "viewing" },
      { key: "calendar_view_deadlines", label: "View deadlines", description: "See board item deadlines shown on the calendar", section: "viewing" },
      { key: "calendar_create_events", label: "Create events", description: "Add new events and meetings to the calendar", section: "actions" },
      { key: "calendar_edit_events", label: "Edit events", description: "Modify existing event details, times, and participants", section: "actions" },
      { key: "calendar_delete_events", label: "Delete events", description: "Remove events from the calendar", section: "actions" },
      { key: "calendar_manage_publishing", label: "Manage publishing", description: "Schedule and manage content publishing dates on the calendar", section: "actions" },
    ],
  },
  {
    id: "drive",
    label: "Drive",
    icon: FolderOpen,
    accessKey: "page_drive",
    permissions: [
      { key: "drive_view_files", label: "View files", description: "Browse and preview files stored in the project drive", section: "viewing" },
      { key: "drive_download_files", label: "Download files", description: "Download files from the drive to your device", section: "actions" },
      { key: "drive_upload_files", label: "Upload files", description: "Upload new files and assets to the project drive", section: "actions" },
      { key: "drive_delete_files", label: "Delete files", description: "Permanently remove files from the drive", section: "actions" },
      { key: "drive_create_folders", label: "Create folders", description: "Create new folders to organize files", section: "actions" },
      { key: "drive_manage_folders", label: "Manage folders", description: "Rename, move, or delete folders in the drive", section: "actions" },
      { key: "drive_share_files", label: "Share files externally", description: "Generate shareable links to give external access to files", section: "actions" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    icon: SlidersHorizontal,
    accessKey: "page_settings",
    permissions: [
      { key: "settings_view_project", label: "View project settings", description: "See project configuration and general settings", section: "viewing" },
      { key: "settings_edit_project", label: "Edit project settings", description: "Change project name, description, and general settings", section: "actions" },
      { key: "settings_manage_branding", label: "Manage branding", description: "Upload logos and customize the project's visual identity", section: "actions" },
      { key: "settings_manage_integrations", label: "Manage integrations", description: "Connect and configure third-party services and integrations", section: "actions" },
      { key: "settings_manage_api", label: "Manage API keys", description: "Create, view, and revoke API access keys", section: "actions" },
      { key: "settings_export_project", label: "Export project data", description: "Download a full export of all project data", section: "actions" },
      { key: "settings_manage_billing", label: "Manage billing", description: "View and manage subscription plans and payment methods", section: "actions" },
      { key: "settings_delete_project", label: "Delete project", description: "Permanently delete the entire project and all its data", section: "actions" },
      { key: "settings_transfer_ownership", label: "Transfer ownership", description: "Transfer project ownership to another team member", section: "actions" },
    ],
  },
];

function PermissionGrid({
  items,
  permissions,
  onChange,
  isLocked,
  disabled,
}: {
  items: PermItem[];
  permissions: Partial<Permissions>;
  onChange: (key: PermissionKey, value: boolean) => void;
  isLocked: (key: PermissionKey) => boolean;
  disabled: boolean;
}) {
  return (
    <div className="rounded-lg border border-gray-100 overflow-hidden bg-gray-50/30">
      <div className="grid grid-cols-2">
        {items.map((item, idx) => {
          const itemLocked = isLocked(item.key);
          const isChecked = permissions[item.key] === true;
          const total = items.length;
          const isLastRow = (total % 2 === 0)
            ? idx >= total - 2
            : idx >= total - 1;

          return (
            <label
              key={item.key}
              className={cn(
                "flex items-center gap-2.5 px-3 py-[9px] cursor-pointer transition-colors",
                !isLastRow && "border-b border-gray-100",
                idx % 2 === 0 && "border-r border-gray-100",
                itemLocked && "opacity-40 cursor-not-allowed",
                !itemLocked && "hover:bg-gray-50",
              )}
            >
              <Checkbox
                checked={isChecked}
                onCheckedChange={(checked) => onChange(item.key, checked === true)}
                disabled={disabled || itemLocked}
                className="h-3.5 w-3.5 shrink-0"
              />
              <span className={cn(
                "text-[12px] leading-tight flex-1",
                isChecked ? "text-gray-900" : "text-gray-400"
              )}>
                {item.label}
              </span>
              {item.description && (
                <SimpleTooltip content={item.description} side="top" delayDuration={300}>
                  <span className="shrink-0 ml-auto" onClick={(e) => e.preventDefault()}>
                    <Info className="h-3 w-3 text-gray-300 hover:text-gray-500 transition-colors" />
                  </span>
                </SimpleTooltip>
              )}
              {itemLocked && (
                <Lock className="h-2.5 w-2.5 text-gray-400 shrink-0" />
              )}
            </label>
          );
        })}
      </div>
    </div>
  );
}

function DriveAccessTree({
  driveItems,
  guestFileIds,
  onDriveItemToggle,
  onBulkDriveToggle,
  disabled,
}: {
  driveItems: DriveItemInfo[];
  guestFileIds?: Set<string>;
  onDriveItemToggle: (itemId: string, enabled: boolean) => void;
  onBulkDriveToggle?: (enabled: boolean) => void;
  disabled: boolean;
}) {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());

  // Build tree: root items + children grouped by parent_id
  const childrenMap = new Map<string, DriveItemInfo[]>();
  const rootItems: DriveItemInfo[] = [];

  driveItems.forEach(item => {
    if (!item.parent_id) {
      rootItems.push(item);
    } else {
      const siblings = childrenMap.get(item.parent_id) || [];
      siblings.push(item);
      childrenMap.set(item.parent_id, siblings);
    }
  });

  const sortItems = (items: DriveItemInfo[]) =>
    [...items].sort((a, b) => {
      if (a.type === 'folder' && b.type !== 'folder') return -1;
      if (a.type !== 'folder' && b.type === 'folder') return 1;
      return a.name.localeCompare(b.name);
    });

  const toggleFolder = (folderId: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const renderItem = (item: DriveItemInfo, depth: number, isLast: boolean) => {
    const isEnabled = guestFileIds?.has(item.id) ?? false;
    const isFolder = item.type === 'folder';
    const children = isFolder ? sortItems(childrenMap.get(item.id) || []) : [];
    const isOpen = expandedFolders.has(item.id);
    const ItemIcon = isFolder ? FolderOpen : FileText;

    return (
      <div key={item.id}>
        <div
          className={cn(
            "flex items-center gap-2 px-3 py-[9px] transition-colors hover:bg-gray-50",
            !isLast && !isOpen && "border-b border-gray-100",
            isFolder && isOpen && "border-b border-gray-100",
          )}
          style={{ paddingLeft: `${12 + depth * 20}px` }}
        >
          {isFolder && children.length > 0 ? (
            <button
              type="button"
              onClick={() => toggleFolder(item.id)}
              className="p-0.5 -m-0.5 shrink-0"
            >
              {isOpen ? (
                <ChevronDown className="h-3 w-3 text-gray-400" />
              ) : (
                <ChevronRight className="h-3 w-3 text-gray-400" />
              )}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}
          <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
            <Checkbox
              checked={isEnabled}
              onCheckedChange={(checked) => onDriveItemToggle(item.id, checked === true)}
              disabled={disabled}
              className="h-3.5 w-3.5 shrink-0"
            />
            <ItemIcon className="h-3.5 w-3.5 shrink-0 text-gray-400" />
            <span className={cn(
              "text-[12px] leading-tight flex-1 truncate",
              isEnabled ? "text-gray-900" : "text-gray-400"
            )}>
              {item.name}
            </span>
            <span className="text-[10px] text-gray-300 shrink-0">
              {isFolder ? 'Folder' : item.type === 'doc' ? 'Doc' : 'File'}
            </span>
          </label>
        </div>
        {isFolder && isOpen && children.map((child, idx) =>
          renderItem(child, depth + 1, idx === children.length - 1 && isLast)
        )}
      </div>
    );
  };

  const sorted = sortItems(rootItems);

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">
          File & Folder Access
        </span>
        <div className="flex items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => onBulkDriveToggle?.(true)}
            disabled={disabled}
            className="text-gray-900 hover:underline font-medium"
          >
            Select all
          </button>
          <span className="text-gray-200">|</span>
          <button
            type="button"
            onClick={() => onBulkDriveToggle?.(false)}
            disabled={disabled}
            className="text-gray-400 hover:text-gray-600 hover:underline"
          >
            Deselect all
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-gray-100 overflow-hidden bg-gray-50/30 max-h-[280px] overflow-y-auto">
        {sorted.map((item, idx) =>
          renderItem(item, 0, idx === sorted.length - 1)
        )}
      </div>
      <p className="text-[11px] text-gray-400 mt-1.5">
        Select which files and folders this guest can access on the drive.
      </p>
    </div>
  );
}

export function PermissionEditor({
  permissions,
  tier,
  onChange,
  onBulkChange,
  disabled = false,
  channels,
  channelPermissions,
  onChannelToggle,
  onChannelPermChange,
  onBulkChannelToggle,
  driveItems,
  guestFileIds,
  onDriveItemToggle,
  onBulkDriveToggle,
  dmAccessMode,
  onDmAccessModeChange,
  dmAllowedMemberIds,
  onDmMemberToggle,
  teamMembers,
  boardAccessMode,
  onBoardAccessModeChange,
  boardLabels,
  guestLabelIds,
  onBoardLabelToggle,
}: PermissionEditorProps) {
  const [expandedPage, setExpandedPage] = useState<string | null>(null);
  const [expandedChannel, setExpandedChannel] = useState<string | null>(null);

  const isLocked = useCallback((key: PermissionKey) => {
    return !isPermissionAvailableForTier(key, tier);
  }, [tier]);

  const getPageStats = useCallback((page: PageConfig) => {
    let enabled = 0;
    let available = 0;

    page.permissions.forEach(item => {
      if (!isLocked(item.key)) {
        available++;
        if (permissions[item.key]) enabled++;
      }
    });

    return { enabled, available };
  }, [permissions, isLocked]);

  const togglePageAccess = (page: PageConfig, enabled: boolean) => {
    const updates: PartialPermissions = { [page.accessKey]: enabled };

    if (enabled) {
      page.permissions.forEach(item => {
        if (!isLocked(item.key)) {
          updates[item.key] = true;
        }
      });
    }

    if (onBulkChange) {
      onBulkChange(updates);
    } else {
      Object.entries(updates).forEach(([key, value]) => {
        onChange(key as PermissionKey, value);
      });
    }
  };

  const toggleAllInPage = (page: PageConfig, enabled: boolean) => {
    const updates: PartialPermissions = {};
    page.permissions.forEach(item => {
      if (!isLocked(item.key)) {
        updates[item.key] = enabled;
      }
    });

    if (onBulkChange) {
      onBulkChange(updates);
    } else {
      Object.entries(updates).forEach(([key, value]) => {
        onChange(key as PermissionKey, value);
      });
    }
  };

  const toggleAllPermissions = (enabled: boolean) => {
    const updates: PartialPermissions = {};
    PAGES.forEach(page => {
      if (!isLocked(page.accessKey)) {
        updates[page.accessKey] = enabled;
      }
      page.permissions.forEach(item => {
        if (!isLocked(item.key)) {
          updates[item.key] = enabled;
        }
      });
    });

    if (onBulkChange) {
      onBulkChange(updates);
    } else {
      Object.entries(updates).forEach(([key, value]) => {
        onChange(key as PermissionKey, value);
      });
    }
  };

  const allPermissionsEnabled = PAGES.every(page => {
    if (!isLocked(page.accessKey) && !permissions[page.accessKey]) return false;
    return page.permissions.every(item =>
      isLocked(item.key) || permissions[item.key] === true
    );
  });

  const toggleAllInSection = (page: PageConfig, section: 'viewing' | 'actions', enabled: boolean) => {
    const updates: PartialPermissions = {};
    page.permissions
      .filter(item => item.section === section)
      .forEach(item => {
        if (!isLocked(item.key)) {
          updates[item.key] = enabled;
        }
      });

    if (onBulkChange) {
      onBulkChange(updates);
    } else {
      Object.entries(updates).forEach(([key, value]) => {
        onChange(key as PermissionKey, value);
      });
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-end gap-2 text-[11px]">
        <button
          type="button"
          onClick={() => toggleAllPermissions(!allPermissionsEnabled)}
          disabled={disabled}
          className="text-gray-500 hover:text-gray-900 hover:underline font-medium"
        >
          {allPermissionsEnabled ? "Deselect all" : "Select all"}
        </button>
      </div>
      {PAGES.map(page => {
        const stats = getPageStats(page);
        const isExpanded = expandedPage === page.id;
        const hasAccess = permissions[page.accessKey] === true;
        const PageIcon = page.icon;
        const accessLocked = isLocked(page.accessKey);

        return (
          <div
            key={page.id}
            className={cn(
              "rounded-xl overflow-hidden transition-colors",
              accessLocked
                ? "bg-gray-50/50 border border-gray-100"
                : hasAccess
                  ? "bg-gray-50 border border-gray-200"
                  : "bg-white border border-[#E4E7EB]"
            )}
          >
            <div
              className={cn(
                "flex items-center gap-3 px-3.5 py-3 transition-colors",
                !accessLocked && "cursor-pointer hover:bg-gray-50/50",
                accessLocked && "cursor-not-allowed",
              )}
              onClick={() => {
                if (!accessLocked) {
                  setExpandedPage(isExpanded ? null : page.id);
                }
              }}
            >
              {!accessLocked ? (
                <div className="p-0.5 -m-0.5">
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
                  )}
                </div>
              ) : (
                <div className="p-0.5 -m-0.5">
                  <Lock className="h-3.5 w-3.5 text-gray-300" />
                </div>
              )}

              <div className={cn(
                "h-7 w-7 rounded-lg flex items-center justify-center",
                accessLocked ? "bg-gray-300" : "bg-gray-900"
              )}>
                <PageIcon size={14} className="h-3.5 w-3.5 text-white" />
              </div>

              <div className="flex-1 min-w-0">
                <span className={cn(
                  "text-[13px] font-medium",
                  accessLocked ? "text-gray-300" : "text-gray-900"
                )}>
                  {page.label}
                </span>
                {accessLocked && (
                  <p className="text-[11px] text-gray-300">
                    Requires Member access
                  </p>
                )}
              </div>

              {!accessLocked && stats.available > 0 && (
                <span className="text-[11px] text-gray-400 font-medium tabular-nums">
                  {hasAccess ? stats.enabled : 0}/{stats.available}
                </span>
              )}

              {accessLocked ? (
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-white border border-gray-200">
                  <Lock className="h-2.5 w-2.5 text-gray-400" />
                  <span className="text-[10px] text-gray-400 font-medium">Member</span>
                </div>
              ) : (
                <div onClick={(e) => e.stopPropagation()}>
                  <Switch
                    checked={hasAccess}
                    onCheckedChange={(checked) => togglePageAccess(page, checked)}
                    disabled={disabled}
                  />
                </div>
              )}
            </div>

            {isExpanded && hasAccess && (
              <div className="border-t border-gray-200 bg-white px-3.5 py-3 space-y-3">
                {(['viewing', 'actions'] as const).map(section => {
                  // For chat, skip the 'actions' section (per-channel perms replace it)
                  if (page.id === 'chat' && section === 'actions') return null;

                  const sectionItems = page.permissions.filter(item => item.section === section);
                  if (sectionItems.length === 0) return null;

                  return (
                    <div key={section}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                          {page.id === 'chat'
                            ? 'Management'
                            : (section === 'viewing' ? 'Visibility' : 'Actions')}
                        </span>
                        <div className="flex items-center gap-2 text-[11px]" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleAllInSection(page, section, true);
                            }}
                            disabled={disabled}
                            className="text-gray-900 hover:underline font-medium"
                          >
                            Select all
                          </button>
                          <span className="text-gray-200">|</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleAllInSection(page, section, false);
                            }}
                            disabled={disabled}
                            className="text-gray-400 hover:text-gray-600 hover:underline"
                          >
                            Deselect all
                          </button>
                        </div>
                      </div>

                      <PermissionGrid
                        items={sectionItems}
                        permissions={permissions}
                        onChange={onChange}
                        isLocked={isLocked}
                        disabled={disabled}
                      />
                    </div>
                  );
                })}

                {/* Board card visibility — only for Board page when guest */}
                {page.id === 'board' && tier === 'guest' && onBoardAccessModeChange && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                        Card Visibility
                      </span>
                    </div>

                    <div className="rounded-lg border border-gray-100 overflow-hidden bg-gray-50/30">
                      {([
                        { value: "all" as const, label: "All cards", desc: "Can see every card on the board" },
                        { value: "assigned" as const, label: "Assigned to them", desc: "Only cards where they are assigned" },
                        { value: "label" as const, label: "By label", desc: "Only cards with specific labels" },
                      ]).map((option, idx) => (
                        <label
                          key={option.value}
                          className={cn(
                            "flex items-center gap-2.5 px-3 py-[9px] cursor-pointer transition-colors hover:bg-gray-50",
                            idx < 2 && "border-b border-gray-100",
                          )}
                        >
                          <input
                            type="radio"
                            name="board-access-mode"
                            checked={boardAccessMode === option.value}
                            onChange={() => onBoardAccessModeChange(option.value)}
                            disabled={disabled}
                            className="h-3.5 w-3.5 shrink-0 accent-gray-900"
                          />
                          <div className="flex-1 min-w-0">
                            <span className={cn(
                              "text-[12px] leading-tight block",
                              boardAccessMode === option.value ? "text-gray-900" : "text-gray-400"
                            )}>
                              {option.label}
                            </span>
                            <span className="text-[10px] text-gray-300">{option.desc}</span>
                          </div>
                        </label>
                      ))}
                    </div>

                    {/* Label picker — only when mode is "label" */}
                    {boardAccessMode === "label" && boardLabels && boardLabels.length > 0 && onBoardLabelToggle && (
                      <div className="mt-2">
                        <div className="rounded-lg border border-gray-100 overflow-hidden bg-gray-50/30 max-h-[200px] overflow-y-auto">
                          {boardLabels.map((label, idx) => {
                            const isSelected = guestLabelIds?.has(label.id) ?? false;
                            const isLast = idx === boardLabels.length - 1;
                            return (
                              <label
                                key={label.id}
                                className={cn(
                                  "flex items-center gap-2.5 px-3 py-[9px] cursor-pointer transition-colors hover:bg-gray-50",
                                  !isLast && "border-b border-gray-100",
                                )}
                              >
                                <Checkbox
                                  checked={isSelected}
                                  onCheckedChange={(checked) => onBoardLabelToggle(label.id, checked === true)}
                                  disabled={disabled}
                                  className="h-3.5 w-3.5 shrink-0"
                                />
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: label.color || '#9CA3AF' }}
                                />
                                <span className={cn(
                                  "text-[12px] leading-tight flex-1 truncate",
                                  isSelected ? "text-gray-900" : "text-gray-400"
                                )}>
                                  {label.name}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {boardAccessMode === "label" && (!boardLabels || boardLabels.length === 0) && (
                      <p className="text-[11px] text-gray-400 mt-2">
                        No labels found. Create labels on the board first.
                      </p>
                    )}

                    <p className="text-[11px] text-gray-400 mt-1.5">
                      Control which cards this guest can see on the board.
                    </p>
                  </div>
                )}

                {/* Per-file/folder access — only for Drive page when guest */}
                {page.id === 'drive' && tier === 'guest' && driveItems && driveItems.length > 0 && onDriveItemToggle && (
                  <DriveAccessTree
                    driveItems={driveItems}
                    guestFileIds={guestFileIds}
                    onDriveItemToggle={onDriveItemToggle}
                    onBulkDriveToggle={onBulkDriveToggle}
                    disabled={disabled}
                  />
                )}

                {/* Per-channel permissions — only for Chat page */}
                {page.id === 'chat' && channels && channels.length > 0 && onChannelToggle && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                        Channel Access
                      </span>
                      <div className="flex items-center gap-2 text-[11px]" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onBulkChannelToggle?.(true);
                          }}
                          disabled={disabled}
                          className="text-gray-900 hover:underline font-medium"
                        >
                          Select all
                        </button>
                        <span className="text-gray-200">|</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onBulkChannelToggle?.(false);
                          }}
                          disabled={disabled}
                          className="text-gray-400 hover:text-gray-600 hover:underline"
                        >
                          Deselect all
                        </button>
                      </div>
                    </div>

                    <div className="rounded-lg border border-gray-100 overflow-hidden bg-gray-50/30">
                      {channels.map((channel, idx) => {
                        const isEnabled = channelPermissions?.[channel.id] !== undefined;
                        const isChannelExpanded = expandedChannel === channel.id;
                        const isLast = idx === channels.length - 1;
                        const enabledPermCount = isEnabled
                          ? CHANNEL_PERM_ITEMS.filter(p => channelPermissions?.[channel.id]?.[p.key] === true).length
                          : 0;

                        return (
                          <div key={channel.id}>
                            <div
                              className={cn(
                                "flex items-center gap-2.5 px-3 py-[9px] transition-colors",
                                !isLast && !isChannelExpanded && "border-b border-gray-100",
                                isEnabled && "cursor-pointer hover:bg-gray-50",
                              )}
                              onClick={() => {
                                if (isEnabled && !disabled) {
                                  setExpandedChannel(isChannelExpanded ? null : channel.id);
                                }
                              }}
                            >
                              <div onClick={(e) => e.stopPropagation()}>
                                <Checkbox
                                  checked={isEnabled}
                                  onCheckedChange={(checked) => onChannelToggle(channel.id, checked === true)}
                                  disabled={disabled}
                                  className="h-3.5 w-3.5 shrink-0"
                                />
                              </div>
                              <Hash className="h-3 w-3 shrink-0 text-gray-400" />
                              <span className={cn(
                                "text-[12px] leading-tight flex-1 truncate",
                                isEnabled ? "text-gray-900" : "text-gray-400"
                              )}>
                                {channel.name}
                              </span>
                              {isEnabled && (
                                <span className="text-[10px] text-gray-400 tabular-nums shrink-0">
                                  {enabledPermCount}/{CHANNEL_PERM_ITEMS.length}
                                </span>
                              )}
                              {isEnabled && (
                                isChannelExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                                )
                              )}
                            </div>

                            {isEnabled && isChannelExpanded && (
                              <div className={cn(
                                "px-3 pb-2.5 pt-0.5",
                                !isLast && "border-b border-gray-100",
                              )}>
                                <div className="rounded-md border border-gray-100 overflow-hidden bg-white">
                                  <div className="grid grid-cols-2">
                                    {CHANNEL_PERM_ITEMS.map((perm, permIdx) => {
                                      const permChecked = channelPermissions?.[channel.id]?.[perm.key] === true;
                                      const total = CHANNEL_PERM_ITEMS.length;
                                      const isPermLastRow = (total % 2 === 0)
                                        ? permIdx >= total - 2
                                        : permIdx >= total - 1;

                                      return (
                                        <label
                                          key={perm.key}
                                          className={cn(
                                            "flex items-center gap-2 px-2.5 py-[7px] cursor-pointer transition-colors hover:bg-gray-50",
                                            !isPermLastRow && "border-b border-gray-100",
                                            permIdx % 2 === 0 && "border-r border-gray-100",
                                          )}
                                        >
                                          <Checkbox
                                            checked={permChecked}
                                            onCheckedChange={(checked) =>
                                              onChannelPermChange?.(channel.id, perm.key, checked === true)
                                            }
                                            disabled={disabled}
                                            className="h-3 w-3 shrink-0"
                                          />
                                          <span className={cn(
                                            "text-[11px] leading-tight",
                                            permChecked ? "text-gray-700" : "text-gray-400"
                                          )}>
                                            {perm.label}
                                          </span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* DM access — only for Chat page when guest */}
                {page.id === 'chat' && tier === 'guest' && onDmAccessModeChange && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                        Direct Messages
                      </span>
                    </div>

                    <div className="rounded-lg border border-gray-100 overflow-hidden bg-gray-50/30">
                      {([
                        { value: "none" as const, label: "No direct messages", desc: "Cannot DM anyone" },
                        { value: "all" as const, label: "All members", desc: "Can DM any team member" },
                        { value: "specific" as const, label: "Specific members", desc: "Choose who they can DM" },
                      ]).map((option, idx) => (
                        <label
                          key={option.value}
                          className={cn(
                            "flex items-center gap-2.5 px-3 py-[9px] cursor-pointer transition-colors hover:bg-gray-50",
                            idx < 2 && "border-b border-gray-100",
                          )}
                        >
                          <input
                            type="radio"
                            name="dm-access-mode"
                            checked={dmAccessMode === option.value}
                            onChange={() => onDmAccessModeChange(option.value)}
                            disabled={disabled}
                            className="h-3.5 w-3.5 shrink-0 accent-gray-900"
                          />
                          <div className="flex-1 min-w-0">
                            <span className={cn(
                              "text-[12px] leading-tight block",
                              dmAccessMode === option.value ? "text-gray-900" : "text-gray-400"
                            )}>
                              {option.label}
                            </span>
                            <span className="text-[10px] text-gray-300">{option.desc}</span>
                          </div>
                        </label>
                      ))}
                    </div>

                    {/* Specific member picker */}
                    {dmAccessMode === "specific" && teamMembers && teamMembers.length > 0 && onDmMemberToggle && (
                      <div className="mt-2">
                        <div className="rounded-lg border border-gray-100 overflow-hidden bg-gray-50/30 max-h-[200px] overflow-y-auto">
                          {teamMembers.map((member, idx) => {
                            const isAllowed = dmAllowedMemberIds?.has(member.id) ?? false;
                            const isLast = idx === teamMembers.length - 1;
                            return (
                              <label
                                key={member.id}
                                className={cn(
                                  "flex items-center gap-2.5 px-3 py-[9px] cursor-pointer transition-colors hover:bg-gray-50",
                                  !isLast && "border-b border-gray-100",
                                )}
                              >
                                <Checkbox
                                  checked={isAllowed}
                                  onCheckedChange={(checked) => onDmMemberToggle(member.id, checked === true)}
                                  disabled={disabled}
                                  className="h-3.5 w-3.5 shrink-0"
                                />
                                <MessageCircle className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                                <div className="flex-1 min-w-0">
                                  <span
                                    className={cn(
                                      "text-[12px] leading-tight block truncate",
                                      isAllowed ? "text-gray-900" : "text-gray-400",
                                    )}
                                  >
                                    {member.full_name || member.email}
                                  </span>
                                  {member.full_name && (
                                    <span className="text-[10px] text-gray-300 truncate block">
                                      {member.email}
                                    </span>
                                  )}
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] text-gray-400 mt-1.5">
                      Control whether this guest can send direct messages to team members.
                    </p>
                  </div>
                )}
              </div>
            )}

            {isExpanded && !hasAccess && (
              <div className="border-t border-gray-100 p-5 text-center text-[12px] text-gray-400">
                Enable access to configure permissions
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function PermissionToggle({
  permission,
  permissions,
  tier,
  onChange,
  disabled,
}: {
  permission: PermissionKey;
  permissions: Partial<Permissions>;
  tier: RoleTier;
  onChange: (key: PermissionKey, value: boolean) => void;
  disabled?: boolean;
}) {
  const locked = !isPermissionAvailableForTier(permission, tier);
  const isEnabled = permissions[permission] === true;

  return (
    <label className={cn(
      "flex items-center gap-2 py-1.5 cursor-pointer",
      locked && "opacity-50 cursor-not-allowed"
    )}>
      <Checkbox
        checked={isEnabled}
        onCheckedChange={(checked) => onChange(permission, checked === true)}
        disabled={disabled || locked}
        className="h-4 w-4"
      />
      <span className="text-sm">{permission}</span>
      {locked && <Lock className="h-3 w-3 text-muted-foreground" />}
    </label>
  );
}
