/**
 * In-memory cache of blob URLs for freshly uploaded video files.
 * Keyed by `storagePath` so FileCard can look up a local blob before
 * falling back to the expensive /content proxy endpoint.
 */

const cache = new Map<string, string>();

export function setLocalVideoBlob(storagePath: string, blobUrl: string): void {
  cache.set(storagePath, blobUrl);
}

export function getLocalVideoBlob(storagePath: string | undefined): string | null {
  if (!storagePath) return null;
  return cache.get(storagePath) ?? null;
}

export function revokeLocalVideoBlob(storagePath: string | undefined): void {
  if (!storagePath) return;
  const url = cache.get(storagePath);
  if (url) {
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    cache.delete(storagePath);
  }
}

/**
 * Separate cache for board-card video attachments, keyed by attachmentId.
 */

const attachmentCache = new Map<string, string>();

export function setLocalAttachmentBlob(attachmentId: string, blobUrl: string): void {
  attachmentCache.set(attachmentId, blobUrl);
}

export function getLocalAttachmentBlob(attachmentId: string | undefined): string | null {
  if (!attachmentId) return null;
  return attachmentCache.get(attachmentId) ?? null;
}

export function revokeLocalAttachmentBlob(attachmentId: string | undefined): void {
  if (!attachmentId) return;
  const url = attachmentCache.get(attachmentId);
  if (url) {
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    attachmentCache.delete(attachmentId);
  }
}
