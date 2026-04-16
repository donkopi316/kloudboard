import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string; videoId: string; itemId: string }>;
}

function getServiceClientIfAvailable(): ReturnType<typeof createServiceClient> | null {
  try {
    if (
      process.env.SUPABASE_SERVICE_ROLE_KEY
    )
      return createServiceClient();
  } catch {
    // ignore
  }
  return null;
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

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId, itemId } = await context.params;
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

    const body = await request.json().catch(() => ({}));
    const updatePayload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.is_completed !== undefined) {
      updatePayload.is_completed = !!body.is_completed;
    }
    if (Object.keys(updatePayload).length <= 1) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    const { data: item, error } = await db
      .from("video_checklist_items")
      .update(updatePayload)
      .eq("id", itemId)
      .eq("video_id", videoId)
      .select("id, video_id, title, stage_name, is_header, order_index, is_completed, created_at, updated_at")
      .single();

    if (error) {
      const missingTable =
        error.code === "42P01" ||
        (typeof error.message === "string" && (error.message.includes("does not exist") || error.message.includes("relation")));
      if (missingTable) {
        return NextResponse.json(
          { error: "Checklist table not found. Run create_video_checklist_items migration." },
          { status: 503 }
        );
      }
      console.error("Error updating checklist item:", error);
      return NextResponse.json({ error: "Failed to update checklist item" }, { status: 500 });
    }
    if (!item) {
      return NextResponse.json({ error: "Checklist item not found" }, { status: 404 });
    }

    return NextResponse.json(item);
  } catch (e) {
    console.error("Error in PATCH checklist item:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId, itemId } = await context.params;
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

    const { error } = await db
      .from("video_checklist_items")
      .delete()
      .eq("id", itemId)
      .eq("video_id", videoId);

    if (error) {
      const missingTable =
        error.code === "42P01" ||
        (typeof error.message === "string" && (error.message.includes("does not exist") || error.message.includes("relation")));
      if (missingTable) {
        return NextResponse.json(
          { error: "Checklist table not found. Run create_video_checklist_items migration." },
          { status: 503 }
        );
      }
      console.error("Error deleting checklist item:", error);
      return NextResponse.json({ error: "Failed to delete checklist item" }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Error in DELETE checklist item:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
