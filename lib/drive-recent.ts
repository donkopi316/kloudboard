/**
 * Recent drive files per project. Stored in localStorage, keyed by projectId.
 * Used by the drive sidebar "Recent" section.
 */

const STORAGE_KEY_PREFIX = "drive-recent-";
const MAX_RECENT = 10;

export interface RecentFileItem {
  id: string;
  name: string;
  mime_type?: string;
  opened_at: string;
}

function storageKey(projectId: string): string {
  return `${STORAGE_KEY_PREFIX}${projectId}`;
}

export function getRecentFiles(projectId: string): RecentFileItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey(projectId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentFileItem[];
    return Array.isArray(parsed)
      ? parsed
          .filter((f) => f?.id && f?.name && f?.opened_at)
          .sort(
            (a, b) =>
              new Date(b.opened_at).getTime() - new Date(a.opened_at).getTime()
          )
          .slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

export function addRecentFile(
  projectId: string,
  file: { id: string; name: string; mime_type?: string }
): RecentFileItem[] {
  if (typeof window === "undefined") return [];
  const opened_at = new Date().toISOString();
  const current = getRecentFiles(projectId);
  const without = current.filter((f) => f.id !== file.id);
  const updated: RecentFileItem[] = [
    { id: file.id, name: file.name, mime_type: file.mime_type, opened_at },
    ...without,
  ].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(storageKey(projectId), JSON.stringify(updated));
  } catch {
    // ignore quota or other errors
  }
  return updated;
}
