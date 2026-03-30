import {
  getDriveMaxFileSizeBytesClient,
  MAX_SINGLE_PART_OBJECT_BYTES,
} from "@/lib/drive-upload-limits";

/** Re-export for callers that need the single-object ceiling (S3/B2 PutObject). */
export { MAX_SINGLE_PART_OBJECT_BYTES };

export const MAX_FILE_SIZE_BYTES = getDriveMaxFileSizeBytesClient();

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

