import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";

interface RouteContext {
  params: Promise<{ projectId: string; boardId: string }>;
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
 * POST /api/projects/:projectId/boards/:boardId/save-as-template
 * Save the board as a template. Body: name, description?, visibility?, template_id? (for update), excluded_member_ids?.
 * Returns { template: { id, name, description?, share_url?, ... } }.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, boardId } = await context.params;
    const supabase = await createClient();

    const user = await getAuthUser(request, supabase);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accessResult = await ensureProjectAccess(projectId, user.id);
    if ("error" in accessResult) return accessResult.error;

    const serviceClient = createServiceClient();

    const { data: board, error: boardError } = await serviceClient
      .from("boards")
      .select("id, name, description")
      .eq("id", boardId)
      .eq("project_id", projectId)
      .maybeSingle();

    if (boardError || !board) {
      return NextResponse.json({ error: "Board not found" }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : board.name;
    const description =
      typeof body.description === "string" ? body.description.trim() || undefined : undefined;
    const visibility =
      typeof body.visibility === "string" && ["private", "workspace", "shared", "marketplace"].includes(body.visibility)
        ? body.visibility
        : "private";

    if (!name) {
      return NextResponse.json(
        { error: "Template name is required" },
        { status: 400 }
      );
    }

    // Board templates persistence uses video_templates; store visibility so it displays correctly in My Templates.
    const { data: template, error: insertError } = await serviceClient
      .from("video_templates")
      .insert({
        project_id: projectId,
        name,
        description: description ?? null,
        created_by: user.id,
        visibility,
      })
      .select("id, name, description, visibility, created_at, updated_at")
      .single();

    if (insertError) {
      console.error("Save-as-template insert error:", insertError);
      return NextResponse.json(
        { error: insertError.message || "Failed to save template" },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        template: {
          id: template.id,
          name: template.name,
          description: template.description ?? undefined,
          visibility: template.visibility ?? "private",
          share_url: null,
          created_at: template.created_at,
          updated_at: template.updated_at,
        },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("Save-as-template error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
