import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getB2Client, isB2Configured, B2_BUCKETS } from "@/lib/b2/client";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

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
    // invalid URL
  }
  return null;
}

/** Proxy B2 attachment directly using S3 signed URL — no backend needed. */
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

    // Auth check
    const supabase = await createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Parse bucket/key from the B2 URL
    const parsed = parseB2Url(url);
    if (!parsed) {
      return NextResponse.json(
        { error: "Invalid B2 URL" },
        { status: 400 },
      );
    }

    if (!isB2Configured()) {
      return NextResponse.json(
        { error: "B2 not configured" },
        { status: 500 },
      );
    }

    // Generate a signed URL and redirect (avoids buffering the entire file)
    const client = getB2Client();
    const command = new GetObjectCommand({
      Bucket: parsed.bucket,
      Key: parsed.key,
    });
    const signedUrl = await getSignedUrl(client, command, { expiresIn: 3600 });

    return NextResponse.redirect(signedUrl, 302);
  } catch (error) {
    console.error("[proxy-attachment]", error);
    return NextResponse.json(
      { error: "Proxy failed" },
      { status: 500 },
    );
  }
}
