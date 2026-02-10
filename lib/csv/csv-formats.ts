import { CsvSourceFormat, ParsedCard } from "./types";

interface FormatDefinition {
  format: CsvSourceFormat;
  /** Headers that must all be present (case-insensitive) to match this format */
  requiredHeaders: string[];
  mapRow: (row: Record<string, string>) => ParsedCard | null;
}

function get(row: Record<string, string>, ...keys: string[]): string {
  for (const key of keys) {
    const found = Object.keys(row).find(
      (k) => k.toLowerCase().trim() === key.toLowerCase()
    );
    if (found && row[found]?.trim()) return row[found].trim();
  }
  return "";
}

function splitList(value: string): string[] {
  if (!value) return [];
  return value
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const FORMATS: FormatDefinition[] = [
  {
    format: "trello",
    requiredHeaders: ["card name", "list name"],
    mapRow: (row) => {
      const title = get(row, "Card Name", "card name");
      const listName = get(row, "List Name", "list name");
      if (!title || !listName) return null;
      return {
        title,
        description: get(row, "Card Description", "card description"),
        listName,
        labels: splitList(get(row, "Labels", "labels")),
        members: splitList(get(row, "Members", "members")),
        dueDate: get(row, "Due Date", "due date") || undefined,
      };
    },
  },
  {
    format: "clickup",
    requiredHeaders: ["task name", "status"],
    mapRow: (row) => {
      const title = get(row, "Task Name", "task name");
      const listName = get(row, "Status", "status", "List");
      if (!title || !listName) return null;
      return {
        title,
        description: get(row, "Task Description", "task description", "Description"),
        listName,
        labels: splitList(get(row, "Tags", "tags")),
        members: splitList(get(row, "Assignees", "assignees", "Assignee")),
        dueDate: get(row, "Due Date", "due date", "Due date") || undefined,
      };
    },
  },
  {
    format: "notion",
    requiredHeaders: ["name", "status"],
    mapRow: (row) => {
      const title = get(row, "Name", "Title", "name", "title");
      const listName = get(row, "Status", "status");
      if (!title || !listName) return null;
      return {
        title,
        description: get(row, "Description", "Notes", "description", "notes"),
        listName,
        labels: splitList(get(row, "Tags", "Labels", "tags", "labels")),
        members: splitList(get(row, "Assign", "Assignee", "Person", "assign", "assignee")),
        dueDate: get(row, "Date", "Due", "Due Date", "date", "due") || undefined,
      };
    },
  },
];

/** Generic fallback: uses first column as title, second as list name */
function genericMapRow(
  headers: string[],
  row: Record<string, string>
): ParsedCard | null {
  const title = row[headers[0]]?.trim();
  const listName = row[headers[1]]?.trim() || "To Do";
  if (!title) return null;
  return {
    title,
    description: headers.length > 2 ? row[headers[2]]?.trim() : undefined,
    listName,
    labels: [],
    members: [],
  };
}

export function detectFormat(headers: string[]): {
  format: CsvSourceFormat;
  mapRow: (row: Record<string, string>) => ParsedCard | null;
} {
  const lower = headers.map((h) => h.toLowerCase().trim());

  for (const def of FORMATS) {
    if (def.requiredHeaders.every((rh) => lower.includes(rh))) {
      return { format: def.format, mapRow: def.mapRow };
    }
  }

  return {
    format: "generic",
    mapRow: (row) => genericMapRow(headers, row),
  };
}
