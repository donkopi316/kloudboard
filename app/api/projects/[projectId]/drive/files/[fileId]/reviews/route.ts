import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    projectId: string;
    fileId: string;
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
  if (!isOwner && !membership) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { user };
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, fileId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;

    // Try service client first, fall back to regular client
    let db;
    try {
      db = createServiceClient();
    } catch {
      db = await createClient();
    }

    // Check if file_reviews table exists
    const { data: reviews, error } = await db
      .from("file_reviews")
      .select("*")
      .eq("file_id", fileId)
      .order("created_at", { ascending: false });

    if (error) {
      const errorMsg = typeof error.message === "string" ? error.message : "";
      const missingTable = error.code === "42P01" || errorMsg.includes("does not exist") || errorMsg.includes("relation");
      
      if (missingTable) {
        // Table doesn't exist - return empty array
        return NextResponse.json({ reviews: [] });
      }
      
      console.warn("Error fetching reviews:", error.message);
      return NextResponse.json({ reviews: [] });
    }

    return NextResponse.json({ reviews: reviews || [] });
  } catch (e) {
    console.warn("Reviews GET error:", e);
    return NextResponse.json({ reviews: [] });
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, fileId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;
    if (!auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const content = typeof body.content === "string" ? body.content.trim() : "";
    if (!content) {
      return NextResponse.json({ error: "Content is required" }, { status: 400 });
    }

    // Use service client for writes
    let db;
    try {
      db = createServiceClient();
    } catch {
      return NextResponse.json(
        { error: "Service client not available. Please set SUPABASE_SERVICE_ROLE_KEY in .env.local" },
        { status: 503 }
      );
    }

    // Verify file exists
    const { data: file, error: fileError } = await db
      .from("drive_files")
      .select("id")
      .eq("id", fileId)
      .eq("project_id", projectId)
      .single();

    if (fileError || !file) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    // Insert review
    const insertPayload: Record<string, unknown> = {
      file_id: fileId,
      user_id: auth.user.id,
      content,
      parent_id: body.parent_id || null,
      timestamp_seconds: body.timestamp_seconds || null,
      position_x: body.position_x || null,
      position_y: body.position_y || null,
      marker_width: body.marker_width || null,
      marker_height: body.marker_height || null,
      annotations: body.annotations || null,
      resolved: false,
    };

    const { data: review, error: insertError } = await db
      .from("file_reviews")
      .insert(insertPayload)
      .select()
      .single();

    if (insertError) {
      const errorMsg = typeof insertError.message === "string" ? insertError.message : "";
      const missingTable = insertError.code === "42P01" || errorMsg.includes("does not exist") || errorMsg.includes("relation");
      
      if (missingTable) {
        return NextResponse.json(
          { error: "Reviews feature requires database migration. The file_reviews table does not exist." },
          { status: 503 }
        );
      }
      
      console.error("Error creating review:", insertError);
      return NextResponse.json(
        { error: insertError.message || "Failed to create review" },
        { status: 500 }
      );
    }

    return NextResponse.json({ review }, { status: 201 });
  } catch (e) {
    console.error("Reviews POST error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
