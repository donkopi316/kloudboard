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

export interface MemberMapping {
  csvName: string;
  userId: string | null;
}
