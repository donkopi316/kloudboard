import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string }>;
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
    } catch { }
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
  if (!isOwner && !membership) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { supabase, user };
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;
    const { supabase } = auth;

    const { data: configs, error } = await supabase
      .from("member_payout_configs")
      .select(`
        amount,
        project_members!inner (
          user_id
        )
      `)
      .eq("project_id", projectId)
      .eq("payout_type", "per_item");

    if (error || !configs?.length) {
      return NextResponse.json({ profiles: [] });
    }

    // project_members from Supabase can be array (FK relation) or single object
    type ConfigRow = { amount?: unknown; project_members?: { user_id?: string } | { user_id?: string }[] };
    const getUserId = (c: ConfigRow): string | undefined => {
      const pm = c.project_members;
      if (!pm) return undefined;
      return Array.isArray(pm) ? pm[0]?.user_id : pm?.user_id;
    };

    const profiles = configs
      .filter((c: ConfigRow) => !!getUserId(c))
      .map((c: ConfigRow) => ({
        user_id: getUserId(c)!,
        default_rate_per_video: Number(c.amount) || 0,
      }));

    return NextResponse.json({ profiles });
  } catch {
    return NextResponse.json({ profiles: [] });
  }
}
