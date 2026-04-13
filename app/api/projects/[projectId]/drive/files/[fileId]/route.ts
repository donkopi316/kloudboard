import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import {
  userHasInheritedFolderAccess,
  getEffectiveFolderShareLevel,
  levelAllowsEdit,
  levelAllowsManage,
  levelAllowsDelete,
} from "@/lib/drive-folder-access";
import { B2_BUCKETS, getSignedDownloadUrl, isB2Configured, deleteFromB2 } from "@/lib/b2";
import { deleteDriveFile } from "@/lib/drive-storage";

interface RouteContext {
  params: Promise<{ projectId: string; fileId: string }>;
}

async function getCurrentUser(request: NextRequest): Promise<{ id: string } | null> {
  let user: { id: string } | null = null;
  const authHeader = request.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "").trim();
    try {
      const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
      const supabaseClient = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const { data: { user: tokenUser }, error: tokenError } = await supabaseClient.auth.getUser(token);
      if (!tokenError && tokenUser) user = tokenUser;
    } catch {
      // ignore
    }
  }

  if (!user) {
    const supabase = await createClient();
    const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !cookieUser) return null;
    user = cookieUser;
  }
  return user;
}

type MemberCheck = { isOwner: boolean; permissions: Record<string, boolean> | null };

/** Ensure user is project member; returns member check or error response. */
async function ensureProjectMember(
  projectId: string,
  userId: string
): Promise<{ error: NextResponse } | { ok: MemberCheck }> {
  const serviceClient = createServiceClient();
  const { data: membership } = await serviceClient
    .from("project_members")
    .select("id, permissions")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();

  const { data: project, error: projectError } = await serviceClient
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();

  if (projectError || !project) {
    return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  }
  const isOwner = project.user_id === userId;
  const isMember = !!membership;
  if (!isOwner && !isMember) {
    return { error: NextResponse.json({ error: "Not a project member" }, { status: 403 }) };
  }
  const permissions = (membership?.permissions as Record<string, boolean> | null) ?? null;
  return { ok: { isOwner, permissions } };
}

function hasDrivePermission(check: MemberCheck, key: string): boolean {
  if (check.isOwner) return true;
  return check.permissions?.[key] === true;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, fileId } = await context.params;
    const { searchParams } = new URL(request.url);
    const includeUrl = searchParams.get("url") === "1";

    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const memberResult = await ensureProjectMember(projectId, user.id);
    if ("error" in memberResult) return memberResult.error;
    if (!hasDrivePermission(memberResult.ok, "drive_view_files")) {
      return NextResponse.json({ error: "You do not have permission to view drive files" }, { status: 403 });
    }

    const serviceClient = createServiceClient();
    const { data: file, error } = await serviceClient
      .from("drive_files")
      .select("*")
      .eq("id", fileId)
      .eq("project_id", projectId)
      .maybeSingle();

    if (error) {
      console.error("[Drive Files GET] Error:", error);
      return NextResponse.json({ error: "Failed to load file" }, { status: 500 });
    }
    if (!file) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    // Access: owner, document_shares (shared with/by/email), share_mode (project/public), or folder permission
    const isOwner = file.uploaded_by === user.id;
    let hasAccess = isOwner;

    if (!hasAccess) {
      // Document shared with this user via document_shares
      const { data: userRow } = await serviceClient
        .from("users")
        .select("email")
        .eq("id", user.id)
        .maybeSingle();
      const emailLower = userRow?.email && typeof userRow.email === "string"
        ? String(userRow.email).toLowerCase()
        : null;

      const { data: docShares } = await serviceClient
        .from("document_shares")
        .select("user_id, invited_by, email")
        .eq("document_id", fileId);

      if (docShares?.length) {
        hasAccess = docShares.some((row: { user_id?: string; invited_by?: string; email?: string }) => {
          const rowEmail = row.email && typeof row.email === "string" ? row.email.toLowerCase() : null;
          return (
            row.user_id === user.id ||
            row.invited_by === user.id ||
            (emailLower && rowEmail === emailLower)
          );
        });
      }

      // Doc shared via link (project or public) — any project member can open
      if (!hasAccess && (file.share_mode === "project" || file.share_mode === "public")) {
        hasAccess = true;
      }
    }

    if (!hasAccess) {
      const parentId = file.parent_id ?? null;
      if (!parentId) {
        return NextResponse.json({ error: "File not found" }, { status: 404 });
      }
      const canViaFolder = await userHasInheritedFolderAccess(
        serviceClient,
        projectId,
        user.id,
        parentId,
      );
      if (!canViaFolder) {
        return NextResponse.json({ error: "File not found" }, { status: 404 });
      }
    }

    let url: string | null = null;
    if (includeUrl && file.type !== "folder" && file.storage_path) {
      if (isB2Configured()) {
        try {
          url = await getSignedDownloadUrl(B2_BUCKETS.DRIVE_FILES, file.storage_path, 3600);
        } catch {
          url = `/api/projects/${projectId}/drive/files/${fileId}/content`;
        }
      } else {
        url = `/api/projects/${projectId}/drive/files/${fileId}/content`;
      }
    }

    const payload = { ...file, url };
    return NextResponse.json({ file: payload });
  } catch (error) {
    console.error("[Drive Files GET] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, fileId } = await context.params;
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const memberResult = await ensureProjectMember(projectId, user.id);
    if ("error" in memberResult) return memberResult.error;
    const check = memberResult.ok;

    const body = await request.json().catch(() => ({}));
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.document_content !== undefined) updates.document_content = body.document_content;
    if (body.name !== undefined && typeof body.name === "string") updates.name = body.name.trim();
    if (body.starred !== undefined) updates.starred = body.starred;
    if (body.trashed !== undefined) updates.trashed = body.trashed;
    if (body.parent_id !== undefined) updates.parent_id = body.parent_id;
    if (body.share_mode !== undefined) updates.share_mode = body.share_mode;
    if (body.share_token !== undefined) updates.share_token = body.share_token;
    if (body.shared_at !== undefined) updates.shared_at = body.shared_at;
    if (body.shared_by !== undefined) updates.shared_by = body.shared_by;

    const serviceClient = createServiceClient();
    const { data: existingFile } = await serviceClient
      .from("drive_files")
      .select("uploaded_by, parent_id")
      .eq("id", fileId)
      .eq("project_id", projectId)
      .maybeSingle();
    const isFileOwner = existingFile?.uploaded_by === user.id;

    const parentIdStr =
      existingFile?.parent_id != null && String(existingFile.parent_id).length > 0
        ? String(existingFile.parent_id)
        : null;
    const shareCap =
      check.isOwner || !parentIdStr
        ? null
        : await getEffectiveFolderShareLevel(serviceClient, projectId, user.id, parentIdStr);

    if ("name" in updates || "parent_id" in updates) {
      if (!isFileOwner) {
        return NextResponse.json({ error: "Only the document owner can rename or move it" }, { status: 403 });
      }
      if (!hasDrivePermission(check, "drive_manage_folders")) {
        return NextResponse.json({ error: "You do not have permission to rename or move files" }, { status: 403 });
      }
      if (!check.isOwner && !levelAllowsEdit(shareCap)) {
        return NextResponse.json(
          { error: "Folder share does not allow renaming or moving files here" },
          { status: 403 },
        );
      }
      if ("parent_id" in updates && updates.parent_id != null && typeof updates.parent_id === "string") {
        const destId = updates.parent_id.trim();
        if (destId.length > 0 && !check.isOwner) {
          const destCap = await getEffectiveFolderShareLevel(serviceClient, projectId, user.id, destId);
          if (!levelAllowsEdit(destCap)) {
            return NextResponse.json(
              { error: "Folder share does not allow moving files into that folder" },
              { status: 403 },
            );
          }
        }
      }
    }
    if ("share_mode" in updates || "share_token" in updates || "shared_at" in updates || "shared_by" in updates) {
      if (!isFileOwner) {
        return NextResponse.json({ error: "Only the document owner can change share settings" }, { status: 403 });
      }
      if (!hasDrivePermission(check, "drive_share_files")) {
        return NextResponse.json({ error: "You do not have permission to share files" }, { status: 403 });
      }
      if (!check.isOwner && !levelAllowsManage(shareCap)) {
        return NextResponse.json(
          { error: "Folder share does not allow changing share settings here" },
          { status: 403 },
        );
      }
    }

    if ("document_content" in updates || "starred" in updates) {
      if (!isFileOwner) {
        return NextResponse.json(
          { error: "Only the document owner can change this" },
          { status: 403 },
        );
      }
      if (!check.isOwner && !levelAllowsEdit(shareCap)) {
        return NextResponse.json(
          { error: "Folder share does not allow editing this file" },
          { status: 403 },
        );
      }
    }

    const hasChange =
      "document_content" in updates ||
      "name" in updates ||
      "starred" in updates ||
      "parent_id" in updates ||
      "share_mode" in updates ||
      "share_token" in updates ||
      "shared_at" in updates ||
      "shared_by" in updates;
    if (!hasChange) {
      return NextResponse.json({ error: "No updates provided" }, { status: 400 });
    }

    const { data: file, error } = await serviceClient
      .from("drive_files")
      .update(updates)
      .eq("id", fileId)
      .eq("project_id", projectId)
      .select()
      .single();

    if (error) {
      console.error("[Drive Files PATCH] Error:", error);
      return NextResponse.json({ error: "Failed to update file" }, { status: 500 });
    }
    return NextResponse.json({ file });
  } catch (error) {
    console.error("[Drive Files PATCH] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, fileId } = await context.params;
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const memberResult = await ensureProjectMember(projectId, user.id);
    if ("error" in memberResult) return memberResult.error;
    if (!hasDrivePermission(memberResult.ok, "drive_delete_files")) {
      return NextResponse.json({ error: "You do not have permission to delete drive files" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const permanent = searchParams.get("permanent") === "true";

    const serviceClient = createServiceClient();
    const { data: existingFile } = await serviceClient
      .from("drive_files")
      .select("uploaded_by, parent_id, storage_path, type, trashed")
      .eq("id", fileId)
      .eq("project_id", projectId)
      .maybeSingle();
    if (existingFile && existingFile.uploaded_by !== user.id) {
      return NextResponse.json({ error: "Only the document owner can delete it" }, { status: 403 });
    }

    const delParentId =
      existingFile?.parent_id != null && String(existingFile.parent_id).length > 0
        ? String(existingFile.parent_id)
        : null;
    const deleteShareCap =
      memberResult.ok.isOwner || !delParentId
        ? null
        : await getEffectiveFolderShareLevel(serviceClient, projectId, user.id, delParentId);
    if (!memberResult.ok.isOwner && !levelAllowsDelete(deleteShareCap)) {
      return NextResponse.json(
        { error: "Folder share does not allow deleting files here" },
        { status: 403 },
      );
    }

    if (permanent) {
      // Permanently delete: remove storage + hard-delete DB row
      const storagePath = existingFile?.storage_path as string | null;
      if (storagePath && existingFile?.type !== "folder") {
        if (isB2Configured()) {
          try { await deleteFromB2(B2_BUCKETS.DRIVE_FILES, storagePath); } catch (err) {
            console.error("[Drive Files DELETE] B2 deletion error (continuing):", err);
          }
        }
        try { await deleteDriveFile(storagePath); } catch (err) {
          console.error("[Drive Files DELETE] Local file deletion error (continuing):", err);
        }
      }

      const { error } = await serviceClient
        .from("drive_files")
        .delete()
        .eq("id", fileId)
        .eq("project_id", projectId);

      if (error) {
        console.error("[Drive Files DELETE] Permanent delete error:", error);
        return NextResponse.json({ error: "Failed to permanently delete file" }, { status: 500 });
      }
    } else {
      // Soft delete: move to trash
      const { error } = await serviceClient
        .from("drive_files")
        .update({
          trashed: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", fileId)
        .eq("project_id", projectId);

      if (error) {
        console.error("[Drive Files DELETE] Error:", error);
        return NextResponse.json({ error: "Failed to delete file" }, { status: 500 });
      }
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("[Drive Files DELETE] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
