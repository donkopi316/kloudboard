
/** Lightweight team member info returned by GET /api/projects/{id}/team */
export interface TeamMemberInfo {
  user_id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: string;
}

export type InvitationStatus = 'pending' | 'accepted' | 'declined' | 'expired';

export interface ProjectMember {
  id: string;
  project_id: string;
  user_id: string;
  role: string;
  role_tier: 'member' | 'guest';
  user_type?: 'member' | 'guest';
  email?: string;
  full_name?: string | null;
  avatar_url?: string | null;
  is_owner: boolean;
  /** When the user became a member (from project_members.created_at). */
  joined_at?: string | null;
  /** Legacy / API fallback; prefer joined_at when present. */
  created_at?: string | null;
  updated_at?: string | null;

  can_view_economy?: boolean;
  can_view_wallet?: boolean;
  can_approve_payouts?: boolean;
  can_execute_payouts?: boolean;
  can_complete_videos?: boolean;
  can_create_videos?: boolean;
  can_edit_videos?: boolean;
  can_delete_videos?: boolean;
  can_move_videos?: boolean;
}

export interface ProjectInvitation {
  id: string;
  project_id: string;
  email: string;
  role: string;
  user_type?: 'member' | 'guest';
  invited_by: string;
  inviter_email?: string;
  token: string;
  status: InvitationStatus;
  expires_at: string;
  accepted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectPermissions {
  id: string;
  project_id: string;
  role: string;
  role_tier: 'member' | 'guest';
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

  created_at: string;
  updated_at: string;
}

export interface UserProjectPermissions {
  is_owner: boolean;
  role: string;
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


export interface InviteMemberRequest {
  email: string;
  role: string;
}

export interface InviteMemberResponse {
  success: boolean;
  invitation?: ProjectInvitation;
  error?: string;
}

export interface UpdateMemberRoleRequest {
  role: string;
}

export interface CreateRoleRequest {
  role: string;
  role_tier?: 'member' | 'guest';
  permissions: Partial<Omit<ProjectPermissions, 'id' | 'project_id' | 'role' | 'created_at' | 'updated_at'>>;
}

export interface UpdateRolePermissionsRequest {
  permissions: Partial<Omit<ProjectPermissions, 'id' | 'project_id' | 'role' | 'created_at' | 'updated_at'>>;
}

export interface TeamMembersResponse {
  members: ProjectMember[];
  invitations: ProjectInvitation[];
}

export interface RolesResponse {
  roles: Array<{
    role: string;
    permissions: ProjectPermissions;
    member_count: number;
  }>;
}

export type PermissionKey = keyof Omit<ProjectPermissions, 'id' | 'project_id' | 'role' | 'created_at' | 'updated_at'>;

export const DEFAULT_ROLE_PERMISSIONS: Omit<ProjectPermissions, 'id' | 'project_id' | 'role' | 'created_at' | 'updated_at'> = {
  role_tier: 'member',
  is_protected: false,
  is_template: true,
  can_view_dashboard: true,
  can_view_expenses: true,
  can_view_income: true,
  can_view_chat: true,
  can_view_team: true,
  can_view_videos: true,
  can_view_settings: true,
  can_manage_team: true,
  can_manage_settings: true,
  can_view_economy: true,
  can_view_wallet: true,
  can_approve_payouts: true,
  can_execute_payouts: true,
  can_complete_videos: true,
  can_create_videos: true,
  can_edit_videos: true,
  can_delete_videos: true,
  can_move_videos: true,
};

export const OWNER_PERMISSIONS: Omit<ProjectPermissions, 'id' | 'project_id' | 'role' | 'created_at' | 'updated_at'> = {
  role_tier: 'member',
  is_protected: true,
  is_template: false,
  can_view_dashboard: true,
  can_view_expenses: true,
  can_view_income: true,
  can_view_chat: true,
  can_view_team: true,
  can_view_videos: true,
  can_view_settings: true,
  can_manage_team: true,
  can_manage_settings: true,
  can_view_economy: true,
  can_view_wallet: true,
  can_approve_payouts: true,
  can_execute_payouts: true,
  can_complete_videos: true,
  can_create_videos: true,
  can_edit_videos: true,
  can_delete_videos: true,
  can_move_videos: true,
};

export const MEMBER_DEFAULT_PERMISSIONS: Omit<ProjectPermissions, 'id' | 'project_id' | 'role' | 'created_at' | 'updated_at'> = {
  role_tier: 'member',
  is_protected: false,
  is_template: true,
  can_view_dashboard: true,
  can_view_expenses: true,
  can_view_income: true,
  can_view_chat: true,
  can_view_team: true,
  can_view_videos: true,
  can_view_settings: true,
  can_manage_team: true,
  can_manage_settings: true,
  can_view_economy: true,
  can_view_wallet: true,
  can_approve_payouts: true,
  can_execute_payouts: true,
  can_complete_videos: true,
  can_create_videos: true,
  can_edit_videos: true,
  can_delete_videos: true,
  can_move_videos: true,
};

export const GUEST_DEFAULT_PERMISSIONS: Omit<ProjectPermissions, 'id' | 'project_id' | 'role' | 'created_at' | 'updated_at'> = {
  role_tier: 'guest',
  is_protected: true,
  is_template: true,
  can_view_dashboard: false,
  can_view_expenses: false,
  can_view_income: false,
  can_view_chat: true,
  can_view_team: false,
  can_view_videos: false,
  can_view_settings: false,
  can_manage_team: false,
  can_manage_settings: false,
  can_view_economy: false,
  can_view_wallet: false,
  can_approve_payouts: false,
  can_execute_payouts: false,
  can_complete_videos: false,
  can_create_videos: false,
  can_edit_videos: false,
  can_delete_videos: false,
  can_move_videos: false,
};
