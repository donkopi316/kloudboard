import { createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { ensureProjectAccess, hasBoardPermission } from "@/lib/api-project-permissions";

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

async function getAuthUser(request: NextRequest) {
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
    const supabase = createServiceClient();
    const {
      data: { user: cookieUser },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !cookieUser) {
      return null;
    }
    user = cookieUser;
  }
  return user;
}

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId } = await context.params;
    console.log("[Stages API][GET] projectId:", projectId);
    const user = await getAuthUser(request);
    console.log("[Stages API][GET] auth user id:", user?.id ?? null);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accessResult = await ensureProjectAccess(projectId, user.id); 586628
    if ("error" in accessResult) return accessResult.error;

    const serviceClient = createServiceClient();
    const boardId = request.nextUrl.searchParams.get("board_id");
    console.log("[Stages API][GET] boardId:", boardId);

    let stages: any[] | null = null;
    let stagesError: any = null;

    if (boardId) {
      // Strict board scoping: only return stages that belong to this board.
      const result = await serviceClient
        .from("kanban_stages")
        .select("id, project_id, board_id, name, color, order_index, created_at, updated_at")
        .eq("project_id", projectId)
        .eq("board_id", boardId)
        .order("order_index", { ascending: true });
      console.log("[Stages API][GET] scoped stages result:", {
        count: result.data?.length ?? 0,
        stages: result.data,
        error: result.error,
      });
      if (result.error && result.error.message?.includes("board_id")) {
        // board_id column doesn't exist yet — fall back to unscoped stages
        const fallback = await serviceClient
          .from("kanban_stages")
          .select("id, project_id, name, color, order_index, created_at, updated_at")
          .eq("project_id", projectId)
          .order("order_index", { ascending: true });
        stages = fallback.data;
        stagesError = fallback.error;
      } else {
        stages = result.data;
        stagesError = result.error;
      }
    } else {
      const result = await serviceClient
        .from("kanban_stages")
        .select("id, project_id, board_id, name, color, order_index, created_at, updated_at")
        .eq("project_id", projectId)
        .order("order_index", { ascending: true });
      stages = result.data;
      stagesError = result.error;
    }

    if (stagesError) {
      console.error("[Stages API][GET] Error fetching stages:", stagesError);
      return NextResponse.json(
        { error: "Failed to fetch stages" },
        { status: 500 }
      );
    }

    console.log("[Stages API][GET] returning stages:", stages ?? []);
    return NextResponse.json({ stages: stages || [] }, { status: 200 });
  } catch (error: any) {
    if (error?.code === 'UND_ERR_CONNECT_TIMEOUT' ||
      error?.cause?.code === 'UND_ERR_CONNECT_TIMEOUT' ||
      error?.message?.includes('timeout') ||
      error?.message?.includes('fetch failed')) {
      console.error("[Stages GET] Supabase connection timeout:", error.message);
      return NextResponse.json({ error: "Authentication service unavailable" }, { status: 503 });
    }

    console.error("Error in get stages API:", error);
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
    const user = await getAuthUser(request);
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
    const name = typeof body.name === "string" ? body.name.trim() : null;
    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const color = typeof body.color === "string" ? body.color : "#6366f1";
    const boardId =
      typeof body.board_id === "string" && body.board_id.trim().length > 0
        ? body.board_id.trim()
        : null;

    const serviceClient = createServiceClient();

    // Compute next order_index scoped to project + board (when boardId is set)
    let existingQuery = serviceClient
      .from("kanban_stages")
      .select("order_index")
      .eq("project_id", projectId);

    if (boardId) {
      existingQuery = existingQuery.eq("board_id", boardId);
    }

    const { data: existingStages } = await existingQuery
      .order("order_index", { ascending: false })
      .limit(1);

    const nextOrderIndex =
      existingStages && existingStages.length > 0
        ? (existingStages[0].order_index ?? 0) + 1
        : 1;

    const insertPayload: Record<string, unknown> = {
      project_id: projectId,
      name,
      color,
      order_index: nextOrderIndex,
    };

    if (boardId) {
      insertPayload.board_id = boardId;
    }

    const { data: stage, error: insertError } = await serviceClient
      .from("kanban_stages")
      .insert(insertPayload)
      .select()
      .single();

    if (insertError) {
      console.error("Error creating stage:", insertError);
      return NextResponse.json(
        { error: "Failed to create stage" },
        { status: 500 }
      );
    }

    return NextResponse.json({ stage }, { status: 201 });
  } catch (error: unknown) {
    if (
      (error as any)?.code === "UND_ERR_CONNECT_TIMEOUT" ||
      (error as any)?.cause?.code === "UND_ERR_CONNECT_TIMEOUT" ||
      (error as any)?.message?.includes("timeout") ||
      (error as any)?.message?.includes("fetch failed")
    ) {
      console.error("[Stages POST] Supabase connection timeout:", (error as Error).message);
      return NextResponse.json(
        { error: "Authentication service unavailable" },
        { status: 503 }
      );
    }
    console.error("Error in POST stages API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
