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
    const { data: rows, error } = await service
      .from("project_labels")
      .select("id, name, color")
      .eq("project_id", projectId)
      .order("name");
    if (error) {
      // Missing table (42P01), missing column (42703), or other schema/RLS issues: return empty list so UI doesn't break
      console.warn("Labels fetch failed (table may be missing or schema mismatch):", error.message);
      return NextResponse.json([]);
    }
    return NextResponse.json(rows ?? []);
  } catch (e) {
    console.warn("Labels GET error:", e);
    return NextResponse.json([]);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;

    const body = await request.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const color = typeof body.color === "string" ? body.color.trim() : "#6b7280";
    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const service = createServiceClient();
    const { data: label, error } = await service
      .from("project_labels")
      .insert({ project_id: projectId, name, color })
      .select("id, name, color")
      .single();

    if (error) {
      // Missing table (42P01), missing column (42703), RLS, or other DB issue: return 503 so UI shows "Feature not available" toast
      console.warn("Label create failed (table/schema may be missing or RLS):", error.message);
      return NextResponse.json(
        { error: "Labels feature requires database migration. See APPLY_LABELS_MIGRATION.md and run supabase-migrations/apply-labels.sql in Supabase SQL Editor." },
        { status: 503 }
      );
    }
    return NextResponse.json(label);
  } catch (e) {
    console.warn("Labels POST error:", e);
    return NextResponse.json(
      { error: "Labels feature requires database migration. See APPLY_LABELS_MIGRATION.md and run supabase-migrations/apply-labels.sql in Supabase SQL Editor." },
      { status: 503 }
    );
  }
}
