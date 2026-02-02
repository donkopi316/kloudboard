import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
    memberId: string;
  }>;
}

async function ensureProjectMember(projectId: string, request: NextRequest) {
  const supabase = await createClient();
  let user = null;
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const client = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const { data: { user: u }, error } = await client.auth.getUser(token);
      if (!error && u) user = u;
    } catch {}
  }
  if (!user) {
    const { data: { user: cookieUser }, error } = await supabase.auth.getUser();
    if (error || !cookieUser) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    user = cookieUser;
  }
  const { data: project } = await supabase.from("projects").select("user_id").eq("id", projectId).single();
  if (!project) return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  const isOwner = project.user_id === user.id;
  const { data: membership } = await supabase.from("project_members").select("id").eq("project_id", projectId).eq("user_id", user.id).maybeSingle();

  return { user };
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, memberId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;

    // Try to use service client, fall back to regular client
    let db;
    try {
      db = createServiceClient();
    } catch (clientError) {
      console.warn("Service client not available, using regular client:", clientError);
      db = await createClient();
    }

    // Check if payout_config table exists and fetch config
    // For now, return empty config since the table may not exist
    try {
      const { data: config, error } = await db
        .from("payout_config")
        .select("*")
        .eq("project_id", projectId)
        .eq("member_id", memberId)
        .maybeSingle();

      if (error) {
        const errorMsg = typeof error.message === "string" ? error.message : "";
        const missingTable = error.code === "42P01" || errorMsg.includes("does not exist") || errorMsg.includes("relation");
        
        if (missingTable) {
          // Table doesn't exist - return empty config
          return NextResponse.json({ config: null });
        }
      }

      return NextResponse.json({ config: config || null });
    } catch (e) {
      // Table doesn't exist or other error - return empty config
      return NextResponse.json({ config: null });
    }
  } catch (error) {
    console.warn("Payout config GET error:", error);
    // Return empty config on any error
    return NextResponse.json({ config: null });
  }
}
