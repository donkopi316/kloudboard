export type CsvSourceFormat = "trello" | "clickup" | "notion" | "generic";

export interface ParsedCard {
  title: string;
  description?: string;
  listName: string;
  labels: string[];
  members: string[];
  dueDate?: string;
}

export interface ParsedBoard {
  format: CsvSourceFormat;
  lists: string[];
  cards: ParsedCard[];
  labels: string[];
  members: string[];
}

export interface ColumnMapping {
  importedName: string;
  cardCount: number;
  included: boolean;
  isDoneColumn: boolean;
}

export interface LabelMapping {
  importedName: string;
  cardCount: number;
  action: "create" | "map" | "skip";
  targetLabelId?: string;
  targetLabelName?: string;
  color: string;
}

export interface MemberMappingEntry {
  importedName: string;
  cardCount: number;
  action: "map" | "invite" | "ghost";
  targetUserId?: string;
  targetUserName?: string;
  inviteEmail?: string;
  ghostName?: string;
}

// Shared sentinel values for mapping selectors
export const MAPPING_VALUES = {
  CREATE_NEW: "__create_new__",
  SKIP: "__skip__",
  INVITE: "__invite__",
  GHOST: "__ghost__",
} as const;

// Column names that likely represent a "done" or "completed" state
export const DONE_COLUMN_PATTERNS = [
  "done", "completed", "complete", "finished", "closed", "archived",
  "resolved", "shipped", "released", "delivered",
];
