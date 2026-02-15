"use client";

import { useState, useCallback } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  ChevronRight,
  ChevronDown,
  Lock,
  Home,
  MessagesSquare,
  CalendarDays,
  FolderOpen,
  LineChart,
  SlidersHorizontal,
  Users,
  FileText,
} from "lucide-react";
import { BoardIcon } from "@/components/icons/board-icon";
import {
  PermissionKey,
  RoleTier,
  Permissions,
  PartialPermissions,
  isPermissionAvailableForTier,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";

interface PermissionEditorProps {
  permissions: Partial<Permissions>;
  tier: RoleTier;
  onChange: (key: PermissionKey, value: boolean) => void;
  onBulkChange?: (updates: PartialPermissions) => void;
  disabled?: boolean;
}

interface PermItem {
  key: PermissionKey;
  label: string;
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
      { key: "dashboard_view_analytics", label: "View analytics & charts" },
      { key: "dashboard_view_revenue", label: "View revenue metrics" },
      { key: "dashboard_view_performance", label: "View performance stats" },
      { key: "dashboard_export_reports", label: "Export reports" },
    ],
  },
  {
    id: "board",
    label: "Board",
    icon: BoardIcon,
    accessKey: "page_board",
    permissions: [
      { key: "board_view_all_videos", label: "View all items" },
      { key: "board_view_assigned_only", label: "View only assigned items" },
      { key: "board_create_video", label: "Create new items" },
      { key: "board_edit_video", label: "Edit item details" },
      { key: "board_delete_video", label: "Delete items" },
      { key: "board_move_video", label: "Move between stages" },
      { key: "board_assign_members", label: "Assign team members" },
      { key: "board_complete_video", label: "Mark as complete" },
      { key: "board_set_deadlines", label: "Set deadlines" },
      { key: "board_set_priority", label: "Set priority" },
      { key: "board_manage_stages", label: "Manage board stages" },
    ],
  },
  {
    id: "economy",
    label: "Economy",
    icon: LineChart,
    accessKey: "page_economy",
    permissions: [
      { key: "economy_view_overview", label: "View financial overview" },
      { key: "economy_view_income", label: "View income" },
      { key: "economy_view_expenses", label: "View expenses" },
      { key: "economy_add_income", label: "Add income entries" },
      { key: "economy_add_expense", label: "Add expense entries" },
      { key: "economy_edit_entries", label: "Edit entries" },
      { key: "economy_delete_entries", label: "Delete entries" },
      { key: "economy_export_data", label: "Export financial data" },
      { key: "economy_view_wallet", label: "View personal wallet" },
      { key: "economy_request_payout", label: "Request payouts" },
      { key: "economy_view_payouts", label: "View all payouts" },
      { key: "economy_view_team_earnings", label: "View team earnings" },
      { key: "economy_approve_payouts", label: "Approve payouts" },
      { key: "economy_reject_payouts", label: "Reject payouts" },
      { key: "economy_execute_payouts", label: "Execute payouts" },
      { key: "economy_set_rates", label: "Set payout rates" },
      { key: "economy_view_upcoming", label: "View recurring expenses on calendar" },
    ],
  },
  {
    id: "chat",
    label: "Chat",
    icon: MessagesSquare,
    accessKey: "page_chat",
    permissions: [
      { key: "chat_send_messages", label: "Send messages" },
      { key: "chat_send_attachments", label: "Send attachments" },
      { key: "chat_start_threads", label: "Start threads" },
      { key: "chat_delete_own_messages", label: "Delete own messages" },
      { key: "chat_delete_any_message", label: "Delete any message" },
      { key: "chat_mention_everyone", label: "Mention @everyone" },
      { key: "chat_pin_messages", label: "Pin messages" },
      { key: "chat_view_all_channels", label: "View all channels" },
      { key: "chat_create_channels", label: "Create channels" },
      { key: "chat_manage_channels", label: "Edit/delete channels" },
      { key: "chat_manage_permissions", label: "Manage channel access" },
    ],
  },
  {
    id: "team",
    label: "Team",
    icon: Users,
    accessKey: "page_team",
    permissions: [
      { key: "team_view_members", label: "View team members" },
      { key: "team_view_invitations", label: "View invitations" },
      { key: "team_invite_members", label: "Invite new members" },
      { key: "team_remove_members", label: "Remove members" },
      { key: "team_change_roles", label: "Edit member permissions" },
      { key: "team_cancel_invitations", label: "Cancel invitations" },
      { key: "team_resend_invitations", label: "Resend invitations" },
    ],
  },
  {
    id: "calendar",
    label: "Calendar",
    icon: CalendarDays,
    accessKey: "page_calendar",
    permissions: [
      { key: "calendar_view_schedule", label: "View schedule" },
      { key: "calendar_create_events", label: "Create events" },
      { key: "calendar_edit_events", label: "Edit events" },
      { key: "calendar_delete_events", label: "Delete events" },
      { key: "calendar_manage_publishing", label: "Manage publishing" },
    ],
  },
  {
    id: "drive",
    label: "Drive",
    icon: FolderOpen,
    accessKey: "page_drive",
    permissions: [
      { key: "drive_view_files", label: "View files" },
      { key: "drive_download_files", label: "Download files" },
      { key: "drive_upload_files", label: "Upload files" },
      { key: "drive_delete_files", label: "Delete files" },
      { key: "drive_create_folders", label: "Create folders" },
      { key: "drive_manage_folders", label: "Manage folders" },
      { key: "drive_share_files", label: "Share files externally" },
    ],
  },
  {
    id: "templates",
    label: "Templates",
    icon: FileText,
    accessKey: "page_templates",
    permissions: [
      { key: "templates_view", label: "View templates" },
      { key: "templates_apply", label: "Apply templates" },
      { key: "templates_create", label: "Create templates" },
      { key: "templates_edit", label: "Edit templates" },
      { key: "templates_delete", label: "Delete templates" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    icon: SlidersHorizontal,
    accessKey: "page_settings",
    permissions: [
      { key: "settings_view_project", label: "View project settings" },
      { key: "settings_edit_project", label: "Edit project settings" },
      { key: "settings_manage_branding", label: "Manage branding" },
      { key: "settings_manage_integrations", label: "Manage integrations" },
      { key: "settings_manage_api", label: "Manage API keys" },
      { key: "settings_export_project", label: "Export project data" },
      { key: "settings_manage_billing", label: "Manage billing" },
      { key: "settings_delete_project", label: "Delete project" },
      { key: "settings_transfer_ownership", label: "Transfer ownership" },
    ],
  },
];

export function PermissionEditor({
  permissions,
  tier,
  onChange,
  onBulkChange,
  disabled = false,
}: PermissionEditorProps) {
  const [expandedPage, setExpandedPage] = useState<string | null>(null);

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
    if (!enabled) {
      page.permissions.forEach(item => {
        if (!isLocked(item.key)) updates[item.key] = false;
      });
    } else {
      // When turning page access back ON, enable all available granular permissions
      // so the count (e.g. 4/4) displays correctly and the user has full access
      page.permissions.forEach(item => {
        if (!isLocked(item.key)) updates[item.key] = true;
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

  return (
    <div className="space-y-2">
      {PAGES.map(page => {
        const stats = getPageStats(page);
        const isExpanded = expandedPage === page.id;
        const pageKeyAccess = permissions[page.accessKey] === true;
        const anyGranularEnabled = page.permissions.some(p => permissions[p.key] === true);
        const hasAccess = pageKeyAccess || anyGranularEnabled;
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
                    Requires Team Member access
                  </p>
                )}
              </div>

              {!accessLocked && stats.available > 0 && (
                <span className="text-[11px] text-gray-400 font-medium tabular-nums">
                  {stats.enabled}/{stats.available}
                </span>
              )}

              {accessLocked ? (
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-white border border-gray-200">
                  <Lock className="h-2.5 w-2.5 text-gray-400" />
                  <span className="text-[10px] text-gray-400 font-medium">Team Member</span>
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
              <div className="border-t border-gray-200 bg-white px-3.5 py-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">Permissions</span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => toggleAllInPage(page, true)}
                      disabled={disabled}
                      className="text-gray-900 hover:underline font-medium"
                    >
                      Select all
                    </button>
                    <span className="text-gray-200">|</span>
                    <button
                      type="button"
                      onClick={() => toggleAllInPage(page, false)}
                      disabled={disabled}
                      className="text-gray-400 hover:text-gray-600 hover:underline"
                    >
                      Deselect all
                    </button>
                  </div>
                </div>

                <div className="rounded-lg border border-gray-100 overflow-hidden bg-gray-50/30">
                  <div className="grid grid-cols-2">
                    {page.permissions.map((item, idx) => {
                      const itemLocked = isLocked(item.key);
                      const isChecked = permissions[item.key] === true;
                      const totalPerms = page.permissions.length;
                      const isLastRow = (totalPerms % 2 === 0)
                        ? idx >= totalPerms - 2
                        : idx >= totalPerms - 1;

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
                            "text-[12px] leading-tight",
                            isChecked ? "text-gray-900" : "text-gray-400"
                          )}>
                            {item.label}
                          </span>
                          {itemLocked && (
                            <Lock className="h-2.5 w-2.5 text-gray-400 shrink-0 ml-auto" />
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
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
