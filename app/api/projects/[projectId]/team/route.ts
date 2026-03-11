import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

type AuthResult =
  | { error: NextResponse }
  | { ok: true; documentOnly?: boolean };

async function ensureProjectAccess(projectId: string, request: NextRequest): Promise<AuthResult> {
  const supabase = await createClient();
  let user: { id: string; email?: string } | null = null;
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

  const serviceClient = createServiceClient();
  const { data: project } = await serviceClient.from("projects").select("user_id").eq("id", projectId).single();
  if (!project) return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  const isOwner = project.user_id === user.id;
  const { data: membership } = await serviceClient
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (isOwner || membership) return { ok: true };

  // User is not a project member — allow if they have access to any document in this project via document_shares
  const { data: projectDocs } = await serviceClient
    .from("drive_files")
    .select("id")
    .eq("project_id", projectId)
    .eq("trashed", false);
  const docIds = (projectDocs || []).map((d: { id: string }) => d.id);
  if (docIds.length === 0) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };

  const { data: shares } = await serviceClient
    .from("document_shares")
    .select("user_id, email")
    .in("document_id", docIds);
  const userEmailLower = user.email && typeof user.email === "string" ? user.email.toLowerCase() : null;
  const hasDocAccess = (shares || []).some(
    (r: { user_id?: string; email?: string }) =>
      r.user_id === user.id ||
      (userEmailLower && r.email && r.email.toLowerCase() === userEmailLower)
  );
  if (hasDocAccess) return { ok: true, documentOnly: true };

  return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const auth = await ensureProjectAccess(projectId, request);
    if ("error" in auth) return auth.error;
    if (auth.documentOnly) return NextResponse.json({ members: [] });

    const supabase = await createClient();

    // Get project owner and members in parallel
    const [{ data: project }, { data: memberships }] = await Promise.all([
      supabase
        .from("projects")
        .select("user_id")
        .eq("id", projectId)
        .single(),
      supabase
        .from("project_members")
        .select("user_id, role")
        .eq("project_id", projectId),
    ]);

    // Collect all unique user IDs (owner + members)
    const userIds = new Set<string>();
    if (project?.user_id) userIds.add(project.user_id);
    if (memberships) {
      for (const m of memberships) userIds.add(m.user_id);
    }

    if (userIds.size === 0) {
      return NextResponse.json({ members: [] });
    }

    // Fetch user details
    const { data: users } = await supabase
      .from("users")
      .select("id, email, full_name, avatar_url")
      .in("id", Array.from(userIds));

    const roleMap = new Map<string, string>();
    if (project?.user_id) roleMap.set(project.user_id, "owner");
    if (memberships) {
      for (const m of memberships) {
        if (!roleMap.has(m.user_id)) roleMap.set(m.user_id, m.role || "member");
      }
    }

    const members = (users || []).map((u) => ({
      user_id: u.id,
      email: u.email,
      full_name: u.full_name,
      avatar_url: u.avatar_url,
      role: roleMap.get(u.id) || "member",
    }));

    return NextResponse.json({ members });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
