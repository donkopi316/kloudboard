"use client";

import type { DriveFile } from "@/lib/types/drive.types";
import type { DriveSection } from "@/components/drive/drive-sidebar";

type DriveCacheKeyParams = {
  projectId: string;
  section: DriveSection;
  folderId: string | null;
  search: string;
};

const DRIVE_CACHE_TTL_MS = 30_000;

type DriveCacheEntry = {
  files: DriveFile[];
  timestamp: number;
};

const driveCache = new Map<string, DriveCacheEntry>();

export function getDriveCacheKey(params: DriveCacheKeyParams): string {
  return JSON.stringify(params);
}

export function getCachedDriveFiles(cacheKey: string): DriveFile[] | null {
  const entry = driveCache.get(cacheKey);
  if (!entry) return null;

  const isStale = Date.now() - entry.timestamp > DRIVE_CACHE_TTL_MS;
  if (isStale) {
    driveCache.delete(cacheKey);
    return null;
  }

  return entry.files;
}

export function setCachedDriveFiles(cacheKey: string, files: DriveFile[]): void {
  driveCache.set(cacheKey, {
    files,
    timestamp: Date.now(),
  });
}

