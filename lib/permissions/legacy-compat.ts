import { PermissionKey, Permissions, RoleTier } from './types';
import { getDefaultPermissions } from './defaults';

export interface LegacyDbPermissions {
  role_tier: 'admin' | 'freelancer' | 'guest';
  is_protected: boolean;
  is_template?: boolean;
  can_view_dashboard: boolean;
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
  can_approve_payouts: boolean;
  can_execute_payouts: boolean;
  can_complete_videos: boolean;
  can_create_videos: boolean;
  can_edit_videos: boolean;
  can_delete_videos: boolean;
  can_move_videos: boolean;
}

export function toDbPermissions(
  perms: Partial<Permissions>,
  tier: RoleTier
): Partial<LegacyDbPermissions> {
  return {
    role_tier: tier === 'owner' ? 'admin' : tier,
    can_view_dashboard: perms.page_dashboard ?? false,
    can_view_expenses: perms.economy_view_expenses ?? false,
    can_view_income: perms.economy_view_income ?? false,
    can_view_chat: perms.page_chat ?? false,
    can_view_team: perms.page_team ?? false,
    can_view_videos: perms.page_board ?? false,
    can_view_settings: perms.page_settings ?? false,
    can_manage_team: perms.team_invite_members ?? false,
    can_manage_settings: perms.settings_edit_project ?? false,
    can_view_economy: perms.page_economy ?? false,
    can_view_wallet: perms.economy_view_wallet ?? false,
    can_approve_payouts: perms.economy_approve_payouts ?? false,
    can_execute_payouts: perms.economy_execute_payouts ?? false,
    can_complete_videos: perms.board_complete_video ?? false,
    can_create_videos: perms.board_create_video ?? false,
    can_edit_videos: perms.board_edit_video ?? false,
    can_delete_videos: perms.board_delete_video ?? false,
    can_move_videos: perms.board_move_video ?? false,
  };
}

export function fromDbPermissions(
  legacy: Partial<LegacyDbPermissions>
): Partial<Permissions> {
  const tier = legacy.role_tier || 'freelancer';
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

    dashboard_view_stats: legacy.can_view_dashboard ?? base.dashboard_view_stats,
    dashboard_view_analytics: legacy.can_view_dashboard ?? base.dashboard_view_analytics,
    dashboard_view_inbox: legacy.can_view_dashboard ?? base.dashboard_view_inbox,
    dashboard_view_platforms: legacy.can_view_dashboard ?? base.dashboard_view_platforms,
    dashboard_view_revenue: (legacy.can_view_income || legacy.can_view_expenses) ?? base.dashboard_view_revenue,
    dashboard_manage_channels: legacy.can_view_dashboard ?? base.dashboard_manage_channels,
    dashboard_refresh_stats: legacy.can_view_dashboard ?? base.dashboard_refresh_stats,

    board_view_all_videos: (legacy.can_view_videos && tier === 'admin') ?? base.board_view_all_videos,
    board_view_assigned_only: legacy.can_view_videos ?? base.board_view_assigned_only,
    board_create_video: legacy.can_create_videos ?? base.board_create_video,
    board_edit_video: legacy.can_edit_videos ?? base.board_edit_video,
    board_delete_video: legacy.can_delete_videos ?? base.board_delete_video,
    board_move_video: legacy.can_move_videos ?? base.board_move_video,
    board_complete_video: legacy.can_complete_videos ?? base.board_complete_video,

    economy_view_overview: legacy.can_view_economy ?? base.economy_view_overview,
    economy_view_income: legacy.can_view_income ?? base.economy_view_income,
    economy_view_expenses: legacy.can_view_expenses ?? base.economy_view_expenses,
    economy_approve_payouts: legacy.can_approve_payouts ?? base.economy_approve_payouts,
    economy_execute_payouts: legacy.can_execute_payouts ?? base.economy_execute_payouts,
    economy_view_wallet: legacy.can_view_wallet ?? base.economy_view_wallet,

    team_view_members: legacy.can_view_team ?? base.team_view_members,
    team_invite_members: legacy.can_manage_team ?? base.team_invite_members,
    team_remove_members: legacy.can_manage_team ?? base.team_remove_members,
    team_change_roles: legacy.can_manage_team ?? base.team_change_roles,

    settings_view_project: legacy.can_view_settings ?? base.settings_view_project,
    settings_edit_project: legacy.can_manage_settings ?? base.settings_edit_project,
  };
}

export function getDefaultLegacyPermissions(tier: RoleTier): LegacyDbPermissions {
  const isAdmin = tier === 'admin' || tier === 'owner';
  const isFreelancer = tier === 'freelancer';
  const isGuest = tier === 'guest';

  return {
    role_tier: tier === 'owner' ? 'admin' : tier as 'admin' | 'freelancer' | 'guest',
    is_protected: false,
    is_template: true,
    can_view_dashboard: isAdmin,
    can_view_expenses: isAdmin,
    can_view_income: isAdmin,
    can_view_chat: true, // Guest has chat access (send/delete own via new permissions)
    can_view_team: isAdmin,
    can_view_videos: !isGuest,
    can_view_settings: isAdmin,
    can_manage_team: isAdmin,
    can_manage_settings: isAdmin,
    can_view_economy: isAdmin,
    can_view_wallet: (isAdmin || isFreelancer) && !isGuest,
    can_approve_payouts: isAdmin,
    can_execute_payouts: isAdmin,
    can_complete_videos: isAdmin,
    can_create_videos: (isAdmin || isFreelancer) && !isGuest,
    can_edit_videos: (isAdmin || isFreelancer) && !isGuest,
    can_delete_videos: isAdmin,
    can_move_videos: (isAdmin || isFreelancer) && !isGuest,
  };
}

export function validateTierRestrictions(
  perms: Partial<LegacyDbPermissions>,
  tier: RoleTier
): { valid: boolean; violations: string[] } {
  const violations: string[] = [];

  if (tier === 'freelancer') {
    const restrictedKeys: (keyof LegacyDbPermissions)[] = [
      'can_view_dashboard',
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
  if (tier === 'admin' || tier === 'owner') {
    return perms;
  }

  const restricted = { ...perms };

  if (tier === 'freelancer') {
    restricted.can_view_dashboard = false;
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
