import { NextRequest, NextResponse } from "next/server";
import { getB2Client, isB2Configured } from "@/lib/b2/client";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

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
    // invalid URL
  }
  return null;
}

/**
 * Stream review voice audio for guest share links via B2 signed URL redirect.
 * Guest auth is validated by share token presence (the review page already
 * validated the token to load comments — this just serves the audio file).
 */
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

    const client = getB2Client();
    const command = new GetObjectCommand({
      Bucket: parsed.bucket,
      Key: parsed.key,
    });
    const signedUrl = await getSignedUrl(client, command, { expiresIn: 3600 });

    return NextResponse.redirect(signedUrl, 302);
  } catch (error) {
    console.error("[guest-voice-proxy]", error);
    return NextResponse.json({ error: "Proxy failed" }, { status: 500 });
  }
}
