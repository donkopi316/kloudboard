import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { ensureProjectAccess, hasBoardPermission } from "@/lib/api-project-permissions";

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

    const accessResult = await ensureProjectAccess(projectId, user.id);
    if ("error" in accessResult) return accessResult.error;
    if (!hasBoardPermission(accessResult.ok, "board_manage_stages")) {
      return NextResponse.json(
        { error: "You do not have permission to manage board stages" },
        { status: 403 }
      );
    }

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

    const renaming =
      typeof updates.name === "string" && updates.name.trim().length > 0;

    let prior: { name: string; board_id: string | null } | null = null;
    if (renaming) {
      const { data: existing } = await serviceClient
        .from("kanban_stages")
        .select("name, board_id")
        .eq("id", stageId)
        .eq("project_id", projectId)
        .maybeSingle();
      if (existing) {
        prior = {
          name: existing.name,
          board_id: existing.board_id ?? null,
        };
      }
    }

    const { data: rows, error: updateError } = await serviceClient
      .from("kanban_stages")
      .update(updates)
      .eq("id", stageId)
      .eq("project_id", projectId)
      .select();

    if (updateError) {
      console.error("Error updating stage:", updateError);
      return NextResponse.json(
        { error: "Failed to update stage" },
        { status: 500 }
      );
    }

    if (!rows?.length) {
      return NextResponse.json(
        { error: "Stage not found or not in this project" },
        { status: 404 }
      );
    }

    const updated = rows[0];
    // Cards tied by `kanban_stage_id` get the new display name in `status`.
    if (
      prior &&
      typeof updated?.name === "string" &&
      updated.name !== prior.name
    ) {
      const { error: videoErr } = await serviceClient
        .from("videos")
        .update({ status: updated.name })
        .eq("project_id", projectId)
        .eq("kanban_stage_id", stageId);
      if (videoErr) {
        console.error("[Stage PATCH] video status migration failed:", videoErr);
      }
    }

    return NextResponse.json({ stage: updated }, { status: 200 });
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

    const accessResult = await ensureProjectAccess(projectId, user.id);
    if ("error" in accessResult) return accessResult.error;
    if (!hasBoardPermission(accessResult.ok, "board_manage_stages")) {
      return NextResponse.json(
        { error: "You do not have permission to manage board stages" },
        { status: 403 }
      );
    }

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
