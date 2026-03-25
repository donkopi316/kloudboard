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

/** Folder creation is handled by the Nest backend (POST …/drive/files with JSON). */
