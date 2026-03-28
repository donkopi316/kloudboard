import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";

interface RouteContext {
  params: Promise<{ projectId: string; folderId: string }>;
}

async function getRequestUser(request: NextRequest): Promise<{ id: string } | null> {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const supabaseClient = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const {
        data: { user: tokenUser },
        error: tokenError,
      } = await supabaseClient.auth.getUser(token);
      if (!tokenError && tokenUser) return tokenUser;
    } catch {
      /* fall through */
    }
  }
  const supabase = await createClient();
  const {
    data: { user: cookieUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !cookieUser) return null;
  return cookieUser;
}

function canManageFolderPermissions(
  isOwner: boolean,
  roleTier: string | null | undefined,
): boolean {
  if (isOwner) return true;
  return roleTier === "owner" || roleTier === "member";
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, folderId } = await context.params;
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accessResult = await ensureProjectAccess(projectId, user.id);
    if ("error" in accessResult) return accessResult.error;

    const { ok: access } = accessResult;
    if (!access.isOwner) {
      const perms = access.permissions ?? {};
      if ((perms as { drive_view_files?: boolean }).drive_view_files !== true) {
        return NextResponse.json(
          { error: "You do not have permission to view drive files" },
          { status: 403 },
        );
      }
    }

    const serviceClient = createServiceClient();
    const [{ data: project, error: projectError }, { data: folder, error: folderError }] =
      await Promise.all([
        serviceClient.from("projects").select("user_id").eq("id", projectId).single(),
        serviceClient
          .from("drive_files")
          .select("id")
          .eq("id", folderId)
          .eq("project_id", projectId)
          .eq("type", "folder")
          .single(),
      ]);

    if (projectError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    if (folderError || !folder) {
      return NextResponse.json({ error: "Folder not found" }, { status: 404 });
    }

    const { data: rows, error } = await serviceClient
      .from("drive_folder_permissions")
      .select("*")
      .eq("folder_id", folderId)
      .eq("project_id", projectId);

    if (error) {
      return NextResponse.json({ permissions: [] });
    }

    const permIds = (rows || [])
      .filter((r: { user_id?: string | null }) => r.user_id)
      .map((r: { user_id: string }) => r.user_id);
    let userMap = new Map<
      string,
      { id: string; email?: string | null; full_name?: string | null; avatar_url?: string | null }
    >();
    if (permIds.length > 0) {
      const { data: users } = await serviceClient
        .from("users")
        .select("id, email, full_name, avatar_url")
        .in("id", permIds);
      userMap = new Map((users || []).map((u) => [u.id, u]));
    }

    const permissions = (rows || []).map((r: Record<string, unknown>) => {
      const uid = r.user_id as string | null;
      const u = uid ? userMap.get(uid) : undefined;
      return {
        id: r.id,
        folder_id: r.folder_id,
        user_id: uid,
        permission_level: r.permission_level,
        inherit_to_children: r.inherit_to_children,
        user: uid
          ? {
              user_id: uid,
              full_name: u?.full_name ?? null,
              email: u?.email ?? null,
              avatar_url: u?.avatar_url ?? null,
            }
          : undefined,
      };
    });

    return NextResponse.json({ permissions });
  } catch (e) {
    console.error("[drive/folders/permissions GET]", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, folderId } = await context.params;
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accessResult = await ensureProjectAccess(projectId, user.id);
    if ("error" in accessResult) return accessResult.error;

    const serviceClient = createServiceClient();
    const [{ data: project, error: projectError }, { data: folder, error: folderError }, { data: membership }] =
      await Promise.all([
        serviceClient.from("projects").select("user_id").eq("id", projectId).single(),
        serviceClient
          .from("drive_files")
          .select("id")
          .eq("id", folderId)
          .eq("project_id", projectId)
          .eq("type", "folder")
          .single(),
        serviceClient
          .from("project_members")
          .select("role_tier")
          .eq("project_id", projectId)
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

    if (projectError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    if (folderError || !folder) {
      return NextResponse.json({ error: "Folder not found" }, { status: 404 });
    }

    const isOwner = project.user_id === user.id;
    if (!canManageFolderPermissions(isOwner, membership?.role_tier)) {
      return NextResponse.json(
        { error: "Only project owners and members can manage folder permissions" },
        { status: 403 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      user_id?: string | null;
      permission_level?: string;
      inherit_to_children?: boolean;
    };

    const permLevel = (body.permission_level || "view") as string;
    const validLevels = ["view", "edit", "upload", "delete", "manage"];
    if (!validLevels.includes(permLevel)) {
      return NextResponse.json({ error: "Invalid permission_level" }, { status: 400 });
    }

    const targetUserId =
      body.user_id === "" || body.user_id === undefined ? null : body.user_id;
    const inheritToChildren = body.inherit_to_children ?? true;

    let existingQuery = serviceClient
      .from("drive_folder_permissions")
      .select("id")
      .eq("folder_id", folderId)
      .eq("project_id", projectId);
    existingQuery =
      targetUserId === null
        ? existingQuery.is("user_id", null)
        : existingQuery.eq("user_id", targetUserId);

    const { data: existingRows } = await existingQuery.limit(1);
    const existing = existingRows?.[0];

    if (existing) {
      const { error } = await serviceClient
        .from("drive_folder_permissions")
        .update({
          permission_level: permLevel,
          inherit_to_children: inheritToChildren,
        })
        .eq("id", existing.id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ success: true });
    }

    const { error: insertError } = await serviceClient.from("drive_folder_permissions").insert({
      folder_id: folderId,
      project_id: projectId,
      user_id: targetUserId,
      permission_level: permLevel,
      inherit_to_children: inheritToChildren,
    });

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("[drive/folders/permissions POST]", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, folderId } = await context.params;
    const permissionId = request.nextUrl.searchParams.get("permissionId");
    if (!permissionId?.trim()) {
      return NextResponse.json({ error: "permissionId is required" }, { status: 400 });
    }

    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accessResult = await ensureProjectAccess(projectId, user.id);
    if ("error" in accessResult) return accessResult.error;

    const serviceClient = createServiceClient();
    const [{ data: project, error: projectError }, { data: membership }] = await Promise.all([
      serviceClient.from("projects").select("user_id").eq("id", projectId).single(),
      serviceClient
        .from("project_members")
        .select("role_tier")
        .eq("project_id", projectId)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    if (projectError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const isOwner = project.user_id === user.id;
    if (!canManageFolderPermissions(isOwner, membership?.role_tier)) {
      return NextResponse.json(
        { error: "Only project owners and members can manage folder permissions" },
        { status: 403 },
      );
    }

    const { error } = await serviceClient
      .from("drive_folder_permissions")
      .delete()
      .eq("id", permissionId.trim())
      .eq("folder_id", folderId)
      .eq("project_id", projectId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("[drive/folders/permissions DELETE]", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
