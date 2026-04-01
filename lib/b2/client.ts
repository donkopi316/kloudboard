import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  ListPartsCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const B2_BUCKETS = {
  DRIVE_FILES: "kloudboard-drive-files",
  CHAT_ATTACHMENTS: "kloudboard-chat-attachments",
  USER_AVATARS: "kloudboard-user-avatars",
  PROJECT_LOGOS: "kloudboard-project-logos",
  DOCUMENT_IMAGES: "kloudboard-document-images",
} as const;

export type B2Bucket = (typeof B2_BUCKETS)[keyof typeof B2_BUCKETS];

/** Returns true if B2 env vars are set so uploads/downloads can use B2. */
export function isB2Configured(): boolean {
  const endpoint = process.env.NEXT_PUBLIC_B2_ENDPOINT;
  const accessKeyId = process.env.NEXT_PUBLIC_B2_APPLICATION_KEY_ID;
  const secretAccessKey = process.env.NEXT_PUBLIC_B2_APPLICATION_KEY;
  return Boolean(endpoint && accessKeyId && secretAccessKey);
}

function createB2Client(): S3Client {
  const endpoint = process.env.NEXT_PUBLIC_B2_ENDPOINT;
  const accessKeyId = process.env.NEXT_PUBLIC_B2_APPLICATION_KEY_ID;
  const secretAccessKey = process.env.NEXT_PUBLIC_B2_APPLICATION_KEY;
  const region = process.env.NEXT_PUBLIC_B2_REGION ?? "us-west-004";

  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Missing B2 configuration. Set NEXT_PUBLIC_B2_ENDPOINT, NEXT_PUBLIC_B2_APPLICATION_KEY_ID, NEXT_PUBLIC_B2_APPLICATION_KEY in env.",
    );
  }
  //des: add logging
  return new S3Client({
    endpoint,
    region,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    forcePathStyle: true,
  });
}

let b2Client: S3Client | null = null;

export function getB2Client(): S3Client {
  if (!b2Client) {
    b2Client = createB2Client();
  }
  return b2Client;
}

const MAX_FILE_SIZE = 100 * 1024 * 1024;

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "application/pdf",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
]);

export async function uploadToB2(
  bucket: B2Bucket,
  key: string,
  body: Buffer | Uint8Array | ReadableStream,
  contentType: string,
  options?: {
    cacheControl?: string;
    metadata?: Record<string, string>;
    skipTypeValidation?: boolean;
  },
): Promise<{ key: string; bucket: B2Bucket }> {
  if (key.includes("..") || key.startsWith("/")) {
    throw new Error("Invalid file key");
  }

  if (!options?.skipTypeValidation && !ALLOWED_MIME_TYPES.has(contentType)) {
    throw new Error(`File type not allowed: ${contentType}`);
  }

  if (body instanceof Buffer && body.length > MAX_FILE_SIZE) {
    throw new Error("File too large");
  }

  const client = getB2Client();

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
    CacheControl: options?.cacheControl || "max-age=31536000",
    Metadata: options?.metadata,
  });

  await client.send(command);

  return { key, bucket };
}

const MAX_SIGNED_URL_EXPIRY = 86400;

export async function getSignedDownloadUrl(
  bucket: B2Bucket,
  key: string,
  expiresInSeconds: number = 3600,
): Promise<string> {
  const safeExpiry = Math.min(expiresInSeconds, MAX_SIGNED_URL_EXPIRY);

  if (key.includes("..") || key.startsWith("/")) {
    throw new Error("Invalid file key");
  }

  const client = getB2Client();

  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
  });

  return getSignedUrl(client, command, { expiresIn: safeExpiry });
}

export async function getSignedUploadUrl(
  bucket: B2Bucket,
  key: string,
  contentType: string,
  expiresInSeconds: number = 3600,
): Promise<string> {
  const safeExpiry = Math.min(expiresInSeconds, MAX_SIGNED_URL_EXPIRY);

  if (key.includes("..") || key.startsWith("/")) {
    throw new Error("Invalid file key");
  }

  const client = getB2Client();

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
  });

  return getSignedUrl(client, command, { expiresIn: safeExpiry });
}

export function getPublicUrl(bucket: B2Bucket, key: string): string {
  if (key.includes("..") || key.startsWith("/")) {
    throw new Error("Invalid file key");
  }

  const publicUrl = process.env.NEXT_PUBLIC_B2_PUBLIC_URL;
  if (publicUrl) {
    return `${publicUrl.replace(/\/$/, "")}/file/${bucket}/${key}`;
  }

  const region = process.env.NEXT_PUBLIC_B2_REGION ?? "us-west-004";
  const cluster = region.split("-").pop() || "004";
  return `https://f${cluster}.backblazeb2.com/file/${bucket}/${key}`;
}

export async function deleteFromB2(
  bucket: B2Bucket,
  key: string,
): Promise<void> {
  if (key.includes("..") || key.startsWith("/")) {
    throw new Error("Invalid file key");
  }

  const client = getB2Client();

  const command = new DeleteObjectCommand({
    Bucket: bucket,
    Key: key,
  });

  await client.send(command);
}

export async function deleteMultipleFromB2(
  bucket: B2Bucket,
  keys: string[],
): Promise<void> {
  await Promise.all(keys.map((key) => deleteFromB2(bucket, key)));
}

export async function fileExistsInB2(
  bucket: B2Bucket,
  key: string,
): Promise<boolean> {
  if (key.includes("..") || key.startsWith("/")) {
    throw new Error("Invalid file key");
  }

  const client = getB2Client();

  try {
    const command = new HeadObjectCommand({
      Bucket: bucket,
      Key: key,
    });
    await client.send(command);
    return true;
  } catch {
    return false;
  }
}

export async function fileToBuffer(file: File | Blob): Promise<Buffer> {
  const arrayBuffer = await file.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

// ---------------------------------------------------------------------------
// Multipart upload helpers
// ---------------------------------------------------------------------------

export async function createMultipartUpload(
  bucket: B2Bucket,
  key: string,
  contentType: string,
): Promise<string> {
  if (key.includes("..") || key.startsWith("/")) {
    throw new Error("Invalid file key");
  }

  const client = getB2Client();
  const command = new CreateMultipartUploadCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
  });
  const response = await client.send(command);
  if (!response.UploadId) {
    throw new Error("Failed to create multipart upload: no UploadId returned");
  }
  return response.UploadId;
}

export async function getSignedPartUploadUrl(
  bucket: B2Bucket,
  key: string,
  uploadId: string,
  partNumber: number,
  expiresInSeconds: number = 3600,
): Promise<string> {
  const client = getB2Client();
  const command = new UploadPartCommand({
    Bucket: bucket,
    Key: key,
    UploadId: uploadId,
    PartNumber: partNumber,
  });
  return getSignedUrl(client, command, {
    expiresIn: Math.min(expiresInSeconds, MAX_SIGNED_URL_EXPIRY),
  });
}

export async function listUploadedParts(
  bucket: B2Bucket,
  key: string,
  uploadId: string,
): Promise<{ PartNumber: number; ETag: string }[]> {
  const client = getB2Client();
  const parts: { PartNumber: number; ETag: string }[] = [];
  let marker: string | undefined;

  do {
    const command = new ListPartsCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
      PartNumberMarker: marker,
    });
    const response = await client.send(command);

    for (const p of response.Parts ?? []) {
      if (p.PartNumber != null && p.ETag) {
        parts.push({ PartNumber: p.PartNumber, ETag: p.ETag });
      }
    }

    marker = response.IsTruncated
      ? String(response.NextPartNumberMarker)
      : undefined;
  } while (marker);

  return parts;
}

export async function completeMultipartUpload(
  bucket: B2Bucket,
  key: string,
  uploadId: string,
  parts: { PartNumber: number; ETag: string }[],
): Promise<void> {
  const client = getB2Client();
  const command = new CompleteMultipartUploadCommand({
    Bucket: bucket,
    Key: key,
    UploadId: uploadId,
    MultipartUpload: {
      Parts: parts.sort((a, b) => a.PartNumber - b.PartNumber),
    },
  });
  await client.send(command);
}

export async function abortMultipartUpload(
  bucket: B2Bucket,
  key: string,
  uploadId: string,
): Promise<void> {
  const client = getB2Client();
  const command = new AbortMultipartUploadCommand({
    Bucket: bucket,
    Key: key,
    UploadId: uploadId,
  });
  await client.send(command);
}
