import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { type B2Bucket, deleteFromB2 } from "@/lib/b2/client";

interface RouteContext {
  params: Promise<{ projectId: string; videoId: string; attachmentId: string }>;
}

async function ensureProjectMember(projectId: string, request: NextRequest) {
  const supabase = await createClient();
  let user: { id: string } | null = null;
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const client = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const { data: { user: u }, error } = await client.auth.getUser(token);
      if (!error && u) user = u;
    } catch {}
  }
  if (!user) {
    const { data: { user: cookieUser }, error } = await supabase.auth.getUser();
    if (error || !cookieUser) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    user = cookieUser;
  }
  const { data: project } = await supabase.from("projects").select("user_id").eq("id", projectId).single();
  if (!project) return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  const isOwner = project.user_id === user.id;
  const { data: membership } = await supabase.from("project_members").select("id").eq("project_id", projectId).eq("user_id", user.id).maybeSingle();
  if (!isOwner && !membership) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return {};
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId, attachmentId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if ("error" in auth) return auth.error;

    const serviceClient = createServiceClient();
    const { data: video } = await serviceClient
      .from("videos")
      .select("id")
      .eq("id", videoId)
      .eq("project_id", projectId)
      .single();
    if (!video) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const { data: attachment, error: fetchError } = await serviceClient
      .from("video_attachments")
      .select("id, storage_bucket, storage_key")
      .eq("id", attachmentId)
      .eq("video_id", videoId)
      .single();

    if (fetchError || !attachment) {
      return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
    }

    try {
      await deleteFromB2(attachment.storage_bucket as B2Bucket, attachment.storage_key);
    } catch (e) {
      console.warn("Error deleting file from B2 (continuing with DB delete):", e);
    }

    const { error: deleteError } = await serviceClient
      .from("video_attachments")
      .delete()
      .eq("id", attachmentId)
      .eq("video_id", videoId);

    if (deleteError) {
      console.error("Error deleting video attachment:", deleteError);
      return NextResponse.json({ error: "Failed to delete attachment" }, { status: 500 });
    }

    return new NextResponse(null, { status: 204 });
  } catch (e) {
    console.error("Error in DELETE video attachment:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
