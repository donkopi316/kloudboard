import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string; stageId: string }>;
}

async function requireProjectMember(
  request: NextRequest,
  context: RouteContext
): Promise<{ projectId: string; stageId: string; user: { id: string } } | NextResponse> {
  const { projectId, stageId } = await context.params;
  const supabase = await createClient();

  let user: { id: string } | null = null;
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
    } catch (_) {}
  }

  if (!user) {
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    user = cookieUser;
  }

  const { data: project } = await supabase
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const isOwner = project.user_id === user.id;
  const { data: membership } = await supabase
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!isOwner && !membership) {
    return NextResponse.json({ error: "Not a project member" }, { status: 403 });
  }

  return { projectId, stageId, user };
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const authResult = await requireProjectMember(request, context);
    if (authResult instanceof NextResponse) return authResult;
    const { projectId, stageId } = authResult;

    const serviceClient = createServiceClient();

    const { data: stage, error: fetchError } = await serviceClient
      .from("kanban_stages")
      .select("*")
      .eq("id", stageId)
      .eq("project_id", projectId)
      .single();

    if (fetchError || !stage) {
      return NextResponse.json(
        { error: "Column not found" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const updates: { name?: string; color?: string; order_index?: number } = {};

    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (typeof body.color === "string" && body.color.trim()) {
      updates.color = body.color.trim();
    }
    if (typeof body.order_index === "number" && body.order_index >= 0) {
      updates.order_index = body.order_index;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "No valid fields to update" },
        { status: 400 }
      );
    }

    const { data: updated, error: updateError } = await serviceClient
      .from("kanban_stages")
      .update(updates)
      .eq("id", stageId)
      .eq("project_id", projectId)
      .select()
      .single();

    if (updateError) {
      console.error("Error updating stage:", updateError);
      return NextResponse.json(
        { error: "Failed to update column" },
        { status: 500 }
      );
    }

    return NextResponse.json({ stage: updated }, { status: 200 });
  } catch (error: any) {
    console.error("Error in PATCH stages/[stageId] API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const authResult = await requireProjectMember(request, context);
    if (authResult instanceof NextResponse) return authResult;
    const { projectId, stageId } = authResult;

    const serviceClient = createServiceClient();

    const { data: stage, error: fetchError } = await serviceClient
      .from("kanban_stages")
      .select("id, name")
      .eq("id", stageId)
      .eq("project_id", projectId)
      .single();

    if (fetchError || !stage) {
      return NextResponse.json(
        { error: "Column not found" },
        { status: 404 }
      );
    }

    // If videos reference this stage by status (stage name), move them to another stage
    const { data: otherStages } = await serviceClient
      .from("kanban_stages")
      .select("name")
      .eq("project_id", projectId)
      .neq("id", stageId)
      .order("order_index", { ascending: true })
      .limit(1);

    const fallbackStageName = otherStages?.[0]?.name ?? null;
    if (fallbackStageName) {
      const { error: updateVideosError } = await serviceClient
        .from("videos")
        .update({ status: fallbackStageName })
        .eq("project_id", projectId)
        .eq("status", stage.name);

      if (updateVideosError) {
        console.error("Error moving videos from stage:", updateVideosError);
        // Continue with delete; FK may not exist or schema may differ
      }
    }

    const { error: deleteError } = await serviceClient
      .from("kanban_stages")
      .delete()
      .eq("id", stageId)
      .eq("project_id", projectId);

    if (deleteError) {
      console.error("Error deleting stage:", deleteError);
      const message =
        deleteError.code === "23503"
          ? "Cannot delete column while it has videos. Move or remove them first."
          : "Failed to delete column";
      return NextResponse.json(
        { error: message },
        { status: 500 }
      );
    }

    return new NextResponse(null, { status: 204 });
  } catch (error: any) {
    console.error("Error in DELETE stages/[stageId] API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
