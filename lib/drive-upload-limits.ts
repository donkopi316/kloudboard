const ONE_GB = 1024 * 1024 * 1024;

/**
 * S3-compatible storage (including B2) allows at most 5 GiB per single PutObject.
 * To support larger files per object, add multipart upload (CreateMultipartUpload,
 * UploadPart, CompleteMultipartUpload) and raise caps only after that path exists.
 */
export const MAX_SINGLE_PART_OBJECT_BYTES = 5 * ONE_GB;

function parseMaxFileBytes(
  primary: string | undefined,
  secondary: string | undefined,
): number {
  const raw = primary || secondary;
  if (!raw) return MAX_SINGLE_PART_OBJECT_BYTES;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return MAX_SINGLE_PART_OBJECT_BYTES;
  return Math.min(parsed, MAX_SINGLE_PART_OBJECT_BYTES);
}

/** Browser bundles: prefer NEXT_PUBLIC_* so the limit is available client-side. */
export function getDriveMaxFileSizeBytesClient(): number {
  return parseMaxFileBytes(
    process.env.NEXT_PUBLIC_DRIVE_MAX_FILE_SIZE_BYTES,
    process.env.DRIVE_MAX_FILE_SIZE_BYTES,
  );
}

/** Next.js Route Handlers: prefer server-only DRIVE_* then public fallback. */
export function getDriveMaxFileSizeBytesServer(): number {
  return parseMaxFileBytes(
    process.env.DRIVE_MAX_FILE_SIZE_BYTES,
    process.env.NEXT_PUBLIC_DRIVE_MAX_FILE_SIZE_BYTES,
  );
}
