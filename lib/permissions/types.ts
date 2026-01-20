export type RoleTier = 'owner' | 'admin' | 'freelancer' | 'guest';

export type PermissionCategory =
  | 'navigation' 
  | 'dashboard'  
  | 'board'       
  | 'economy'     
  | 'chat'        
  | 'team'       
  | 'settings'       
  | 'calendar'       
  | 'drive'        
  | 'templates'     
  | 'integrations'; 

export interface PermissionMeta {
  label: string;
  description: string;
  category: PermissionCategory;
  parent?: PermissionKey;
  minTier: RoleTier;
  isPageAccess?: boolean;
  isDangerous?: boolean;
  order?: number;
}

export type PermissionKey =
  | 'page_dashboard'       
  | 'page_board'          
  | 'page_economy'          
  | 'page_chat'             
  | 'page_team'             
  | 'page_settings'       
  | 'page_calendar'         
  | 'page_drive'          
  | 'page_templates'       
  | 'page_memory'        
  
  | 'dashboard_view_analytics'    
  | 'dashboard_view_revenue'       
  | 'dashboard_view_performance'   
  | 'dashboard_export_reports'     
  
  | 'board_view_all_videos'       
  | 'board_view_assigned_only'     
  | 'board_create_video'           
  | 'board_edit_video'            
  | 'board_delete_video'          
  | 'board_move_video'            
  | 'board_assign_members'      
  | 'board_manage_stages'         
  | 'board_complete_video'       
  | 'board_archive_video'          
  | 'board_duplicate_video'        
  | 'board_bulk_actions'           
  | 'board_view_activity'          
  | 'board_add_comments'           
  | 'board_manage_files'           
  | 'board_set_deadlines'         
  | 'board_set_priority'          
  
  | 'economy_view_overview'        
  | 'economy_view_income'          
  | 'economy_view_expenses'      
  | 'economy_add_income'        
  | 'economy_add_expense'       
  | 'economy_edit_entries'     
  | 'economy_delete_entries'     
  | 'economy_view_payouts'      
  | 'economy_approve_payouts'      
  | 'economy_reject_payouts'      
  | 'economy_execute_payouts'     
  | 'economy_view_wallet'       
  | 'economy_request_payout'      
  | 'economy_view_team_earnings'  
  | 'economy_set_rates'            
  | 'economy_export_data'        
  | 'economy_view_upcoming'        
  
  | 'chat_send_messages'          
  | 'chat_delete_own_messages'     
  | 'chat_delete_any_message'      
  | 'chat_create_channels'         
  | 'chat_manage_channels'      
  | 'chat_view_all_channels'       
  | 'chat_send_attachments'       
  | 'chat_mention_everyone'       
  | 'chat_start_threads'          
  | 'chat_pin_messages'           
  | 'chat_manage_permissions'     
  
  | 'team_view_members'            
  | 'team_view_roles'           
  | 'team_invite_members'          
  | 'team_remove_members'       
  | 'team_change_roles'           
  | 'team_create_roles'        
  | 'team_edit_roles'            
  | 'team_delete_roles'          
  | 'team_view_invitations'      
  | 'team_cancel_invitations'     
  | 'team_resend_invitations'     
  
  | 'settings_view_project'        
  | 'settings_edit_project'       
  | 'settings_manage_branding'     
  | 'settings_manage_integrations' 
  | 'settings_manage_billing'      
  | 'settings_manage_api'          
  | 'settings_export_project'      
  | 'settings_delete_project'      
  | 'settings_transfer_ownership'  
  
  | 'calendar_view_schedule'      
  | 'calendar_create_events'       
  | 'calendar_edit_events'        
  | 'calendar_delete_events'     
  | 'calendar_manage_publishing'
  
  | 'drive_view_files'            
  | 'drive_upload_files'          
  | 'drive_download_files'         
  | 'drive_delete_files'       
  | 'drive_create_folders'       
  | 'drive_manage_folders'        
  | 'drive_share_files'           
  
  | 'templates_view'           
  | 'templates_create'         
  | 'templates_edit'            
  | 'templates_delete'            
  | 'templates_apply'              
  
  | 'memory_view'                
  | 'memory_add'                  
  | 'memory_edit'               
  | 'memory_delete';             

export type Permissions = Record<PermissionKey, boolean>;

export type PartialPermissions = Partial<Permissions>;

export interface PermissionState {
  permissions: Permissions;
  tier: RoleTier;
  isOwner: boolean;
  role: string;
}

export interface PermissionCheckResult {
  allowed: boolean;
  reason?: 'granted' | 'denied' | 'tier_locked' | 'owner_only';
}

export const LEGACY_PERMISSION_MAP: Record<string, PermissionKey[]> = {
  can_view_dashboard: ['page_dashboard', 'dashboard_view_analytics'],
  can_view_expenses: ['page_economy', 'economy_view_expenses'],
  can_view_income: ['page_economy', 'economy_view_income'],
  can_view_chat: ['page_chat', 'chat_send_messages'],
  can_view_team: ['page_team', 'team_view_members'],
  can_view_videos: ['page_board', 'board_view_all_videos'], 
  can_view_settings: ['page_settings', 'settings_view_project'],
  
  can_manage_team: ['team_invite_members', 'team_remove_members', 'team_change_roles'],
  can_manage_settings: ['settings_edit_project', 'settings_manage_branding'],
  
  can_view_economy: ['page_economy', 'economy_view_overview'],
  can_view_wallet: ['economy_view_wallet'],
  can_approve_payouts: ['economy_approve_payouts', 'economy_reject_payouts'],
  can_execute_payouts: ['economy_execute_payouts'],
  can_complete_videos: ['board_complete_video'],
  
  can_create_videos: ['board_create_video'],
  can_edit_videos: ['board_edit_video'],
  can_delete_videos: ['board_delete_video'],
  can_move_videos: ['board_move_video'],
};

export function mapLegacyPermission(legacyKey: string): PermissionKey[] {
  return LEGACY_PERMISSION_MAP[legacyKey] || [];
}
