export interface DriveFile {
  id: string;
  name: string;
  type: "file" | "folder" | "doc";
  mime_type?: string;
  mimeType?: string;
  size?: number;
  storage_path?: string;
  uploaded_by?: string;
  parent_id?: string | null;
  starred?: boolean;
  trashed?: boolean;
  shared?: boolean;
  metadata?: Record<string, any>;
  created_at?: string;
  updated_at?: string;
  modifiedAt?: Date;
  modifiedBy?: string;
  owner?: string;
  url?: string;
  thumbnail?: string;
  uploader?: {
    full_name?: string;
    email?: string;
    avatar_url?: string;
  };
}

export interface FileReview {
  id: string;
  file_id: string;
  user_id: string;
  content: string;
  timestamp_seconds?: number;
  position_x?: number;
  position_y?: number;
  resolved: boolean;
  resolved_by?: string;
  resolved_at?: string;
  parent_id?: string;
  created_at: string;
  updated_at: string;
  reviewer?: {
    user_id: string;
    full_name?: string;
    email?: string;
    avatar_url?: string;
  };
  annotations?: FileReviewAnnotation[];
  replies?: FileReview[];
}

export interface FileReviewAnnotation {
  id: string;
  review_id: string;
  type: "freehand" | "circle" | "rectangle" | "arrow" | "text";
  color: string;
  stroke_width: number;
  points: { x: number; y: number }[];
  text_content?: string;
}

// Review sharing types
export type ReviewShareMode = "private" | "project" | "public";

export interface ReviewShare {
  id: string;
  file_id: string;
  user_id?: string;
  email?: string;
  can_comment: boolean;
  invited_by: string;
  created_at: string;
  user?: {
    user_id: string;
    email: string;
    full_name?: string;
    avatar_url?: string;
  };
}

export interface GuestReviewer {
  name: string;
  email: string;
}

/** Effective share level for the current listing folder (from API); re-exported for UI typing. */
export type { DriveFolderPermissionLevel } from "@/lib/drive-folder-access";

// File-level transcription (video/audio files)
export interface TranscriptionSegment {
  start: number;  // seconds
  end: number;    // seconds
  text: string;
}

export interface FileTranscription {
  id: string;
  file_id: string;
  status: "pending" | "processing" | "completed" | "failed";
  segments: TranscriptionSegment[];
  full_text: string;
  language?: string;
  created_at: string;
}

export type ViewMode = "grid" | "list";
export type SortBy = "name" | "modified" | "size" | "type";
export type SortOrder = "asc" | "desc";
