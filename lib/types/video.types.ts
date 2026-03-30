export type BoardVisibility = 'private' | 'workspace' | 'shared' | 'marketplace';

export interface Board {
  id: string;
  project_id: string;
  name: string;
  description?: string;
  color?: string;
  image_url?: string;
  emoji?: string;
  is_default?: boolean;
  order_index: number;
  created_by?: string;
  visibility?: BoardVisibility;
  share_url?: string;
  affiliate_code?: string;
  slug?: string;
  use_count?: number;
  creator_name?: string;
  creator_avatar_url?: string;
  created_at: string;
  updated_at: string;
}

export interface KanbanStage {
  id: string;
  project_id: string;
  board_id: string;
  name: string;
  color: string;
  order_index: number;
  created_at: string;
  updated_at: string;
}

export interface VideoTemplate {
  id: string;
  project_id: string;
  name: string;
  description?: string;
  estimated_duration_days?: number;
  color: string;
  created_by?: string;
  use_count: number;
  created_at: string;
  updated_at: string;
}

export interface TemplateChecklistItem {
  id: string;
  template_id: string;
  title: string;
  description?: string;
  stage_name: string;
  order_index: number;
  is_required: boolean;
  created_at: string;
}

export interface Video {
  id: string;
  project_id: string;
  board_id?: string;
  template_id?: string;
  title: string;
  description?: string;
  status: string;
  kanban_stage_id?: string | null;
  script_id?: string;
  video_url?: string;
  thumbnail_url?: string;
  publish_date?: string;
  custom_fields: Record<string, any>;
  order_index?: number;
  due_date?: string;
  is_archived: boolean;
  archived_at?: string;
  completed_at?: string;
  cover_image_url?: string;
  created_at: string;
  updated_at: string;
}

export interface VideoChecklistItem {
  id: string;
  video_id: string;
  template_item_id?: string;
  title: string;
  description?: string;
  is_completed: boolean;
  completed_at?: string;
  completed_by?: string;
  assigned_to?: string;
  due_date?: string;
  order_index: number;
  is_header?: boolean;
  stage_name?: string;
  created_at: string;
  updated_at: string;
}

export interface VideoFinancial {
  id: string;
  video_id: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  currency: string;
  description?: string;
  date: string;
  is_projected: boolean;
  created_at: string;
  updated_at: string;
}

export interface VideoWithDetails extends Video {
  template?: VideoTemplate;
  checklist_items?: VideoChecklistItem[];
  financials?: VideoFinancial[];
  script?: {
    id: string;
    title: string;
  };
  labels?: VideoLabelAssignment[];
  assignees?: VideoAssignee[];
  comments?: VideoComment[];
  attachments?: VideoAttachment[];
  comment_count?: number;
  activity?: VideoActivityLog[];
}

export interface TemplateWithItems extends VideoTemplate {
  checklist_items?: TemplateChecklistItem[];
}

export interface VideoFinancialSummary {
  total_income: number;
  total_expenses: number;
  net: number;
  projected_income: number;
  projected_expenses: number;
  actual_income: number;
  actual_expenses: number;
}

export interface CreateVideoRequest {
  title: string;
  description?: string;
  template_id?: string;
  status?: string;
  due_date?: string;
  board_id?: string;
}

export interface UpdateVideoRequest {
  title?: string;
  description?: string;
  status?: string;
  script_id?: string;
  video_url?: string;
  thumbnail_url?: string;
  due_date?: string;
  publish_date?: string;
  custom_fields?: Record<string, any>;
  order_index?: number;
  is_archived?: boolean;
}

export interface CreateTemplateRequest {
  name: string;
  description?: string;
  estimated_duration_days?: number;
  checklist_items?: Array<{
    title: string;
    description?: string;
    stage_name: string;
    is_required?: boolean;
  }>;
}

export interface CreateChecklistItemRequest {
  title: string;
  description?: string;
  assigned_to?: string;
  due_date?: string;
}

export interface UpdateChecklistItemRequest {
  title?: string;
  description?: string;
  is_completed?: boolean;
  assigned_to?: string;
  due_date?: string;
}

export interface CreateFinancialRequest {
  type: 'income' | 'expense';
  category: string;
  amount: number;
  currency?: string;
  description?: string;
  date?: string;
  is_projected?: boolean;
}

export interface UpdateStageRequest {
  name?: string;
  color?: string;
  order_index?: number;
}

export interface VideoLabel {
  id: string;
  project_id: string;
  name: string;
  color: string;
  created_at: string;
}

export interface VideoLabelAssignment {
  id: string;
  video_id: string;
  label_id: string;
  created_at: string;
  label?: VideoLabel;
}

export interface VideoAssignee {
  id: string;
  video_id: string;
  user_id: string;
  assigned_at: string;
  user?: {
    id: string;
    email: string;
    full_name?: string;
    avatar_url?: string;
  };
}

export interface VideoComment {
  id: string;
  video_id: string;
  user_id: string;
  content: string;
  is_edited: boolean;
  edited_at?: string;
  created_at: string;
  updated_at: string;
  /** Set when this row is a reply to another comment (same video). */
  parent_id?: string | null;
  user?: {
    id: string;
    email: string;
    full_name?: string;
    avatar_url?: string | null;
  };
}

export interface VideoAttachment {
  id: string;
  video_id: string;
  uploaded_by: string;
  name: string;
  file_url: string;
  file_type?: string;
  file_size?: number;
  is_cover: boolean;
  created_at: string;
}

export interface VideoActivityLog {
  id: string;
  video_id: string;
  user_id: string;
  action_type: string;
  entity_type: string;
  entity_id?: string;
  details: Record<string, any>;
  created_at: string;
  user?: {
    id: string;
    email: string;
    full_name?: string;
    avatar_url?: string;
  };
}
