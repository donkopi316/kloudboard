import { apiFetch } from "@/lib/api-client";
import { PlatformBoard } from "@/lib/import/types";
import { ParsedBoard } from "@/lib/csv/types";

/**
 * Fetch the Trello OAuth URL from the backend.
 * The API key lives server-side only.
 */
export async function getTrelloAuthUrl(): Promise<string> {
  const callbackUrl = `${window.location.origin}/import/trello/callback`;
  const res = await apiFetch(
    `/api/import/trello/auth-url?return_url=${encodeURIComponent(callbackUrl)}`
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to get Trello auth URL");
  }
  const data = await res.json();
  return data.url;
}

/**
 * Fetch the authenticated user's open Trello boards via the backend.
 */
export async function fetchTrelloBoards(
  token: string
): Promise<PlatformBoard[]> {
  const res = await apiFetch(`/api/import/trello/boards?trello_token=${encodeURIComponent(token)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to fetch Trello boards");
  }
  return res.json();
}

/**
 * Fetch a single Trello board's full data (lists, cards, labels, members)
 * and get it back as a ParsedBoard ready for the preview/mapping steps.
 */
export async function fetchTrelloBoardData(
  token: string,
  boardId: string
): Promise<ParsedBoard> {
  const res = await apiFetch(
    `/api/import/trello/boards/${boardId}?trello_token=${encodeURIComponent(token)}`
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to fetch Trello board data");
  }
  return res.json();
}
