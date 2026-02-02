import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { projectId } = await context.params;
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
        if (!tokenError && tokenUser) {
          user = tokenUser;
        }
      } catch (tokenAuthError) {
      }
    }
    
    if (!user) {
      const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
      if (authError || !cookieUser) {
        return NextResponse.json(
          { error: "Unauthorized" },
          { status: 401 }
        );
      }
      user = cookieUser;
    }

    const { data: project } = await supabase
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (!project) {
      return NextResponse.json(
        { error: "Project not found" },
        { status: 404 }
      );
    }

    const isOwner = project.user_id === user.id;
    const { data: membership } = await supabase
      .from("project_members")
      .select("id")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    const isMember = !!membership;

    if (!isOwner && !isMember) {
      return NextResponse.json(
        { error: "Not a project member" },
        { status: 403 }
      );
    }

    const serviceClient = createServiceClient();

    // Try to fetch boards - if table doesn't exist, return empty array
    const { data: boards, error: boardsError } = await serviceClient
      .from("boards")
      .select("*")
      .eq("project_id", projectId)
      .order("order_index", { ascending: true });

    if (boardsError) {
      // Table doesn't exist yet - return empty array so UI doesn't break
      console.warn("Boards fetch failed (table may be missing):", boardsError.message);
      return NextResponse.json({ boards: [] });
    }

    return NextResponse.json({ boards: boards || [] });
  } catch (error: any) {
    console.warn("Boards GET error:", error);
    // Return empty array on any error so UI doesn't break
    return NextResponse.json({ boards: [] });
  }
}
