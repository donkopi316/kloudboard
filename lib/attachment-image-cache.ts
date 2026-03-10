/**
 * In-memory cache for attachment image object URLs so repeat views (card thumbnail,
 * expanded view, attachments tab) show instantly without re-fetching.
 */
const MAX_ENTRIES = 200;
const keyOrder: string[] = [];
const cache = new Map<string, string>();

function cacheKey(projectId: string, videoId: string, attachmentId: string): string {
  return `${projectId}/${videoId}/${attachmentId}`;
}

function evictOne(): void {
  const k = keyOrder.shift();
  if (k) {
    const url = cache.get(k);
    if (url) URL.revokeObjectURL(url);
    cache.delete(k);
  }
}

export function getAttachmentImageUrl(
  projectId: string,
  videoId: string,
  attachmentId: string
): string | null {
  return cache.get(cacheKey(projectId, videoId, attachmentId)) ?? null;
}

export function setAttachmentImageUrl(
  projectId: string,
  videoId: string,
  attachmentId: string,
  objectUrl: string
): void {
  const k = cacheKey(projectId, videoId, attachmentId);
  if (cache.has(k)) return;
  while (keyOrder.length >= MAX_ENTRIES) evictOne();
  cache.set(k, objectUrl);
  keyOrder.push(k);
}
