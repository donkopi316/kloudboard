import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { type B2Bucket, getSignedDownloadUrl, getPublicUrl } from "@/lib/b2/client";

/** Supabase Storage bucket used when B2 is not configured (matches attachments/route.ts). */
const SUPABASE_VIDEO_ATTACHMENTS_BUCKET = "video-attachments";

interface RouteContext {
  params: Promise<{ projectId: string; videoId: string; attachmentId: string }>;
}

function getServiceClientIfAvailable(): ReturnType<typeof createServiceClient> | null {
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY)
      return createServiceClient();
  } catch {
    // ignore
  }
  return null;
}

type AuthResult = { error: NextResponse } | { user: { id: string } };

async function ensureProjectMember(projectId: string, request: NextRequest): Promise<AuthResult> {
  const supabase = await createClient();
  let user: { id: string } | null = null;
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const client = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const {
        data: { user: u },
        error,
      } = await client.auth.getUser(token);
      if (!error && u) user = u;
    } catch {
      /* ignore */
    }
  }
  if (!user) {
    const {
      data: { user: cookieUser },
      error,
    } = await supabase.auth.getUser();
    if (error || !cookieUser) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    user = cookieUser;
  }
  const { data: project } = await supabase.from("projects").select("user_id").eq("id", projectId).single();
  if (!project) return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  const isOwner = project.user_id === user.id;
  const { data: membership } = await supabase
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!isOwner && !membership) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { user };
}

/**
 * Returns a time-limited direct download URL for the attachment (B2 signed URL or Supabase signed URL),
 * matching Drive's GET /drive/files/:id?url=1 behavior so the browser can stream from storage
 * instead of chaining Range requests through Next → Nest.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId, attachmentId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if ("error" in auth) return auth.error;

    const db = getServiceClientIfAvailable() ?? (await createClient());

    const { data: video } = await db
      .from("videos")
      .select("id")
      .eq("id", videoId)
      .eq("project_id", projectId)
      .single();
    if (!video) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const { data: row, error } = await db
      .from("video_attachments")
      .select("id, storage_bucket, storage_key")
      .eq("id", attachmentId)
      .eq("video_id", videoId)
      .maybeSingle();

    if (error || !row?.storage_bucket || !row?.storage_key) {
      return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
    }

    const SIGNED_URL_EXPIRY = 3600;
    let url: string;

    if (row.storage_bucket === SUPABASE_VIDEO_ATTACHMENTS_BUCKET) {
      const { data: signed } = await db.storage
        .from(SUPABASE_VIDEO_ATTACHMENTS_BUCKET)
        .createSignedUrl(row.storage_key, SIGNED_URL_EXPIRY);
      if (!signed?.signedUrl) {
        return NextResponse.json({ error: "Could not sign URL" }, { status: 503 });
      }
      url = signed.signedUrl;
    } else {
      try {
        url = await getSignedDownloadUrl(row.storage_bucket as B2Bucket, row.storage_key, SIGNED_URL_EXPIRY);
      } catch (e) {
        console.warn("[attachment file-url] getSignedDownloadUrl failed, falling back to public URL:", e);
        try {
          url = getPublicUrl(row.storage_bucket as B2Bucket, row.storage_key);
        } catch {
          return NextResponse.json({ error: "Could not resolve download URL" }, { status: 503 });
        }
      }
    }

    return NextResponse.json({ url });
  } catch (e) {
    console.error("[attachment file-url] Error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
