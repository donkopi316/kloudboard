import { ParsedBoard } from "./types";
import { detectFormat } from "./csv-formats";

/**
 * Character-by-character CSV parser that handles quoted fields,
 * embedded newlines, and escaped quotes.
 */
function parseCsvText(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      i++;
      continue;
    }

    if (ch === ",") {
      row.push(field);
      field = "";
      i++;
      continue;
    }

    if (ch === "\r") {
      i++;
      continue;
    }

    if (ch === "\n") {
      row.push(field);
      field = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      i++;
      continue;
    }

    field += ch;
    i++;
  }

  // Last field / row
  row.push(field);
  if (row.some((c) => c.trim())) rows.push(row);

  return rows;
}

export function parseCsvContent(csvText: string): ParsedBoard {
  const rows = parseCsvText(csvText);
  if (rows.length < 2) {
    return { format: "generic", lists: [], cards: [], labels: [], members: [] };
  }

  const headers = rows[0].map((h) => h.trim());
  const { format, mapRow } = detectFormat(headers);

  const cards = [];
  const listsSet = new Set<string>();
  const labelsSet = new Set<string>();
  const membersSet = new Set<string>();

  for (let i = 1; i < rows.length; i++) {
    const rowData: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      rowData[headers[j]] = rows[i][j] || "";
    }
    const card = mapRow(rowData);
    if (card) {
      cards.push(card);
      listsSet.add(card.listName);
      card.labels.forEach((l) => labelsSet.add(l));
      card.members.forEach((m) => membersSet.add(m));
    }
  }

  return {
    format,
    lists: Array.from(listsSet),
    cards,
    labels: Array.from(labelsSet),
    members: Array.from(membersSet),
  };
}
