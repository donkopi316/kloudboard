import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string; videoId: string }>;
}

function getServiceClientIfAvailable(): ReturnType<typeof createServiceClient> | null {
  try {
    if (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY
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
  return { user };
}

async function ensureVideoInProject(
  projectId: string,
  videoId: string,
  db: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createServiceClient>
) {
  const { data: video } = await db
    .from("videos")
    .select("id")
    .eq("id", videoId)
    .eq("project_id", projectId)
    .single();
  return !!video;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if ("error" in auth) return auth.error;

    const db = getServiceClientIfAvailable() ?? (await createClient());
    const videoInProject = await ensureVideoInProject(projectId, videoId, db);
    if (!videoInProject) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }
    const stage_name = typeof body.stage_name === "string" ? body.stage_name : "default";
    const is_header = body.is_header === true;

    const { data: existing } = await db
      .from("video_checklist_items")
      .select("order_index")
      .eq("video_id", videoId)
      .order("order_index", { ascending: false })
      .limit(1)
      .maybeSingle();
    const order_index = (existing?.order_index ?? -1) + 1;

    const { data: item, error } = await db
      .from("video_checklist_items")
      .insert({
        video_id: videoId,
        title,
        stage_name,
        is_header,
        order_index,
        is_completed: false,
      })
      .select("id, video_id, title, stage_name, is_header, order_index, is_completed, completed_at, completed_by, assigned_to, created_at, updated_at")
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
      console.error("Error creating checklist item:", error);
      return NextResponse.json({ error: "Failed to create checklist item" }, { status: 500 });
    }

    return NextResponse.json(item);
  } catch (e) {
    console.error("Error in POST checklist:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
