import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";

interface RouteContext {
  params: Promise<{ templateId: string }>;
}

async function getAuthUser(
  request: NextRequest,
  supabase: Awaited<ReturnType<typeof createClient>>
) {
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
      const {
        data: { user: tokenUser },
        error: tokenError,
      } = await supabaseClient.auth.getUser(token);
      if (!tokenError && tokenUser) user = tokenUser;
    } catch {
      // ignore
    }
  }

  if (!user) {
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) return null;
    user = cookieUser;
  }
  return user;
}

/**
 * POST /api/boards/templates/:templateId/use
 * Create a new board from a template. Body: { project_id, name }.
 * Returns { board: { id, name, project_id } }.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { templateId } = await context.params;
    const supabase = await createClient();

    const user = await getAuthUser(request, supabase);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const projectId = body.project_id;
    const name = typeof body.name === "string" ? body.name.trim() : "";

    if (!projectId || !name) {
      return NextResponse.json(
        { error: "project_id and name are required" },
        { status: 400 }
      );
    }

    const accessResult = await ensureProjectAccess(projectId, user.id);
    if ("error" in accessResult) return accessResult.error;

    const serviceClient = createServiceClient();

    const { data: template, error: templateError } = await serviceClient
      .from("video_templates")
      .select("id, project_id, created_by, visibility")
      .eq("id", templateId)
      .maybeSingle();

    if (templateError || !template) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    const vis = (template.visibility ?? "private").toLowerCase();
    if (vis === "private" && template.created_by !== user.id) {
      return NextResponse.json(
        { error: "You do not have permission to use this template" },
        { status: 403 }
      );
    }

    const { data: maxOrder } = await serviceClient
      .from("boards")
      .select("order_index")
      .eq("project_id", projectId)
      .order("order_index", { ascending: false })
      .limit(1)
      .maybeSingle();

    const order_index = (maxOrder?.order_index ?? -1) + 1;

    const { data: board, error: insertError } = await serviceClient
      .from("boards")
      .insert({
        project_id: projectId,
        name,
        order_index,
      })
      .select("id, name, project_id")
      .single();

    if (insertError) {
      console.error("Use template create board error:", insertError);
      return NextResponse.json(
        { error: insertError.message || "Failed to create board" },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { board: { id: board.id, name: board.name, project_id: board.project_id } },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("Use template error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
