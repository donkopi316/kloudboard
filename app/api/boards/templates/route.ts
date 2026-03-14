import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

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
    const {
      data: { user: cookieUser },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !cookieUser) return null;
    user = cookieUser;
  }
  return user;
}

/**
 * GET /api/boards/templates
 * Returns board templates for the currently selected project (My Templates list).
 * Templates are stored in the video_templates table.
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const user = await getAuthUser(request, supabase);

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Use the selected project from cookie when present.
    // Older templates may have a NULL project_id; we still want the creator
    // to see them in \"My Templates\" for the current project.
    const projectId = request.cookies.get("selectedProjectId")?.value ?? null;

    const serviceClient = createServiceClient();

    let query = serviceClient
      .from("video_templates")
      .select(
        "id, name, description, project_id, created_by, visibility, use_count, created_at, updated_at"
      )
      .order("created_at", { ascending: false });

    if (projectId) {
      // Show templates that belong to the current project, plus any legacy
      // templates with no project_id that were created by this user.
      query = query.or(
        `project_id.eq.${projectId},and(project_id.is.null,created_by.eq.${user.id})`,
      );
    } else {
      // No project selected: fall back to templates created by the user.
      query = query.eq("created_by", user.id);
    }

    const { data: rows, error } = await query;

    if (error) {
      console.error("Board templates list error:", error);
      return NextResponse.json({ error: "Failed to fetch templates" }, { status: 500 });
    }

    const list = rows || [];

    // Enrich with creator display info
    const creatorIds = [
      ...new Set(
        list
          .map((t: Record<string, unknown>) => t.created_by)
          .filter(Boolean)
          .map(String)
      ),
    ];

    let creatorMap = new Map<
      string,
      { full_name?: string | null; avatar_url?: string | null }
    >();

    if (creatorIds.length > 0) {
      const { data: users } = await serviceClient
        .from("users")
        .select("id, full_name, avatar_url")
        .in("id", creatorIds);

      creatorMap = new Map(
        (users || []).map(
          (u: { id: string; full_name?: string | null; avatar_url?: string | null }) => [
            u.id,
            u,
          ]
        )
      );
    }

    const templates = list
      .map((t: any) => {
        const vis = (t.visibility as string | null)?.toLowerCase() ?? "private";

        // Private templates should only be visible to their creator
        if (vis === "private" && t.created_by !== user.id) {
          return null;
        }

        const creator = t.created_by ? creatorMap.get(String(t.created_by)) : undefined;
        return {
          id: t.id,
          name: t.name,
          description: t.description ?? undefined,
          visibility: vis,
          creator_name: creator?.full_name ?? undefined,
          creator_avatar_url: creator?.avatar_url ?? undefined,
          created_by: t.created_by ?? undefined,
          use_count: typeof t.use_count === "number" ? t.use_count : 0,
          stage_count: 0,
          card_count: 0,
          created_at: t.created_at,
          updated_at: t.updated_at,
        };
      })
      .filter(Boolean);

    return NextResponse.json({ templates });
  } catch (err: unknown) {
    console.error("Board templates list error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

