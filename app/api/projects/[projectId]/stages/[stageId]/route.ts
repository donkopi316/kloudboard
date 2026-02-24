import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
    stageId: string;
  }>;
}

async function getAuthUser(request: NextRequest, supabase: Awaited<ReturnType<typeof createClient>>) {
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
      if (!tokenError && tokenUser) {
        user = tokenUser;
      }
    } catch {
      // ignore
    }
  }

  if (!user) {
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) {
      return null;
    }
    user = cookieUser;
  }
  return user;
}

async function verifyProjectAccess(
  supabase: Awaited<ReturnType<typeof createClient>>,
  projectId: string,
  userId: string
) {
  const { data: project } = await supabase
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();

  if (!project) {
    return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  }

  const isOwner =
    !!project.user_id &&
    !!userId &&
    String(project.user_id).toLowerCase().trim() === String(userId).toLowerCase().trim();
  const { data: membership } = await supabase
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();

  const isMember = !!membership;

  if (!isOwner && !isMember) {
    return { error: NextResponse.json({ error: "Not a project member" }, { status: 403 }) };
  }
  return { error: null };
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId, stageId } = await context.params;
    const supabase = await createClient();

    const user = await getAuthUser(request, supabase);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await verifyProjectAccess(supabase, projectId, user.id);
    if (access.error) return access.error;

    const body = await request.json().catch(() => ({}));
    const updates: Record<string, any> = {};

    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (typeof body.order_index === "number") {
      updates.order_index = body.order_index;
    }
    if (typeof body.color === "string") {
      updates.color = body.color;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    const serviceClient = createServiceClient();
    const { data: stage, error: updateError } = await serviceClient
      .from("kanban_stages")
      .update(updates)
      .eq("id", stageId)
      .eq("project_id", projectId)
      .select()
      .single();

    if (updateError) {
      console.error("Error updating stage:", updateError);
      return NextResponse.json(
        { error: "Failed to update stage" },
        { status: 500 }
      );
    }

    return NextResponse.json({ stage }, { status: 200 });
  } catch (error: any) {
    if (error?.code === "UND_ERR_CONNECT_TIMEOUT" ||
        error?.cause?.code === "UND_ERR_CONNECT_TIMEOUT" ||
        error?.message?.includes("timeout") ||
        error?.message?.includes("fetch failed")) {
      console.error("[Stage PATCH] Supabase connection timeout:", error.message);
      return NextResponse.json({ error: "Authentication service unavailable" }, { status: 503 });
    }
    console.error("Error in PATCH stage API:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId, stageId } = await context.params;
    const supabase = await createClient();

    const user = await getAuthUser(request, supabase);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await verifyProjectAccess(supabase, projectId, user.id);
    if (access.error) return access.error;

    const serviceClient = createServiceClient();
    const { error: deleteError } = await serviceClient
      .from("kanban_stages")
      .delete()
      .eq("id", stageId)
      .eq("project_id", projectId);

    if (deleteError) {
      console.error("Error deleting stage:", deleteError);
      return NextResponse.json(
        { error: "Failed to delete stage" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: any) {
    if (error?.code === "UND_ERR_CONNECT_TIMEOUT" ||
        error?.cause?.code === "UND_ERR_CONNECT_TIMEOUT" ||
        error?.message?.includes("timeout") ||
        error?.message?.includes("fetch failed")) {
      console.error("[Stage DELETE] Supabase connection timeout:", error.message);
      return NextResponse.json({ error: "Authentication service unavailable" }, { status: 503 });
    }
    console.error("Error in DELETE stage API:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
