const ONE_GB = 1024 * 1024 * 1024;

export const MAX_FILE_SIZE_BYTES = (() => {
  const raw =
    process.env.NEXT_PUBLIC_DRIVE_MAX_FILE_SIZE_BYTES ||
    process.env.DRIVE_MAX_FILE_SIZE_BYTES;
  if (!raw) return ONE_GB;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return ONE_GB;
  return Math.min(parsed, 5 * ONE_GB);
})();

export function isFileTooLarge(file: File, maxBytes: number = MAX_FILE_SIZE_BYTES): boolean {
  return file.size > maxBytes;
}

export function formatMaxFileSize(bytes: number = MAX_FILE_SIZE_BYTES): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    const gb = mb / 1024;
    return `${gb.toFixed(1)}GB`;
  }
  return `${Math.round(mb)}MB`;
}

