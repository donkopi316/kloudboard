"use client";

export type EconomyCacheView = "admin" | "freelancer";

export type EconomyCacheKeyParams = {
  projectId: string;
  view: EconomyCacheView;
  userId?: string;
};

const ECONOMY_CACHE_TTL_MS = 60_000;

type EconomyCacheEntry<T> = {
  data: T;
  timestamp: number;
};

const economyCache = new Map<string, EconomyCacheEntry<unknown>>();

export function getEconomyCacheKey(params: EconomyCacheKeyParams): string {
  const { projectId, view, userId } = params;
  if (view === "freelancer" && userId) {
    return `${projectId}:freelancer:${userId}`;
  }
  return `${projectId}:admin`;
}

export function getCachedEconomyData<T>(cacheKey: string): T | null {
  const entry = economyCache.get(cacheKey) as EconomyCacheEntry<T> | undefined;
  if (!entry) return null;

  const isStale = Date.now() - entry.timestamp > ECONOMY_CACHE_TTL_MS;
  if (isStale) {
    economyCache.delete(cacheKey);
    return null;
  }

  return entry.data;
}

export function setCachedEconomyData<T>(cacheKey: string, data: T): void {
  economyCache.set(cacheKey, {
    data,
    timestamp: Date.now(),
  });
}
