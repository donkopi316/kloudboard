import { NextRequest, NextResponse } from "next/server";
import { getB2Client, isB2Configured, B2_BUCKETS } from "@/lib/b2/client";
import { GetObjectCommand } from "@aws-sdk/client-s3";

/**
 * Extract B2 bucket and key from a full B2 URL.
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
    // Not a full URL
  }
  return null;
}

/** Stream review voice audio for guest share links directly from B2. */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const url = searchParams.get("url");
    const projectId = searchParams.get("projectId");
    const fileId = searchParams.get("fileId");
    const shareToken = searchParams.get("shareToken");
    if (!url || !projectId || !fileId || !shareToken) {
      return NextResponse.json(
        { error: "Missing url, projectId, fileId, or shareToken" },
        { status: 400 },
      );
    }

    if (!isB2Configured()) {
      return NextResponse.json(
        { error: "B2 not configured" },
        { status: 500 },
      );
    }

    let bucket: string;
    let key: string;
    const parsed = parseB2Url(url);
    if (parsed) {
      bucket = parsed.bucket;
      key = parsed.key;
    } else {
      key = url.replace(/^\//, "");
      bucket = B2_BUCKETS.CHAT_ATTACHMENTS;
    }

    const client = getB2Client();

    let response;
    try {
      response = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
      );
    } catch (err: any) {
      if (!parsed && err?.name === "NoSuchKey") {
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
    const contentType = response.ContentType || "audio/webm";

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (error) {
    console.error("[guest-voice-proxy]", error);
    return NextResponse.json({ error: "Proxy failed" }, { status: 500 });
  }
}
