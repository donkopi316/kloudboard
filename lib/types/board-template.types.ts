import type { BoardVisibility } from './video.types';

export interface BoardTemplate {
  id: string;
  name: string;
  description?: string;
  slug: string;
  category?: string;
  tags?: string[];
  thumbnail_url?: string;
  created_by: string;
  creator_name?: string;
  creator_avatar_url?: string;
  is_public: boolean;
  affiliate_code?: string;
  share_url?: string;
  use_count: number;
  stages: BoardTemplateStage[];
  labels: BoardTemplateLabel[];
  cards: BoardTemplateCard[];
  created_at: string;
  updated_at: string;
}

/** Snapshot JSON on `board_templates` rows (columns/cards may only exist here). */
export interface BoardTemplateSnapshotJson {
  columns?: BoardTemplateStage[];
  stages?: BoardTemplateStage[];
  labels?: BoardTemplateLabel[];
  cards?: BoardTemplateCard[];
}

/** Row shape from GET `/api/board-templates/:slug` including DB snapshot fields. */
export type BoardTemplatePublicRow = BoardTemplate & {
  snapshot?: BoardTemplateSnapshotJson;
  include_cards?: boolean;
  include_labels?: boolean;
};

export interface BoardTemplateStage {
  /** Present when the API returns stable ids; optional for template-only previews. */
  id?: string;
  name: string;
  color: string;
  order_index: number;
}

export interface BoardTemplateLabel {
  name: string;
  color: string;
}

export interface BoardTemplateCard {
  title: string;
  description?: string;
  stage_name: string;
  order_index: number;
  checklist_items?: BoardTemplateChecklistItem[];
  label_names?: string[];
}

export interface BoardTemplateChecklistItem {
  title: string;
  description?: string;
  order_index: number;
  is_required: boolean;
}

export interface DuplicateBoardRequest {
  name: string;
  include_cards: boolean;
  include_labels: boolean;
}

export interface DuplicateBoardResponse {
  board: {
    id: string;
    name: string;
  };
}

export interface SaveAsTemplateRequest {
  name: string;
  description?: string;
  is_public?: boolean;
  visibility?: BoardVisibility;
}

export interface MarketplaceTemplateItem {
  id: string;
  name: string;
  description?: string;
  thumbnail_url?: string;
  creator_name?: string;
  creator_avatar_url?: string;
  use_count: number;
  stage_count: number;
  card_count: number;
  tags?: string[];
  created_at: string;
}

export interface SaveAsTemplateResponse {
  template: BoardTemplate;
}

export interface ApplyTemplateRequest {
  project_id: string;
  board_name: string;
}

export interface ApplyTemplateResponse {
  board: {
    id: string;
    name: string;
    project_id: string;
  };
}

// --- New "board-as-template" types ---

export interface BoardTemplateListItem {
  id: string;
  name: string;
  description?: string;
  visibility: BoardVisibility;
  creator_name?: string;
  creator_avatar_url?: string;
  created_by?: string;
  use_count: number;
  stage_count: number;
  card_count: number;
  created_at: string;
  updated_at: string;
}

export interface BoardTemplatePreview {
  id: string;
  name: string;
  description?: string;
  visibility: BoardVisibility;
  creator_name?: string;
  creator_avatar_url?: string;
  stages: BoardTemplateStage[];
  labels: BoardTemplateLabel[];
  cards: BoardTemplateCard[];
  created_at: string;
  updated_at: string;
}

export interface UseTemplateRequest {
  project_id: string;
  name: string;
}

export interface UseTemplateResponse {
  board: {
    id: string;
    name: string;
    project_id: string;
  };
}
