/** Per owner/member seat — must match `kloudboard-backend/src/storage/storage.service.ts` */
export const STORAGE_PER_SEAT = 10 * 1024 * 1024 * 1024; // 10 GB

/** Default pool when treating workspace as a single bucket (fallbacks / copy) */
export const STORAGE_FREE_BASE = 10 * 1024 * 1024 * 1024; // 10 GB

const GB = 1024 * 1024 * 1024;
const TB = 1024 * GB;

/**
 * Plan-aware workspace storage limit. Must match the calculation in
 * `components/dashboard/workspace-usage-button.tsx`.
 *
 * - Free: 10 GB flat (PLAN_LIMITS.free.storageGB)
 * - Pro: 10 GB base + 50 GB × seat count (PLAN_LIMITS.pro.storageGBPerSeat)
 * - Plus any extra TB storage packs
 */
export function calculateWorkspaceStorageLimitBytes(options: {
  isPro: boolean;
  seatCount: number;
  extraPacks?: number;
  freeStorageGB: number;
  proStorageGBPerSeat: number;
}): number {
  const { isPro, seatCount, extraPacks = 0, freeStorageGB, proStorageGBPerSeat } = options;
  const freeLimit = freeStorageGB * GB;
  const baseLimit = isPro
    ? freeLimit + proStorageGBPerSeat * Math.max(1, seatCount) * GB
    : freeLimit;
  return baseLimit + extraPacks * TB;
}

export const STORAGE_PER_ROLE = {
  owner: STORAGE_PER_SEAT,
  member: STORAGE_PER_SEAT,
  guest: 0,
} as const;

export const EXTRA_STORAGE_PACK = 1024 * 1024 * 1024 * 1024;

export interface StorageQuota {
  limit: number;
  used: number;
  remaining: number;
  percentUsed: number;
  isBlocked: boolean;
  breakdown: {
    fromOwner: number;
    fromMembers: number;
    fromExtraPacks: number;
  };
  extraPacks: number;
}

export interface TeamCounts {
  owners: number;
  members: number;
  guests: number;
}

export function calculateStorageQuota(
  teamCounts: TeamCounts,
  extraStoragePacks: number = 0,
  usedBytes: number = 0
): StorageQuota {
  const fromOwner = teamCounts.owners * STORAGE_PER_ROLE.owner;
  const fromMembers = teamCounts.members * STORAGE_PER_ROLE.member;
  const fromExtraPacks = extraStoragePacks * EXTRA_STORAGE_PACK;

  const limit = fromOwner + fromMembers + fromExtraPacks;
  const remaining = Math.max(0, limit - usedBytes);
  const percentUsed = limit > 0 ? Math.min(100, (usedBytes / limit) * 100) : 0;

  return {
    limit,
    used: usedBytes,
    remaining,
    percentUsed,
    isBlocked: usedBytes >= limit,
    breakdown: {
      fromOwner,
      fromMembers,
      fromExtraPacks,
    },
    extraPacks: extraStoragePacks,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const k = 1024;
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${units[i]}`;
}

export function wouldExceedQuota(
  quota: StorageQuota,
  fileSizeBytes: number
): boolean {
  return quota.used + fileSizeBytes > quota.limit;
}

export function getStorageWarningLevel(
  percentUsed: number
): 'ok' | 'warning' | 'critical' | 'blocked' {
  if (percentUsed >= 100) return 'blocked';
  if (percentUsed >= 90) return 'critical';
  if (percentUsed >= 75) return 'warning';
  return 'ok';
}
