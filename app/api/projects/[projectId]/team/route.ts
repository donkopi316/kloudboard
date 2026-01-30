import { createClient, createServiceClient } from "@/lib/supabase/server";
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
  if (!isOwner && !membership) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return {};
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;

    const service = createServiceClient();

    const { data: project, error: projectError } = await service
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const { data: membersRows, error: membersError } = await service
      .from("project_members")
      .select("id, user_id, role, created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true });

    if (membersError) {
      console.warn("Team fetch project_members failed:", membersError.message);
      return NextResponse.json({ members: [] });
    }

    const allUserIds = new Set<string>();
    if (project.user_id) allUserIds.add(project.user_id);
    (membersRows || []).forEach((m: { user_id?: string }) => {
      if (m.user_id) allUserIds.add(m.user_id);
    });

    let userMap = new Map<string, { id: string; email?: string; full_name?: string | null; avatar_url?: string | null }>();
    if (allUserIds.size > 0) {
      try {
        const { data: users } = await service
          .from("users")
          .select("id, email, full_name, avatar_url")
          .in("id", Array.from(allUserIds));
        (users || []).forEach((u: { id: string; email?: string; full_name?: string | null; avatar_url?: string | null }) => {
          userMap.set(u.id, u);
        });
      } catch {
        // users table may not exist; members will still have user_id
      }
    }

    const members: Array<{
      id: string;
      user_id: string;
      email?: string | null;
      full_name?: string | null;
      avatar_url?: string | null;
      role?: string;
      is_owner?: boolean;
    }> = [];

    const ownerUser = project.user_id ? userMap.get(project.user_id) : undefined;
    if (project.user_id) {
      members.push({
        id: project.user_id,
        user_id: project.user_id,
        email: ownerUser?.email ?? null,
        full_name: ownerUser?.full_name ?? null,
        avatar_url: ownerUser?.avatar_url ?? null,
        role: "owner",
        is_owner: true,
      });
    }

    (membersRows || []).forEach((m: { id: string; user_id?: string; role?: string }) => {
      if (!m.user_id) return;
      if (m.user_id === project.user_id) return;
      const u = userMap.get(m.user_id);
      members.push({
        id: m.id,
        user_id: m.user_id,
        email: u?.email ?? null,
        full_name: u?.full_name ?? null,
        avatar_url: u?.avatar_url ?? null,
        role: m.role ?? null,
        is_owner: false,
      });
    });

    return NextResponse.json({ members });
  } catch (e) {
    console.warn("Team GET error:", e);
    return NextResponse.json({ members: [] });
  }
}
