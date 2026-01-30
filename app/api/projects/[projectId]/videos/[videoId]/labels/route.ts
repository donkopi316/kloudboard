import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string; videoId: string }>;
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
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;
    const service = createServiceClient();
    const { data: rows, error } = await service
      .from("video_labels")
      .select("id, video_id, label_id, created_at")
      .eq("video_id", videoId);
    if (error) {
      console.warn("Video labels fetch failed (table may be missing):", error.message);
      return NextResponse.json([]);
    }
    return NextResponse.json(rows ?? []);
  } catch (e) {
    console.warn("Video labels GET error:", e);
    return NextResponse.json([]);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;
    const body = await request.json().catch(() => ({}));
    const labelId = typeof body.label_id === "string" ? body.label_id.trim() : "";
    if (!labelId) {
      return NextResponse.json({ error: "label_id is required" }, { status: 400 });
    }
    const service = createServiceClient();
    const { data: row, error } = await service
      .from("video_labels")
      .insert({ video_id: videoId, label_id: labelId })
      .select("id, video_id, label_id, created_at")
      .single();
    if (error) {
      console.warn("Video label assign failed:", error.message);
      return NextResponse.json(
        { error: "Labels feature requires database migration. See APPLY_LABELS_MIGRATION.md and run supabase-migrations/apply-labels.sql in Supabase SQL Editor." },
        { status: 503 }
      );
    }
    return NextResponse.json(row);
  } catch (e) {
    console.warn("Video labels POST error:", e);
    return NextResponse.json(
      { error: "Labels feature requires database migration. See APPLY_LABELS_MIGRATION.md and run supabase-migrations/apply-labels.sql in Supabase SQL Editor." },
      { status: 503 }
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;
    const { searchParams } = new URL(request.url);
    const labelId = searchParams.get("labelId");
    if (!labelId) {
      return NextResponse.json({ error: "labelId query is required" }, { status: 400 });
    }
    const service = createServiceClient();
    const { error } = await service
      .from("video_labels")
      .delete()
      .eq("video_id", videoId)
      .eq("label_id", labelId);
    if (error) {
      console.warn("Video label remove failed:", error.message);
      return NextResponse.json(
        { error: "Labels feature requires database migration. See APPLY_LABELS_MIGRATION.md and run supabase-migrations/apply-labels.sql in Supabase SQL Editor." },
        { status: 503 }
      );
    }
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    console.warn("Video labels DELETE error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
