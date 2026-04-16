import "server-only";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getB2Client, isB2Configured, B2_BUCKETS } from "@/lib/b2/client";

/**
 * Extract B2 bucket and key from a full B2 URL (aligned with proxy-attachment).
 */
function parseB2Url(rawUrl: string): { bucket: string; key: string } | null {
  try {
    const url = new URL(rawUrl);
    const hostname = url.hostname.toLowerCase();
    if (!hostname.includes("backblazeb2.com")) return null;

    const parts = url.pathname.replace(/^\//, "").split("/");

    if (parts[0] === "file" && parts.length >= 3) {
      return { bucket: parts[1], key: parts.slice(2).join("/") };
    }

    if (parts.length >= 2) {
      return { bucket: parts[0], key: parts.slice(1).join("/") };
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * If `sourceUrl` is our chat proxy path, return the inner storage URL/key from the `url` query param.
 */
function unwrapProxyAttachmentUrl(sourceUrl: string): string {
  const trimmed = sourceUrl.trim();
  if (!trimmed.includes("/api/chat/proxy-attachment")) return trimmed;

  try {
    const absolute = trimmed.startsWith("http://") || trimmed.startsWith("https://")
      ? trimmed
      : `https://placeholder.local${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
    const u = new URL(absolute);
    const inner = u.searchParams.get("url");
    if (!inner) return trimmed;
    return decodeURIComponent(inner);
  } catch {
    return trimmed;
  }
}

/**
 * Load attachment bytes from B2 using the same rules as GET /api/chat/proxy-attachment,
 * without an HTTP round-trip (avoids 502 when the API route tries to fetch itself in prod).
 */
export async function loadAttachmentBytesFromSourceUrl(
  sourceUrl: string,
): Promise<{ buffer: Buffer; contentType: string }> {
  if (!isB2Configured()) {
    throw new Error("B2 not configured");
  }

  const resolved = unwrapProxyAttachmentUrl(sourceUrl);

  let bucket: string;
  let key: string;
  const parsed = parseB2Url(resolved);
  if (parsed) {
    bucket = parsed.bucket;
    key = parsed.key;
  } else {
    key = resolved.replace(/^\//, "");
    bucket = B2_BUCKETS.CHAT_ATTACHMENTS;
  }

  const client = getB2Client();

  let response;
  try {
    response = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
  } catch (err: unknown) {
    const name = err && typeof err === "object" && "name" in err ? (err as { name?: string }).name : "";
    if (!parsed && name === "NoSuchKey") {
      bucket = B2_BUCKETS.DRIVE_FILES;
      response = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
      );
    } else {
      throw err;
    }
  }

  if (!response.Body) {
    throw new Error("Empty response from storage");
  }

  const bytes = await response.Body.transformToByteArray();
  const contentType =
    response.ContentType?.split(";")[0]?.trim() || "application/octet-stream";

  return {
    buffer: Buffer.from(bytes),
    contentType,
  };
}
