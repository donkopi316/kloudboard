import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseAnonClient } from "@supabase/supabase-js";
import { getB2Client, isB2Configured, B2_BUCKETS } from "@/lib/b2/client";
import { GetObjectCommand } from "@aws-sdk/client-s3";

/** Cookie session or Bearer token (same pattern as other Next API routes). */
async function hasValidAuth(request: NextRequest): Promise<boolean> {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const supabase = createSupabaseAnonClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser(token);
      if (!error && user) return true;
    } catch {
      // fall through to cookie session
    }
  }
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return Boolean(session?.access_token);
}

/**
 * Extract B2 bucket and key from a full B2 URL.
 * Handles both path-style and virtual-hosted-style URLs:
 *   https://s3.us-west-004.backblazeb2.com/bucket/key
 *   https://f004.backblazeb2.com/file/bucket/key
 */
function parseB2Url(rawUrl: string): { bucket: string; key: string } | null {
  try {
    const url = new URL(rawUrl);
    const hostname = url.hostname.toLowerCase();
    if (!hostname.includes("backblazeb2.com")) return null;

    const parts = url.pathname.replace(/^\//, "").split("/");

    // /file/bucket/key... format
    if (parts[0] === "file" && parts.length >= 3) {
      return { bucket: parts[1], key: parts.slice(2).join("/") };
    }

    // /bucket/key... format (S3 path-style)
    if (parts.length >= 2) {
      return { bucket: parts[0], key: parts.slice(1).join("/") };
    }
  } catch {
    // Not a full URL — not parseable
  }
  return null;
}

/** Proxy B2 attachment directly — streams file from B2 to client. */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const url = searchParams.get("url");
    const projectId = searchParams.get("projectId");
    if (!url || !projectId) {
      return NextResponse.json(
        { error: "Missing url or projectId" },
        { status: 400 },
      );
    }

    if (!(await hasValidAuth(request))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isB2Configured()) {
      return NextResponse.json(
        { error: "B2 not configured" },
        { status: 500 },
      );
    }

    // Try parsing as a full B2 URL first
    let bucket: string;
    let key: string;
    const parsed = parseB2Url(url);
    if (parsed) {
      bucket = parsed.bucket;
      key = parsed.key;
    } else {
      // Treat as a storage key — try known buckets
      key = url.replace(/^\//, "");
      // Try chat attachments first, then drive files
      bucket = B2_BUCKETS.CHAT_ATTACHMENTS;
    }

    const client = getB2Client();

    // Try the primary bucket, fall back to drive files if not found
    let response;
    try {
      response = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
      );
    } catch (err: any) {
      if (!parsed && err?.name === "NoSuchKey") {
        // Storage key might be in drive files bucket
        bucket = B2_BUCKETS.DRIVE_FILES;
        response = await client.send(
          new GetObjectCommand({ Bucket: bucket, Key: key }),
        );
      } else {
        throw err;
      }
    }

    if (!response.Body) {
      return NextResponse.json({ error: "Empty response from storage" }, { status: 502 });
    }

    const bytes = await response.Body.transformToByteArray();
    const contentType = response.ContentType || "application/octet-stream";

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(bytes.length),
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    console.error("[proxy-attachment]", error);
    return NextResponse.json(
      { error: "Proxy failed" },
      { status: 500 },
    );
  }
}
