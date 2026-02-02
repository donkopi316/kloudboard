import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

interface RouteContext {
  params: Promise<{ projectId: string; videoId: string }>;
}

function getServiceClientIfAvailable(): ReturnType<typeof createServiceClient> | null {
  try {
    if (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY
    )
      return createServiceClient();
  } catch {
    // ignore
  }
  return null;
}

/** Get Supabase client that runs as the authenticated user (for RLS). Uses token from request or cookies. */
async function getUserClient(request: NextRequest): Promise<Awaited<ReturnType<typeof createClient>> | null> {
  const authHeader = request.headers.get("authorization");
  let token: string | null = authHeader?.startsWith("Bearer ") ? authHeader.replace("Bearer ", "").trim() : null;
  if (!token) {
    const supabase = await createClient();
    const { data: { session } } = await supabase.auth.getSession();
    token = session?.access_token ?? null;
  }
  if (!token) return null;
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${token}` } } }
  );
}

async function ensureProjectMember(projectId: string, request: NextRequest) {
  const supabase = await createClient();
  let user = null;
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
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
  return {};
}

type DbClient = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createServiceClient>;

async function getDbForWrite(
  request: NextRequest,
  projectId: string,
  videoId: string
): Promise<DbClient | null> {
  const service = getServiceClientIfAvailable();
  if (service) {
    const { data } = await service
      .from("videos")
      .select("id")
      .eq("id", videoId)
      .eq("project_id", projectId)
      .single();
    if (data) return service;
  }
  const userClient = await getUserClient(request);
  if (!userClient) return null;
  const { data } = await userClient
    .from("videos")
    .select("id")
    .eq("id", videoId)
    .eq("project_id", projectId)
    .single();
  return data ? userClient : null;
}

async function getDbForRead(projectId: string, videoId: string): Promise<DbClient | null> {
  const service = getServiceClientIfAvailable();
  if (service) {
    const { data } = await service.from("videos").select("id").eq("id", videoId).eq("project_id", projectId).single();
    if (data) return service;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("videos").select("id").eq("id", videoId).eq("project_id", projectId).single();
  return data ? supabase : null;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;

    const db = await getDbForRead(projectId, videoId);
    if (!db) return NextResponse.json({ error: "Video not found" }, { status: 404 });

    // Check if video_assignees table exists
    // Try to select with created_at, fall back if column doesn't exist
    let rows, error;
    try {
      const result = await db
        .from("video_assignees")
        .select("id, video_id, user_id, created_at")
        .eq("video_id", videoId);
      rows = result.data;
      error = result.error;
    } catch (selectError: any) {
      // If created_at column doesn't exist, select without it
      if (selectError?.code === "42703" && selectError?.message?.includes("created_at")) {
        const result = await db
          .from("video_assignees")
          .select("id, video_id, user_id")
          .eq("video_id", videoId);
        rows = result.data;
        error = result.error;
      } else {
        throw selectError;
      }
    }

    if (error) {
      const errorMsg = typeof error.message === "string" ? error.message : "";
      const missingTable = error.code === "42P01" || errorMsg.includes("does not exist") || errorMsg.includes("relation");
      
      if (missingTable) {
        console.warn("Video assignees table does not exist - returning empty array");
        return NextResponse.json([]);
      }
      
      console.warn("Video assignees fetch failed:", error.message);
      return NextResponse.json([]);
    }

    const list = rows ?? [];
    if (list.length === 0) return NextResponse.json([]);

    // Try to fetch user data, but handle gracefully if users table doesn't exist
    const userIds = [...new Set(list.map((r: { user_id: string }) => r.user_id))];
    let userMap = new Map<string, { id: string; email?: string; full_name?: string | null; avatar_url?: string | null }>();
    
    try {
      const { data: users, error: usersError } = await db
        .from("users")
        .select("id, email, full_name, avatar_url")
        .in("id", userIds);

      if (!usersError && users) {
        userMap = new Map((users ?? []).map((u: { id: string; email?: string; full_name?: string | null; avatar_url?: string | null }) => [u.id, u]));
      }
    } catch (usersErr) {
      // Users table may not exist - continue without user details
      console.warn("Users table query failed (may not exist):", usersErr);
    }

    const assignees = list.map((r: { id: string; video_id: string; user_id: string; created_at?: string }) => ({
      id: r.id,
      video_id: r.video_id,
      user_id: r.user_id,
      assigned_at: r.created_at || new Date().toISOString(),
      user: userMap.get(r.user_id)
        ? {
          id: r.user_id,
          email: userMap.get(r.user_id)?.email ?? "",
          full_name: userMap.get(r.user_id)?.full_name ?? undefined,
          avatar_url: userMap.get(r.user_id)?.avatar_url ?? undefined,
        }
        : undefined,
    }));

    return NextResponse.json(assignees);
  } catch (e) {
    console.warn("Assignees GET error:", e);
    return NextResponse.json([]);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;

    const body = await request.json().catch(() => ({}));
    const userId = typeof body.user_id === "string" ? body.user_id.trim() : "";
    if (!userId) {
      return NextResponse.json({ error: "user_id is required" }, { status: 400 });
    }
    
    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(userId)) {
      return NextResponse.json({ 
        error: "Invalid user_id format. Must be a valid UUID." 
      }, { status: 400 });
    }

    // For writes, try service client first, then fall back to user client
    let db: DbClient | null = null;
    const serviceClient = getServiceClientIfAvailable();
    
    if (serviceClient) {
      // Verify video exists when using service client
      const { data: video, error: videoError } = await serviceClient
        .from("videos")
        .select("id")
        .eq("id", videoId)
        .eq("project_id", projectId)
        .single();
      if (videoError || !video) {
        console.warn("Video not found with service client:", videoError);
        return NextResponse.json(
          { error: "Video not found", details: videoError?.message },
          { status: 404 }
        );
      }
      db = serviceClient;
    }
    
    // If no service client, use user client (subject to RLS)
    if (!db) {
      db = await getDbForWrite(request, projectId, videoId);
      if (!db) {
        return NextResponse.json(
          { 
            error: "Not authorized. Please ensure you are signed in and have access to this project.",
            details: "Service client not available. Set SUPABASE_SERVICE_ROLE_KEY in .env.local to bypass RLS."
          },
          { status: 403 }
        );
      }
    }

    const now = new Date().toISOString();
    let row, error;
    try {
      // Try to select created_at, but fall back if column doesn't exist
      let result;
      try {
        result = await db
          .from("video_assignees")
          .insert({ video_id: videoId, user_id: userId })
          .select("id, video_id, user_id, created_at")
          .maybeSingle();
      } catch (selectError: any) {
        // If created_at column doesn't exist, select without it
        if (selectError?.code === "42703" && selectError?.message?.includes("created_at")) {
          result = await db
            .from("video_assignees")
            .insert({ video_id: videoId, user_id: userId })
            .select("id, video_id, user_id")
            .maybeSingle();
        } else {
          throw selectError;
        }
      }
      row = result.data;
      error = result.error;
    } catch (insertException: any) {
      // Catch any exceptions during insert
      console.error("Exception during assignee insert:", {
        message: insertException?.message,
        code: insertException?.code,
        stack: insertException?.stack,
        error: insertException
      });
      return NextResponse.json({
        error: "Failed to add assignee",
        details: insertException?.message || String(insertException),
        code: insertException?.code,
        hint: "Check server logs for full error details"
      }, { status: 500 });
    }

    if (error) {
      // Handle duplicate assignment
      if (error.code === "23505") {
        return NextResponse.json({ error: "User is already assigned" }, { status: 409 });
      }
      
      const msg = typeof error.message === "string" ? error.message : String(error);
      const errorCode = error.code;
      
      // Check for missing table (only return 503 for this specific case)
      // Error code 42P01 = undefined_table in PostgreSQL
      // Only treat as missing table if it explicitly says the relation doesn't exist
      const missingTable = errorCode === "42P01" && 
        msg.includes("does not exist") && 
        (msg.includes("relation") || msg.includes("table")) &&
        (msg.toLowerCase().includes("video_assignees") || msg.toLowerCase().includes("public.video_assignees"));
      
      if (missingTable) {
        return NextResponse.json(
          { 
            error: "Assignees feature requires database migration. Run supabase-migrations/apply-assignees.sql in Supabase SQL Editor."
          },
          { status: 503 }
        );
      }
      
      // Check for RLS/permission errors
      const isRLSError = errorCode === "42501" || 
        msg.includes("row-level security") || 
        msg.includes("RLS") ||
        msg.includes("permission denied");
      
      if (isRLSError) {
        console.warn("RLS error adding assignee:", msg);
        return NextResponse.json(
          { 
            error: "Permission denied. You may need to use a service role key or check your RLS policies.",
            details: msg
          },
          { status: 403 }
        );
      }
      
      // Check for foreign key constraint errors
      const isForeignKeyError = errorCode === "23503" || msg.includes("foreign key") || msg.includes("violates foreign key");
      if (isForeignKeyError) {
        console.error("Foreign key error adding assignee:", {
          code: errorCode,
          message: msg,
          videoId,
          userId,
          hint: "The user_id might not exist in auth.users table"
        });
        const isUserError = msg.includes("user_id") || msg.includes("auth.users");
        return NextResponse.json(
          { 
            error: isUserError 
              ? "Invalid user ID. The user does not exist in the system."
              : "Invalid video or user ID. Please check that the video and user exist.",
            details: msg,
            code: errorCode
          },
          { status: 400 }
        );
      }
      
      // Log and return generic error for other cases
      console.error("Video assignee insert failed:", {
        code: errorCode,
        message: msg,
        error: JSON.stringify(error, null, 2),
        videoId,
        userId,
        usingServiceClient: !!serviceClient,
        fullError: error
      });
      
      // Return the actual error message so user can see what went wrong
      return NextResponse.json(
        { 
          error: "Failed to add assignee", 
          details: msg || "Unknown error occurred",
          code: errorCode || "UNKNOWN",
          hint: errorCode === "42501" 
            ? "RLS policy blocked the insert. Set SUPABASE_SERVICE_ROLE_KEY in .env.local"
            : "Check server logs for more details"
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        id: row?.id ?? crypto.randomUUID(),
        video_id: videoId,
        user_id: userId,
        assigned_at: (row as any)?.created_at ?? now,
      },
      { status: 201 }
    );
  } catch (e: any) {
    try {
      const errorMsg = e?.message || String(e);
      const errorCode = e?.code;
      const errorStack = e?.stack;
      
      console.error("Assignees POST exception:", {
        message: errorMsg,
        code: errorCode,
        stack: errorStack,
        error: e,
        name: e?.name
      });
      
      const missingTable = 
        errorCode === "42P01" || 
        (errorMsg.includes("does not exist") && errorMsg.includes("relation") && errorMsg.includes("video_assignees"));
      
      if (missingTable) {
        return NextResponse.json(
          { 
            error: "Assignees feature requires database migration. Run supabase-migrations/apply-assignees.sql in Supabase SQL Editor."
          },
          { status: 503 }
        );
      }
      
      // Return detailed error for debugging
      return NextResponse.json({ 
        error: "Internal server error", 
        details: errorMsg,
        code: errorCode,
        hint: "Check server logs for full error details"
      }, { status: 500 });
    } catch (innerError: any) {
      // If even error handling fails, return a safe error
      console.error("Error in error handler:", innerError);
      return NextResponse.json({ 
        error: "Internal server error",
        details: "An unexpected error occurred"
      }, { status: 500 });
    }
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");
    if (!userId) {
      return NextResponse.json({ error: "userId query is required" }, { status: 400 });
    }

    const db = await getDbForWrite(request, projectId, videoId);
    if (!db) {
      return NextResponse.json(
        { error: "Video not found or not authorized. Ensure you are signed in and send Authorization: Bearer <token> if using RLS." },
        { status: 404 }
      );
    }

    const { error } = await db
      .from("video_assignees")
      .delete()
      .eq("video_id", videoId)
      .eq("user_id", userId);

    if (error) {
      const msg = typeof error.message === "string" ? error.message : String(error);
      const missingTable = error.code === "42P01" || msg.includes("does not exist") || msg.includes("relation");
      
      if (missingTable) {
        return NextResponse.json(
          { 
            error: "Assignees feature requires database migration. Run supabase-migrations/apply-assignees.sql in Supabase SQL Editor."
          },
          { status: 503 }
        );
      }
      
      console.warn("Video assignee delete failed:", msg);
      return NextResponse.json(
        { error: "Failed to remove assignee", details: msg },
        { status: 500 }
      );
    }

    return new NextResponse(null, { status: 204 });
  } catch (e) {
    console.warn("Assignees DELETE error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
