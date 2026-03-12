import { PermissionKey, Permissions, RoleTier } from './types';
import { getDefaultPermissions } from './defaults';

export interface LegacyDbPermissions {
  role_tier: 'member' | 'guest';
  is_protected: boolean;
  is_template?: boolean;
  can_view_dashboard: boolean;
  can_view_revenue: boolean;
  can_view_expenses: boolean;
  can_view_income: boolean;
  can_view_chat: boolean;
  can_view_team: boolean;
  can_view_videos: boolean;
  can_view_settings: boolean;
  can_manage_team: boolean;
  can_manage_settings: boolean;
  can_view_economy: boolean;
  can_view_wallet: boolean;
  can_wallet_view_stats: boolean;
  can_wallet_view_chart: boolean;
  can_wallet_view_tasks: boolean;
  can_wallet_view_history: boolean;
  can_request_payout: boolean;
  can_view_calendar: boolean;
  can_calendar_view_schedule: boolean;
  can_calendar_create_events: boolean;
  can_calendar_edit_events: boolean;
  can_calendar_delete_events: boolean;
  can_calendar_manage_publishing: boolean;
  can_calendar_view_subscriptions: boolean;
  can_calendar_view_expenses: boolean;
  can_calendar_view_deadlines: boolean;
  can_view_drive: boolean;
  can_drive_view_files: boolean;
  can_drive_upload_files: boolean;
  can_drive_download_files: boolean;
  can_drive_delete_files: boolean;
  can_drive_create_folders: boolean;
  can_drive_manage_folders: boolean;
  can_drive_share_files: boolean;
  can_view_templates: boolean;
  can_templates_view: boolean;
  can_templates_create: boolean;
  can_templates_edit: boolean;
  can_templates_delete: boolean;
  can_templates_apply: boolean;
  can_approve_payouts: boolean;
  can_execute_payouts: boolean;
  can_complete_videos: boolean;
  can_create_videos: boolean;
  can_edit_videos: boolean;
  can_delete_videos: boolean;
  can_move_videos: boolean;
  can_assign_members: boolean;
  can_archive_videos: boolean;
  can_duplicate_videos: boolean;
  can_set_deadlines: boolean;
  can_set_priority: boolean;
  can_manage_stages: boolean;
  can_bulk_actions: boolean;
  can_add_comments: boolean;
  can_manage_files: boolean;
}

export function toDbPermissions(
  perms: Partial<Permissions>,
  tier: RoleTier
): Partial<LegacyDbPermissions> {
  return {
    role_tier: tier === 'owner' ? 'member' : tier,
    can_view_dashboard: perms.page_dashboard ?? false,
    can_view_revenue: perms.dashboard_view_revenue ?? false,
    can_view_expenses: perms.economy_view_expenses ?? false,
    can_view_income: perms.economy_view_income ?? false,
    can_view_chat: perms.page_chat ?? false,
    can_view_team: perms.page_team ?? false,
    can_view_videos: perms.page_board ?? false,
    can_view_settings: perms.page_settings ?? false,
    can_manage_team: perms.team_invite_members ?? false,
    can_manage_settings: perms.settings_edit_project ?? false,
    can_view_economy: perms.page_economy ?? false,
    can_view_wallet: (perms.page_wallet ?? perms.economy_view_wallet) ?? false,
    can_wallet_view_stats: perms.wallet_view_stats ?? false,
    can_wallet_view_chart: perms.wallet_view_chart ?? false,
    can_wallet_view_tasks: perms.wallet_view_tasks ?? false,
    can_wallet_view_history: perms.wallet_view_history ?? false,
    can_request_payout: perms.economy_request_payout ?? false,
    can_view_calendar: perms.page_calendar ?? false,
    can_calendar_view_schedule: perms.calendar_view_schedule ?? false,
    can_calendar_create_events: perms.calendar_create_events ?? false,
    can_calendar_edit_events: perms.calendar_edit_events ?? false,
    can_calendar_delete_events: perms.calendar_delete_events ?? false,
    can_calendar_manage_publishing: perms.calendar_manage_publishing ?? false,
    can_calendar_view_subscriptions: perms.calendar_view_subscriptions ?? false,
    can_calendar_view_expenses: perms.calendar_view_expenses ?? false,
    can_calendar_view_deadlines: perms.calendar_view_deadlines ?? false,
    can_view_drive: perms.page_drive ?? false,
    can_drive_view_files: perms.drive_view_files ?? false,
    can_drive_upload_files: perms.drive_upload_files ?? false,
    can_drive_download_files: perms.drive_download_files ?? false,
    can_drive_delete_files: perms.drive_delete_files ?? false,
    can_drive_create_folders: perms.drive_create_folders ?? false,
    can_drive_manage_folders: perms.drive_manage_folders ?? false,
    can_drive_share_files: perms.drive_share_files ?? false,
    can_view_templates: perms.page_templates ?? false,
    can_templates_view: perms.templates_view ?? false,
    can_templates_create: perms.templates_create ?? false,
    can_templates_edit: perms.templates_edit ?? false,
    can_templates_delete: perms.templates_delete ?? false,
    can_templates_apply: perms.templates_apply ?? false,
    can_approve_payouts: perms.economy_approve_payouts ?? false,
    can_execute_payouts: perms.economy_execute_payouts ?? false,
    can_complete_videos: perms.board_complete_video ?? false,
    can_create_videos: perms.board_create_video ?? false,
    can_edit_videos: perms.board_edit_video ?? false,
    can_delete_videos: perms.board_delete_video ?? false,
    can_move_videos: perms.board_move_video ?? false,
    can_assign_members: perms.board_assign_members ?? false,
    can_archive_videos: perms.board_archive_video ?? false,
    can_duplicate_videos: perms.board_duplicate_video ?? false,
    can_set_deadlines: perms.board_set_deadlines ?? false,
    can_set_priority: perms.board_set_priority ?? false,
    can_manage_stages: perms.board_manage_stages ?? false,
    can_bulk_actions: perms.board_bulk_actions ?? false,
    can_add_comments: perms.board_add_comments ?? false,
    can_manage_files: perms.board_manage_files ?? false,
  };
}

export function fromDbPermissions(
  legacy: Partial<LegacyDbPermissions>
): Partial<Permissions> {
  const tier = legacy.role_tier || 'member';
  const base = getDefaultPermissions(tier);

  return {
    ...base,
    page_dashboard: legacy.can_view_dashboard ?? base.page_dashboard,
    page_board: legacy.can_view_videos ?? base.page_board,
    page_economy: legacy.can_view_economy ?? base.page_economy,
    page_wallet: legacy.can_view_wallet ?? base.page_wallet,
    page_chat: legacy.can_view_chat ?? base.page_chat,
    page_team: legacy.can_view_team ?? base.page_team,
    page_settings: legacy.can_view_settings ?? base.page_settings,
    page_calendar: legacy.can_view_calendar ?? base.page_calendar,
    page_drive: legacy.can_view_drive ?? base.page_drive,
    page_templates: legacy.can_view_templates ?? base.page_templates,

    dashboard_view_stats: legacy.can_view_dashboard ?? base.dashboard_view_stats,
    dashboard_view_analytics: legacy.can_view_dashboard ?? base.dashboard_view_analytics,
    dashboard_view_inbox: legacy.can_view_dashboard ?? base.dashboard_view_inbox,
    dashboard_view_platforms: legacy.can_view_dashboard ?? base.dashboard_view_platforms,
    dashboard_view_revenue: legacy.can_view_revenue ?? base.dashboard_view_revenue,
    dashboard_manage_channels: legacy.can_view_dashboard ?? base.dashboard_manage_channels,
    dashboard_refresh_stats: legacy.can_view_dashboard ?? base.dashboard_refresh_stats,

    board_view_all_videos: (legacy.can_view_videos && tier === 'member') ?? base.board_view_all_videos,
    board_view_assigned_only: legacy.can_view_videos ?? base.board_view_assigned_only,
    board_create_video: legacy.can_create_videos ?? base.board_create_video,
    board_edit_video: legacy.can_edit_videos ?? base.board_edit_video,
    board_delete_video: legacy.can_delete_videos ?? base.board_delete_video,
    board_move_video: legacy.can_move_videos ?? base.board_move_video,
    board_complete_video: legacy.can_complete_videos ?? base.board_complete_video,
    board_assign_members: legacy.can_assign_members ?? base.board_assign_members,
    board_archive_video: legacy.can_archive_videos ?? base.board_archive_video,
    board_duplicate_video: legacy.can_duplicate_videos ?? base.board_duplicate_video,
    board_set_deadlines: legacy.can_set_deadlines ?? base.board_set_deadlines,
    board_set_priority: legacy.can_set_priority ?? base.board_set_priority,
    board_manage_stages: legacy.can_manage_stages ?? base.board_manage_stages,
    board_bulk_actions: legacy.can_bulk_actions ?? base.board_bulk_actions,
    board_add_comments: legacy.can_add_comments ?? base.board_add_comments,
    board_manage_files: legacy.can_manage_files ?? base.board_manage_files,

    economy_view_overview: legacy.can_view_economy ?? base.economy_view_overview,
    economy_view_income: legacy.can_view_income ?? base.economy_view_income,
    economy_view_expenses: legacy.can_view_expenses ?? base.economy_view_expenses,
    economy_approve_payouts: legacy.can_approve_payouts ?? base.economy_approve_payouts,
    economy_execute_payouts: legacy.can_execute_payouts ?? base.economy_execute_payouts,
    economy_view_wallet: legacy.can_view_wallet ?? base.economy_view_wallet,
    economy_request_payout: legacy.can_request_payout ?? base.economy_request_payout,
    wallet_view_stats: legacy.can_wallet_view_stats ?? base.wallet_view_stats,
    wallet_view_chart: legacy.can_wallet_view_chart ?? base.wallet_view_chart,
    wallet_view_tasks: legacy.can_wallet_view_tasks ?? base.wallet_view_tasks,
    wallet_view_history: legacy.can_wallet_view_history ?? base.wallet_view_history,

    team_view_members: legacy.can_view_team ?? base.team_view_members,
    team_invite_members: legacy.can_manage_team ?? base.team_invite_members,
    team_remove_members: legacy.can_manage_team ?? base.team_remove_members,
    team_change_roles: legacy.can_manage_team ?? base.team_change_roles,

    settings_view_project: legacy.can_view_settings ?? base.settings_view_project,
    settings_edit_project: legacy.can_manage_settings ?? base.settings_edit_project,

    calendar_view_schedule: legacy.can_calendar_view_schedule ?? base.calendar_view_schedule,
    calendar_create_events: legacy.can_calendar_create_events ?? base.calendar_create_events,
    calendar_edit_events: legacy.can_calendar_edit_events ?? base.calendar_edit_events,
    calendar_delete_events: legacy.can_calendar_delete_events ?? base.calendar_delete_events,
    calendar_manage_publishing: legacy.can_calendar_manage_publishing ?? base.calendar_manage_publishing,
    calendar_view_subscriptions: legacy.can_calendar_view_subscriptions ?? base.calendar_view_subscriptions,
    calendar_view_expenses: legacy.can_calendar_view_expenses ?? base.calendar_view_expenses,
    calendar_view_deadlines: legacy.can_calendar_view_deadlines ?? base.calendar_view_deadlines,

    drive_view_files: legacy.can_drive_view_files ?? base.drive_view_files,
    drive_upload_files: legacy.can_drive_upload_files ?? base.drive_upload_files,
    drive_download_files: legacy.can_drive_download_files ?? base.drive_download_files,
    drive_delete_files: legacy.can_drive_delete_files ?? base.drive_delete_files,
    drive_create_folders: legacy.can_drive_create_folders ?? base.drive_create_folders,
    drive_manage_folders: legacy.can_drive_manage_folders ?? base.drive_manage_folders,
    drive_share_files: legacy.can_drive_share_files ?? base.drive_share_files,

    templates_view: legacy.can_templates_view ?? base.templates_view,
    templates_create: legacy.can_templates_create ?? base.templates_create,
    templates_edit: legacy.can_templates_edit ?? base.templates_edit,
    templates_delete: legacy.can_templates_delete ?? base.templates_delete,
    templates_apply: legacy.can_templates_apply ?? base.templates_apply,
  };
}

export function getDefaultLegacyPermissions(tier: RoleTier): LegacyDbPermissions {
  const tierStr = tier as unknown as string;
  const isMember = tier === 'member' || tier === 'owner';
  const isGuest = tier === 'guest';
  const isFreelancer = tierStr === 'freelancer';
  const isAdmin = tier === 'owner' || tierStr === 'admin';

  return {
    role_tier: tier === 'owner' ? 'member' : tier as 'member' | 'guest',
    is_protected: false,
    is_template: true,
    can_view_dashboard: isAdmin || isFreelancer,
    can_view_revenue: isAdmin || isFreelancer,
    can_view_expenses: isAdmin,
    can_view_income: isAdmin,
    can_view_chat: true, // Guest has chat access (send/delete own via new permissions)
    can_view_team: isMember,
    can_view_videos: !isGuest,
    can_view_settings: isAdmin,
    can_manage_team: isAdmin,
    can_manage_settings: isAdmin,
    can_view_economy: isAdmin,
    can_view_wallet: (isAdmin || isFreelancer) && !isGuest,
    can_wallet_view_stats: (isAdmin || isFreelancer) && !isGuest,
    can_wallet_view_chart: (isAdmin || isFreelancer) && !isGuest,
    can_wallet_view_tasks: (isAdmin || isFreelancer) && !isGuest,
    can_wallet_view_history: (isAdmin || isFreelancer) && !isGuest,
    can_request_payout: (isAdmin || isFreelancer) && !isGuest,
    can_view_calendar: (isAdmin || isFreelancer) && !isGuest,
    can_calendar_view_schedule: (isAdmin || isFreelancer) && !isGuest,
    can_calendar_create_events: (isAdmin || isFreelancer) && !isGuest,
    can_calendar_edit_events: (isAdmin || isFreelancer) && !isGuest,
    can_calendar_delete_events: (isAdmin || isFreelancer) && !isGuest,
    can_calendar_manage_publishing: (isAdmin || isFreelancer) && !isGuest,
    can_calendar_view_subscriptions: (isAdmin || isFreelancer) && !isGuest,
    can_calendar_view_expenses: (isAdmin || isFreelancer) && !isGuest,
    can_calendar_view_deadlines: (isAdmin || isFreelancer) && !isGuest,
    can_view_drive: (isAdmin || isFreelancer) && !isGuest,
    can_drive_view_files: (isAdmin || isFreelancer) && !isGuest,
    can_drive_upload_files: (isAdmin || isFreelancer) && !isGuest,
    can_drive_download_files: (isAdmin || isFreelancer) && !isGuest,
    can_drive_delete_files: (isAdmin || isFreelancer) && !isGuest,
    can_drive_create_folders: (isAdmin || isFreelancer) && !isGuest,
    can_drive_manage_folders: (isAdmin || isFreelancer) && !isGuest,
    can_drive_share_files: (isAdmin || isFreelancer) && !isGuest,
    can_view_templates: (isAdmin || isFreelancer) && !isGuest,
    can_templates_view: (isAdmin || isFreelancer) && !isGuest,
    can_templates_create: (isAdmin || isFreelancer) && !isGuest,
    can_templates_edit: (isAdmin || isFreelancer) && !isGuest,
    can_templates_delete: (isAdmin || isFreelancer) && !isGuest,
    can_templates_apply: (isAdmin || isFreelancer) && !isGuest,
    can_approve_payouts: isAdmin,
    can_execute_payouts: isAdmin,
    can_complete_videos: isAdmin,
    can_create_videos: (isAdmin || isFreelancer) && !isGuest,
    can_edit_videos: (isAdmin || isFreelancer) && !isGuest,
    can_delete_videos: isAdmin,
    can_move_videos: (isAdmin || isFreelancer) && !isGuest,
    can_assign_members: isAdmin,
    can_archive_videos: (isAdmin || isFreelancer) && !isGuest,
    can_duplicate_videos: (isAdmin || isFreelancer) && !isGuest,
    can_set_deadlines: (isAdmin || isFreelancer) && !isGuest,
    can_set_priority: (isAdmin || isFreelancer) && !isGuest,
    can_manage_stages: isAdmin,
    can_bulk_actions: (isAdmin || isFreelancer) && !isGuest,
    can_add_comments: (isAdmin || isFreelancer) && !isGuest,
    can_manage_files: (isAdmin || isFreelancer) && !isGuest,
  };
}

export function validateTierRestrictions(
  perms: Partial<LegacyDbPermissions>,
  tier: RoleTier
): { valid: boolean; violations: string[] } {
  const violations: string[] = [];

  const tierStr = tier as unknown as string;
  const isFreelancer = tierStr === 'freelancer';

  if (isFreelancer) {
    const restrictedKeys: (keyof LegacyDbPermissions)[] = [
      'can_view_expenses',
      'can_view_income',
      'can_view_team',
      'can_view_settings',
      'can_manage_team',
      'can_manage_settings',
      'can_view_economy',
      'can_approve_payouts',
      'can_execute_payouts',
      'can_complete_videos',
      'can_delete_videos',
    ];

    restrictedKeys.forEach(key => {
      if (perms[key] === true) {
        violations.push(`${key} is not available for Freelancer tier`);
      }
    });
  }

  if (tier === 'guest') {
    violations.push('Guest permissions cannot be modified');
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

export function enforceTierCeiling(
  perms: Partial<LegacyDbPermissions>,
  tier: RoleTier
): Partial<LegacyDbPermissions> {
  const tierStr = tier as unknown as string;
  const isFreelancer = tierStr === 'freelancer';

  if (tier === 'member' || tier === 'owner') {
    return perms;
  }

  const restricted = { ...perms };

  if (isFreelancer) {
    restricted.can_view_expenses = false;
    restricted.can_view_income = false;
    restricted.can_view_team = false;
    restricted.can_view_settings = false;
    restricted.can_manage_team = false;
    restricted.can_manage_settings = false;
    restricted.can_view_economy = false;
    restricted.can_approve_payouts = false;
    restricted.can_execute_payouts = false;
    restricted.can_complete_videos = false;
    restricted.can_delete_videos = false;
  }

  if (tier === 'guest') {
    return getDefaultLegacyPermissions('guest');
  }

  return restricted;
}
