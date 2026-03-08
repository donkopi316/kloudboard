import { createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, verifyProjectAccess } from "@/lib/api/auth";

interface RouteContext {
  params: Promise<{
    projectId: string;
    stageId: string;
  }>;
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId, stageId } = await context.params;

    const user = await getAuthUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await verifyProjectAccess(projectId, user.id);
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
      .maybeSingle();

    if (updateError) {
      console.error("Error updating stage:", updateError);
      return NextResponse.json(
        { error: "Failed to update stage" },
        { status: 500 }
      );
    }

    if (!stage) {
      return NextResponse.json({ error: "Stage not found" }, { status: 404 });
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

    const user = await getAuthUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await verifyProjectAccess(projectId, user.id);
    if (access.error) return access.error;

    const serviceClient = createServiceClient();
    const { error: deleteError } = await serviceClient
      .from("kanban_stages")
      .delete()
      .eq("id", stageId);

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
