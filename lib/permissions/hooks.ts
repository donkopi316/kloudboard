"use client";

import { useMemo, useCallback } from "react";
import { PermissionKey, RoleTier, Permissions, PartialPermissions, PermissionCheckResult } from "./types";
import { PERMISSION_REGISTRY, isPermissionAvailableForTier, getChildPermissions, getPagePermissions } from "./registry";
import { getDefaultPermissions } from "./defaults";

export interface LegacyPermissions {
  is_owner: boolean;
  role: string;
  role_tier?: RoleTier;
  can_view_dashboard: boolean;
  can_view_revenue?: boolean;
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
  can_view_calendar?: boolean;
  can_view_drive?: boolean;
  can_view_templates?: boolean;
  can_approve_payouts: boolean;
  can_execute_payouts: boolean;
  can_complete_videos: boolean;
  can_create_videos: boolean;
  can_edit_videos: boolean;
  can_delete_videos: boolean;
  can_move_videos: boolean;
}

export function convertLegacyPermissions(legacy: LegacyPermissions): Permissions {
  const tier = legacy.is_owner ? 'owner' : (legacy.role_tier || 'freelancer');
  const base = getDefaultPermissions(tier);

  return {
    ...base,

    page_dashboard: legacy.can_view_dashboard,
    page_board: legacy.can_view_videos,
    page_economy: legacy.can_view_economy || legacy.can_view_expenses || legacy.can_view_income,
    page_wallet: legacy.can_view_wallet,
    page_chat: legacy.can_view_chat,
    page_team: legacy.can_view_team,
    page_settings: legacy.can_view_settings,
    page_calendar: legacy.can_view_calendar ?? base.page_calendar,
    page_drive: legacy.can_view_drive ?? base.page_drive,
    page_templates: legacy.can_view_templates ?? base.page_templates,

    dashboard_view_stats: legacy.can_view_dashboard,
    dashboard_view_analytics: legacy.can_view_dashboard,
    dashboard_view_inbox: legacy.can_view_dashboard,
    dashboard_view_platforms: legacy.can_view_dashboard,
    dashboard_view_revenue: legacy.can_view_revenue ?? (legacy.can_view_dashboard && (legacy.can_view_income || legacy.can_view_expenses)),
    dashboard_manage_channels: legacy.can_view_dashboard,
    dashboard_refresh_stats: legacy.can_view_dashboard,

    board_view_all_videos: legacy.can_view_videos && (tier === 'admin' || tier === 'owner'),
    board_view_assigned_only: legacy.can_view_videos,
    board_create_video: legacy.can_create_videos,
    board_edit_video: legacy.can_edit_videos,
    board_delete_video: legacy.can_delete_videos,
    board_move_video: legacy.can_move_videos,
    board_complete_video: legacy.can_complete_videos,
    board_add_comments: legacy.can_view_videos,
    board_manage_files: legacy.can_edit_videos,

    economy_view_overview: legacy.can_view_economy,
    economy_view_income: legacy.can_view_income,
    economy_view_expenses: legacy.can_view_expenses,
    economy_view_payouts: legacy.can_view_economy,
    economy_approve_payouts: legacy.can_approve_payouts,
    economy_execute_payouts: legacy.can_execute_payouts,
    economy_view_wallet: legacy.can_view_wallet,
    economy_request_payout: legacy.can_view_wallet,

    chat_send_messages: legacy.can_view_chat,
    chat_delete_own_messages: legacy.can_view_chat,

    team_view_members: legacy.can_view_team,
    team_view_roles: legacy.can_view_team,
    team_invite_members: legacy.can_manage_team,
    team_remove_members: legacy.can_manage_team,
    team_change_roles: legacy.can_manage_team,
    team_create_roles: legacy.can_manage_team,
    team_edit_roles: legacy.can_manage_team,
    team_delete_roles: legacy.can_manage_team,

    settings_view_project: legacy.can_view_settings,
    settings_edit_project: legacy.can_manage_settings,
    settings_manage_branding: legacy.can_manage_settings,
    settings_manage_integrations: legacy.can_manage_settings,
  };
}

export interface UsePermissionsResult {
  can: (key: PermissionKey) => boolean;
  canAny: (...keys: PermissionKey[]) => boolean;
  canAll: (...keys: PermissionKey[]) => boolean;
  check: (key: PermissionKey) => PermissionCheckResult;
  canAccessPage: (page: string) => boolean;
  isOwner: boolean;
  tier: RoleTier;
  role: string;
  permissions: Permissions;
  getPermissionsForCategory: (category: string) => PermissionKey[];
  isLockedByTier: (key: PermissionKey) => boolean;
}

export function createPermissionHelpers(
  permissions: Permissions,
  tier: RoleTier,
  role: string,
  isOwner: boolean
): UsePermissionsResult {

  const can = (key: PermissionKey): boolean => {
    if (isOwner) return true;
    return permissions[key] === true;
  };

  const canAny = (...keys: PermissionKey[]): boolean => {
    if (isOwner) return true;
    return keys.some(key => permissions[key] === true);
  };

  const canAll = (...keys: PermissionKey[]): boolean => {
    if (isOwner) return true;
    return keys.every(key => permissions[key] === true);
  };

  const check = (key: PermissionKey): PermissionCheckResult => {
    if (isOwner) {
      return { allowed: true, reason: 'granted' };
    }

    const meta = PERMISSION_REGISTRY[key];
    if (meta.minTier === 'owner') {
      return { allowed: false, reason: 'owner_only' };
    }

    if (!isPermissionAvailableForTier(key, tier)) {
      return { allowed: false, reason: 'tier_locked' };
    }

    if (permissions[key] === true) {
      return { allowed: true, reason: 'granted' };
    }

    return { allowed: false, reason: 'denied' };
  };

  const canAccessPage = (page: string): boolean => {
    if (isOwner) return true;

    const pagePermissionMap: Record<string, PermissionKey> = {
      'dashboard': 'page_dashboard',
      'board': 'page_board',
      'economy': 'page_economy',
      'expenses': 'page_economy',
      'income': 'page_economy',
      'chat': 'page_chat',
      'team': 'page_team',
      'settings': 'page_settings',
      'calendar': 'page_calendar',
      'drive': 'page_drive',
      'templates': 'page_templates',
      'memory': 'page_memory',
    };

    const permKey = pagePermissionMap[page.toLowerCase()];
    if (!permKey) return true;

    // Economy page is accessible with either admin economy or personal wallet permission
    if (permKey === 'page_economy') {
      return can('page_economy') || can('page_wallet');
    }

    return can(permKey);
  };

  const getPermissionsForCategory = (category: string): PermissionKey[] => {
    return (Object.entries(PERMISSION_REGISTRY) as [PermissionKey, any][])
      .filter(([, meta]) => meta.category === category)
      .map(([key]) => key);
  };

  const isLockedByTier = (key: PermissionKey): boolean => {
    return !isPermissionAvailableForTier(key, tier);
  };

  return {
    can,
    canAny,
    canAll,
    check,
    canAccessPage,
    isOwner,
    tier,
    role,
    permissions,
    getPermissionsForCategory,
    isLockedByTier,
  };
}

export const PAGE_PERMISSION_MAP: Record<string, PermissionKey> = {
  '/dashboard': 'page_dashboard',
  '/dashboard/board': 'page_board',
  '/dashboard/economy': 'page_economy',
  '/dashboard/expenses': 'page_economy',
  '/dashboard/income': 'page_economy',
  '/dashboard/chat': 'page_chat',
  '/dashboard/team': 'page_team',
  '/dashboard/settings': 'page_settings',
  '/dashboard/calendar': 'page_calendar',
  '/dashboard/drive': 'page_drive',
  '/dashboard/templates': 'page_templates',
  '/dashboard/memory': 'page_memory',
};

export function getRequiredPermissionForRoute(pathname: string): PermissionKey | null {
  if (PAGE_PERMISSION_MAP[pathname]) {
    return PAGE_PERMISSION_MAP[pathname];
  }

  for (const [route, permission] of Object.entries(PAGE_PERMISSION_MAP)) {
    if (pathname.startsWith(route + '/')) {
      return permission;
    }
  }

  return null;
}
