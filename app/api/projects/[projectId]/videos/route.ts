import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

async function ensureAuthAndProjectAccess(
  request: NextRequest,
  projectId: string
): Promise<{ error: NextResponse } | null> {
  const supabase = await createClient();
  let user = null;
  const authHeader = request.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const supabaseClient = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const { data: { user: tokenUser }, error: tokenError } = await supabaseClient.auth.getUser(token);
      if (!tokenError && tokenUser) user = tokenUser;
    } catch {
      /* ignore */
    }
  }

  if (!user) {
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) {
      return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    }
    user = cookieUser;
  }

  const { data: project } = await supabase
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();

  if (!project) {
    return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  }

  const isOwner = project.user_id === user.id;
  const { data: membership } = await supabase
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!isOwner && !membership) {
    return { error: NextResponse.json({ error: "Not a project member" }, { status: 403 }) };
  }

  return null;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const access = await ensureAuthAndProjectAccess(request, projectId);
    if (access?.error) return access.error;

    const serviceClient = createServiceClient();
    const { data: videos, error } = await serviceClient
      .from("videos")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching videos:", error);
      return NextResponse.json(
        { error: error.message || "Failed to fetch videos" },
        { status: 500 }
      );
    }

    return NextResponse.json({ videos: videos || [] });
  } catch (err) {
    console.error("GET videos error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId } = await context.params;
    const access = await ensureAuthAndProjectAccess(request, projectId);
    if (access?.error) return access.error;

    const body = await request.json().catch(() => ({}));
    const title = body.title?.trim();
    const description = body.description?.trim() || null;
    let status = body.status?.trim() || null;
    const template_id = body.template_id || null;
    const due_date = body.due_date || null;

    if (!title) {
      return NextResponse.json(
        { error: "Title is required" },
        { status: 400 }
      );
    }

    const serviceClient = createServiceClient();

    if (!status) {
      const { data: stages } = await serviceClient
        .from("kanban_stages")
        .select("name")
        .eq("project_id", projectId)
        .order("order_index", { ascending: true })
        .limit(1);
      status = stages?.[0]?.name || null;
    }

    const insertPayload: Record<string, unknown> = {
      project_id: projectId,
      title,
      description,
      status: status || "add",
    };
    if (template_id) insertPayload.template_id = template_id;
    if (due_date) insertPayload.due_date = due_date;

    const { data: video, error: insertError } = await serviceClient
      .from("videos")
      .insert(insertPayload)
      .select()
      .single();

    if (insertError) {
      console.error("Error creating video:", insertError);
      return NextResponse.json(
        { error: insertError.message || "Failed to create video" },
        { status: 500 }
      );
    }

    return NextResponse.json({ video }, { status: 201 });
  } catch (error: unknown) {
    console.error("Error in POST videos API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
