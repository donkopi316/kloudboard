export const STORAGE_PER_ROLE = {
  owner: 10 * 1024 * 1024 * 1024,    
  admin: 10 * 1024 * 1024 * 1024,     
  freelancer: 4 * 1024 * 1024 * 1024, 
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
    fromAdmins: number;
    fromFreelancers: number;
    fromExtraPacks: number;
  };
  extraPacks: number;
}

export interface TeamCounts {
  owners: number;
  admins: number;
  freelancers: number;
  guests: number;
}

export function calculateStorageQuota(
  teamCounts: TeamCounts,
  extraStoragePacks: number = 0,
  usedBytes: number = 0
): StorageQuota {
  const fromOwner = teamCounts.owners * STORAGE_PER_ROLE.owner;
  const fromAdmins = teamCounts.admins * STORAGE_PER_ROLE.admin;
  const fromFreelancers = teamCounts.freelancers * STORAGE_PER_ROLE.freelancer;
  const fromExtraPacks = extraStoragePacks * EXTRA_STORAGE_PACK;

  const limit = fromOwner + fromAdmins + fromFreelancers + fromExtraPacks;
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
      fromAdmins,
      fromFreelancers,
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
