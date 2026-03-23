import { Permissions, RoleTier, PermissionKey } from './types';

export const OWNER_DEFAULTS: Permissions = {
  page_dashboard: true,
  page_board: true,
  page_economy: true,
  page_wallet: true,
  page_chat: true,
  page_team: true,
  page_settings: true,
  page_calendar: true,
  page_drive: true,
  page_templates: true,
  page_memory: true,

  dashboard_view_stats: true,
  dashboard_view_analytics: true,
  dashboard_view_inbox: true,
  dashboard_view_platforms: true,
  dashboard_view_revenue: true,
  dashboard_export_reports: true,
  dashboard_manage_channels: true,
  dashboard_refresh_stats: true,

  board_view_all_videos: true,
  board_view_assigned_only: true,
  board_create_video: true,
  board_edit_video: true,
  board_delete_video: true,
  board_move_video: true,
  board_assign_members: true,
  board_manage_stages: true,
  board_complete_video: true,
  board_archive_video: true,
  board_duplicate_video: true,
  board_bulk_actions: true,
  board_view_activity: true,
  board_add_comments: true,
  board_manage_files: true,
  board_set_deadlines: true,
  board_set_priority: true,

  economy_view_overview: true,
  economy_view_income: true,
  economy_view_expenses: true,
  economy_add_income: true,
  economy_add_expense: true,
  economy_edit_entries: true,
  economy_delete_entries: true,
  economy_view_payouts: true,
  economy_approve_payouts: true,
  economy_reject_payouts: true,
  economy_execute_payouts: true,
  economy_view_wallet: true,
  economy_request_payout: true,
  economy_view_team_earnings: true,
  economy_set_rates: true,
  economy_export_data: true,
  economy_view_upcoming: true,
  economy_view_chart: true,
  economy_view_subscriptions: true,
  economy_view_activity: true,
  economy_share_analytics: true,
  economy_add_payout: true,
  wallet_view_stats: true,
  wallet_view_chart: true,
  wallet_view_tasks: true,
  wallet_view_history: true,

  chat_send_messages: true,
  chat_delete_own_messages: true,
  chat_delete_any_message: true,
  chat_create_channels: true,
  chat_manage_channels: true,
  chat_view_all_channels: true,
  chat_send_attachments: true,
  chat_mention_everyone: true,
  chat_start_threads: true,
  chat_pin_messages: true,
  chat_manage_permissions: true,

  team_view_members: true,
  team_view_roles: true,
  team_invite_members: true,
  team_remove_members: true,
  team_change_roles: true,
  team_create_roles: true,
  team_edit_roles: true,
  team_delete_roles: true,
  team_view_invitations: true,
  team_cancel_invitations: true,
  team_resend_invitations: true,

  settings_view_project: true,
  settings_edit_project: true,
  settings_manage_branding: true,
  settings_manage_integrations: true,
  settings_manage_billing: true,
  settings_manage_api: true,
  settings_export_project: true,
  settings_delete_project: true,
  settings_transfer_ownership: true,

  calendar_view_schedule: true,
  calendar_create_events: true,
  calendar_edit_events: true,
  calendar_delete_events: true,
  calendar_manage_publishing: true,
  calendar_view_subscriptions: true,
  calendar_view_expenses: true,
  calendar_view_deadlines: true,

  drive_view_files: true,
  drive_upload_files: true,
  drive_download_files: true,
  drive_delete_files: true,
  drive_create_folders: true,
  drive_manage_folders: true,
  drive_share_files: true,

  templates_view: true,
  templates_create: true,
  templates_edit: true,
  templates_delete: true,
  templates_apply: true,

  memory_view: true,
  memory_add: true,
  memory_edit: true,
  memory_delete: true,
};


export const MEMBER_DEFAULTS: Permissions = {
  page_dashboard: false,
  page_board: false,
  page_economy: false,
  page_wallet: false,
  page_chat: false,
  page_team: false,
  page_settings: false,
  page_calendar: false,
  page_drive: false,
  page_templates: false,
  page_memory: false,

  dashboard_view_stats: false,
  dashboard_view_analytics: false,
  dashboard_view_inbox: false,
  dashboard_view_platforms: false,
  dashboard_view_revenue: false,
  dashboard_export_reports: false,
  dashboard_manage_channels: false,
  dashboard_refresh_stats: false,

  board_view_all_videos: false,
  board_view_assigned_only: false,
  board_create_video: false,
  board_edit_video: false,
  board_delete_video: false,
  board_move_video: false,
  board_assign_members: false,
  board_manage_stages: false,
  board_complete_video: false,
  board_archive_video: false,
  board_duplicate_video: false,
  board_bulk_actions: false,
  board_view_activity: false,
  board_add_comments: false,
  board_manage_files: false,
  board_set_deadlines: false,
  board_set_priority: false,

  economy_view_overview: false,
  economy_view_income: false,
  economy_view_expenses: false,
  economy_add_income: false,
  economy_add_expense: false,
  economy_edit_entries: false,
  economy_delete_entries: false,
  economy_view_payouts: false,
  economy_approve_payouts: false,
  economy_reject_payouts: false,
  economy_execute_payouts: false,
  economy_view_wallet: false,
  economy_request_payout: false,
  economy_view_team_earnings: false,
  economy_set_rates: false,
  economy_export_data: false,
  economy_view_upcoming: false,
  economy_view_chart: false,
  economy_view_subscriptions: false,
  economy_view_activity: false,
  economy_share_analytics: false,
  economy_add_payout: false,
  wallet_view_stats: false,
  wallet_view_chart: false,
  wallet_view_tasks: false,
  wallet_view_history: false,

  chat_send_messages: false,
  chat_delete_own_messages: false,
  chat_delete_any_message: false,
  chat_create_channels: false,
  chat_manage_channels: false,
  chat_view_all_channels: false,
  chat_send_attachments: false,
  chat_mention_everyone: false,
  chat_start_threads: false,
  chat_pin_messages: false,
  chat_manage_permissions: false,

  team_view_members: false,
  team_view_roles: false,
  team_invite_members: false,
  team_remove_members: false,
  team_change_roles: false,
  team_create_roles: false,
  team_edit_roles: false,
  team_delete_roles: false,
  team_view_invitations: false,
  team_cancel_invitations: false,
  team_resend_invitations: false,

  settings_view_project: false,
  settings_edit_project: false,
  settings_manage_branding: false,
  settings_manage_integrations: false,
  settings_manage_billing: false,
  settings_manage_api: false,
  settings_export_project: false,
  settings_delete_project: false,
  settings_transfer_ownership: false,

  calendar_view_schedule: false,
  calendar_create_events: false,
  calendar_edit_events: false,
  calendar_delete_events: false,
  calendar_manage_publishing: false,
  calendar_view_subscriptions: false,
  calendar_view_expenses: false,
  calendar_view_deadlines: false,

  drive_view_files: false,
  drive_upload_files: false,
  drive_download_files: false,
  drive_delete_files: false,
  drive_create_folders: false,
  drive_manage_folders: false,
  drive_share_files: false,

  templates_view: false,
  templates_create: false,
  templates_edit: false,
  templates_delete: false,
  templates_apply: false,

  memory_view: false,
  memory_add: false,
  memory_edit: false,
  memory_delete: false,
};


export const FREELANCER_DEFAULTS: Permissions = {
  page_dashboard: true,
  page_board: true,
  page_economy: false,
  page_wallet: true,
  page_chat: true,
  page_team: false,
  page_settings: false,
  page_calendar: true,
  page_drive: true,
  page_templates: true,
  page_memory: false,

  dashboard_view_stats: true,
  dashboard_view_analytics: false,
  dashboard_view_inbox: true,
  dashboard_view_platforms: true,
  dashboard_view_revenue: false,
  dashboard_export_reports: false,
  dashboard_manage_channels: false,
  dashboard_refresh_stats: true,

  board_view_all_videos: false,
  board_view_assigned_only: true,
  board_create_video: false,
  board_edit_video: true,
  board_delete_video: false,
  board_move_video: true,
  board_assign_members: false,
  board_manage_stages: false,
  board_complete_video: false,
  board_archive_video: false,
  board_duplicate_video: true,
  board_bulk_actions: false,
  board_view_activity: true,
  board_add_comments: true,
  board_manage_files: true,
  board_set_deadlines: false,
  board_set_priority: false,

  economy_view_overview: false,
  economy_view_income: false,
  economy_view_expenses: false,
  economy_add_income: false,
  economy_add_expense: false,
  economy_edit_entries: false,
  economy_delete_entries: false,
  economy_view_payouts: false,
  economy_approve_payouts: false,
  economy_reject_payouts: false,
  economy_execute_payouts: false,
  economy_view_wallet: true,
  economy_request_payout: true,
  economy_view_team_earnings: false,
  economy_set_rates: false,
  economy_export_data: false,
  economy_view_upcoming: false,
  economy_view_chart: false,
  economy_view_subscriptions: false,
  economy_view_activity: false,
  economy_share_analytics: false,
  economy_add_payout: false,
  wallet_view_stats: true,
  wallet_view_chart: true,
  wallet_view_tasks: true,
  wallet_view_history: true,

  chat_send_messages: true,
  chat_delete_own_messages: true,
  chat_delete_any_message: false,
  chat_create_channels: false,
  chat_manage_channels: false,
  chat_view_all_channels: false,
  chat_send_attachments: true,
  chat_mention_everyone: false,
  chat_start_threads: true,
  chat_pin_messages: false,
  chat_manage_permissions: false,

  team_view_members: false,
  team_view_roles: false,
  team_invite_members: false,
  team_remove_members: false,
  team_change_roles: false,
  team_create_roles: false,
  team_edit_roles: false,
  team_delete_roles: false,
  team_view_invitations: false,
  team_cancel_invitations: false,
  team_resend_invitations: false,

  settings_view_project: false,
  settings_edit_project: false,
  settings_manage_branding: false,
  settings_manage_integrations: false,
  settings_manage_billing: false,
  settings_manage_api: false,
  settings_export_project: false,
  settings_delete_project: false,
  settings_transfer_ownership: false,

  calendar_view_schedule: true,
  calendar_create_events: false,
  calendar_edit_events: false,
  calendar_delete_events: false,
  calendar_manage_publishing: false,
  calendar_view_subscriptions: false,
  calendar_view_expenses: false,
  calendar_view_deadlines: true,

  drive_view_files: true,
  drive_upload_files: true,
  drive_download_files: true,
  drive_delete_files: false,
  drive_create_folders: true,
  drive_manage_folders: false,
  drive_share_files: false,

  templates_view: true,
  templates_create: false,
  templates_edit: false,
  templates_delete: false,
  templates_apply: true,

  memory_view: false,
  memory_add: false,
  memory_edit: false,
  memory_delete: false,
};


export const GUEST_DEFAULTS: Permissions = {
  page_dashboard: false,
  page_board: false,
  page_economy: false,
  page_wallet: false,
  page_chat: false,
  page_team: false,
  page_settings: false,
  page_calendar: false,
  page_drive: false,
  page_templates: false,
  page_memory: false,

  dashboard_view_stats: false,
  dashboard_view_analytics: false,
  dashboard_view_inbox: false,
  dashboard_view_platforms: false,
  dashboard_view_revenue: false,
  dashboard_export_reports: false,
  dashboard_manage_channels: false,
  dashboard_refresh_stats: false,

  board_view_all_videos: false,
  board_view_assigned_only: false,
  board_create_video: false,
  board_edit_video: false,
  board_delete_video: false,
  board_move_video: false,
  board_assign_members: false,
  board_manage_stages: false,
  board_complete_video: false,
  board_archive_video: false,
  board_duplicate_video: false,
  board_bulk_actions: false,
  board_view_activity: false,
  board_add_comments: false,
  board_manage_files: false,
  board_set_deadlines: false,
  board_set_priority: false,

  economy_view_overview: false,
  economy_view_income: false,
  economy_view_expenses: false,
  economy_add_income: false,
  economy_add_expense: false,
  economy_edit_entries: false,
  economy_delete_entries: false,
  economy_view_payouts: false,
  economy_approve_payouts: false,
  economy_reject_payouts: false,
  economy_execute_payouts: false,
  economy_view_wallet: false,
  economy_request_payout: false,
  economy_view_team_earnings: false,
  economy_set_rates: false,
  economy_export_data: false,
  economy_view_upcoming: false,
  economy_view_chart: false,
  economy_view_subscriptions: false,
  economy_view_activity: false,
  economy_share_analytics: false,
  economy_add_payout: false,
  wallet_view_stats: false,
  wallet_view_chart: false,
  wallet_view_tasks: false,
  wallet_view_history: false,

  chat_send_messages: false,
  chat_delete_own_messages: false,
  chat_delete_any_message: false,
  chat_create_channels: false,
  chat_manage_channels: false,
  chat_view_all_channels: false,
  chat_send_attachments: false,
  chat_mention_everyone: false,
  chat_start_threads: false,
  chat_pin_messages: false,
  chat_manage_permissions: false,

  team_view_members: false,
  team_view_roles: false,
  team_invite_members: false,
  team_remove_members: false,
  team_change_roles: false,
  team_create_roles: false,
  team_edit_roles: false,
  team_delete_roles: false,
  team_view_invitations: false,
  team_cancel_invitations: false,
  team_resend_invitations: false,

  settings_view_project: false,
  settings_edit_project: false,
  settings_manage_branding: false,
  settings_manage_integrations: false,
  settings_manage_billing: false,
  settings_manage_api: false,
  settings_export_project: false,
  settings_delete_project: false,
  settings_transfer_ownership: false,

  calendar_view_schedule: false,
  calendar_create_events: false,
  calendar_edit_events: false,
  calendar_delete_events: false,
  calendar_manage_publishing: false,
  calendar_view_subscriptions: false,
  calendar_view_expenses: false,
  calendar_view_deadlines: false,

  drive_view_files: false,
  drive_upload_files: false,
  drive_download_files: false,
  drive_delete_files: false,
  drive_create_folders: false,
  drive_manage_folders: false,
  drive_share_files: false,

  templates_view: false,
  templates_create: false,
  templates_edit: false,
  templates_delete: false,
  templates_apply: false,

  memory_view: false,
  memory_add: false,
  memory_edit: false,
  memory_delete: false,
};

/**
 * Default permissions for invite role "Team Member" (DB role_tier: `admin`).
 * Includes My Earnings (wallet / economy_view_wallet) like freelancers, plus team + economy page.
 */
export const TEAM_MEMBER_ADMIN_DEFAULTS: Permissions = {
  ...FREELANCER_DEFAULTS,
  page_team: true,
  page_economy: true,
  team_view_members: true,
  team_view_roles: true,
};

export function getDefaultPermissions(tier: RoleTier | string): Permissions {
  const t = tier as string;
  switch (t) {
    case 'owner':
      return { ...OWNER_DEFAULTS };
    case 'member':
      return { ...MEMBER_DEFAULTS };
    case 'guest':
      return { ...GUEST_DEFAULTS };
    case 'freelancer':
      return { ...FREELANCER_DEFAULTS };
    case 'admin':
      return { ...TEAM_MEMBER_ADMIN_DEFAULTS };
    default:
      return { ...MEMBER_DEFAULTS };
  }
}


export function getAllPermissionKeys(): PermissionKey[] {
  return Object.keys(OWNER_DEFAULTS) as PermissionKey[];
}

export function createEmptyPermissions(): Permissions {
  const keys = getAllPermissionKeys();
  return keys.reduce((acc, key) => {
    acc[key] = false;
    return acc;
  }, {} as Permissions);
}

export function mergeWithDefaults(
  partial: Partial<Permissions>,
  tier: RoleTier
): Permissions {
  const defaults = getDefaultPermissions(tier);
  return { ...defaults, ...partial };
}

/** Economy admin permission keys. When page_economy is false, these must all be false in DB. */
export const ECONOMY_PERMISSION_KEYS: (keyof Permissions)[] = [
  'page_economy',
  'economy_view_overview',
  'economy_view_income',
  'economy_view_expenses',
  'economy_add_income',
  'economy_add_expense',
  'economy_edit_entries',
  'economy_delete_entries',
  'economy_view_payouts',
  'economy_approve_payouts',
  'economy_reject_payouts',
  'economy_execute_payouts',
  'economy_view_team_earnings',
  'economy_set_rates',
  'economy_export_data',
  'economy_view_upcoming',
  'economy_view_chart',
  'economy_view_subscriptions',
  'economy_view_activity',
  'economy_share_analytics',
  'economy_add_payout',
];

/** Wallet permission keys. When page_wallet is false, these must all be false in DB. */
export const WALLET_PERMISSION_KEYS: (keyof Permissions)[] = [
  'page_wallet',
  'economy_view_wallet',
  'economy_request_payout',
  'wallet_view_stats',
  'wallet_view_chart',
  'wallet_view_tasks',
  'wallet_view_history',
];

/**
 * Ensures that when Economy is disabled (page_economy not true), all economy admin
 * permissions are explicitly false. Wallet permissions are handled separately.
 */
export function sanitizeEconomyPermissions(perms: Partial<Permissions>): Partial<Permissions> {
  const out = { ...perms };
  if (out.page_economy !== true) {
    for (const key of ECONOMY_PERMISSION_KEYS) {
      (out as Record<string, boolean>)[key] = false;
    }
  }
  if (out.page_wallet !== true) {
    for (const key of WALLET_PERMISSION_KEYS) {
      (out as Record<string, boolean>)[key] = false;
    }
  }
  return out;
}
