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
  action: "create" | "map";
  targetStageId?: string;
  targetStageName?: string;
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
  action: "map" | "invite" | "skip";
  targetUserId?: string;
  targetUserName?: string;
  inviteEmail?: string;
}

// Shared sentinel values for mapping selectors
export const MAPPING_VALUES = {
  CREATE_NEW: "__create_new__",
  SKIP: "__skip__",
  INVITE: "__invite__",
} as const;
