import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

/** GET: list all non-trashed folders for the project (id, name, parent_id). */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;

    let user: { id: string } | null = null;
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "").trim();
      try {
        const { createClient: createSupabaseClient } = await import(
          "@supabase/supabase-js"
        );
        const supabaseClient = createSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );
        const {
          data: { user: tokenUser },
          error: tokenError,
        } = await supabaseClient.auth.getUser(token);
        if (!tokenError && tokenUser) user = tokenUser;
      } catch {
        // ignore
      }
    }
    if (!user) {
      const supabase = await createClient();
      const { data: { user: cookieUser }, error: authError } =
        await supabase.auth.getUser();
      if (authError || !cookieUser) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      user = cookieUser;
    }

    const serviceClient = createServiceClient();
    const { data: projectRow, error: projectErr } = await serviceClient
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (projectErr || !projectRow) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const { data: membership } = await serviceClient
      .from("project_members")
      .select("id")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    const isOwner = projectRow.user_id === user.id;
    const isMember = !!membership;
    if (!isOwner && !isMember) {
      return NextResponse.json(
        { error: "Not a project member" },
        { status: 403 }
      );
    }
    const { data: folders, error } = await serviceClient
      .from("drive_files")
      .select("id, name, parent_id")
      .eq("project_id", projectId)
      .eq("type", "folder")
      .eq("trashed", false)
      .order("name", { ascending: true });

    if (error) {
      console.error("[drive/folders] Error fetching folders:", error);
      return NextResponse.json(
        { error: "Failed to fetch folders" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      folders: folders ?? [],
    });
  } catch (error) {
    console.error("[drive/folders]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/** POST: create a new folder in the project's drive. */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;

    // Authenticate user (Bearer token first, then cookies), same as GET.
    let user: { id: string } | null = null;
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "").trim();
      try {
        const { createClient: createSupabaseClient } = await import(
          "@supabase/supabase-js"
        );
        const supabaseClient = createSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );
        const {
          data: { user: tokenUser },
          error: tokenError,
        } = await supabaseClient.auth.getUser(token);
        if (!tokenError && tokenUser) user = tokenUser;
      } catch {
        // ignore and fall back to cookie-based auth
      }
    }
    if (!user) {
      const supabase = await createClient();
      const {
        data: { user: cookieUser },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !cookieUser) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      user = cookieUser;
    }

    const serviceClient = createServiceClient();

    // Ensure the user is a project owner or member.
    const [{ data: projectRow, error: projectErr }, { data: membership }] =
      await Promise.all([
        serviceClient
          .from("projects")
          .select("user_id")
          .eq("id", projectId)
          .single(),
        serviceClient
          .from("project_members")
          .select("id")
          .eq("project_id", projectId)
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

    if (projectErr || !projectRow) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const isOwner = projectRow.user_id === user.id;
    const isMember = !!membership;
    if (!isOwner && !isMember) {
      return NextResponse.json(
        { error: "Not a project member" },
        { status: 403 }
      );
    }

    // Parse and validate body.
    const body = await request.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name.trim() : "";

    // Normalize parentId: keep it as a real NULL when not provided instead of the
    // string "null", which breaks UUID columns in Postgres.
    let parentId: string | null = null;
    if (body && body.parentId !== undefined && body.parentId !== null) {
      const raw = String(body.parentId).trim();
      parentId = raw || null;
    }

    if (!name) {
      return NextResponse.json(
        { error: "Folder name is required" },
        { status: 400 }
      );
    }

    const { data: folder, error } = await serviceClient
      .from("drive_files")
      .insert({
        project_id: projectId,
        parent_id: parentId,
        name,
        type: "folder",
        mime_type: "folder",
        size: 0,
        storage_path: "",
        uploaded_by: user.id,
        trashed: false,
      })
      .select("id, name, parent_id, project_id, created_at, updated_at")
      .single();

    if (error || !folder) {
      console.error("[drive/folders] Error creating folder:", error);
      return NextResponse.json(
        { error: "Failed to create folder" },
        { status: 500 }
      );
    }

    return NextResponse.json({ folder }, { status: 201 });
  } catch (error) {
    console.error("[drive/folders] POST error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
