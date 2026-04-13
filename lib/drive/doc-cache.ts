"use client";

const DOC_CACHE_TTL_MS = 5 * 60_000; // 5 minutes

interface DocCacheEntry {
  data: any;
  timestamp: number;
}

const docCache = new Map<string, DocCacheEntry>();

export function getCachedDoc(fileId: string): any | null {
  const entry = docCache.get(fileId);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > DOC_CACHE_TTL_MS) {
    docCache.delete(fileId);
    return null;
  }
  return entry.data;
}

export function setCachedDoc(fileId: string, data: any): void {
  docCache.set(fileId, { data, timestamp: Date.now() });
}

export function clearCachedDoc(fileId: string): void {
  docCache.delete(fileId);
}
