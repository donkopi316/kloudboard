import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { ensureProjectAccess } from "@/lib/api-project-permissions";
import {
  B2_BUCKETS,
  uploadToB2,
  getSignedDownloadUrl,
  fileToBuffer,
  isB2Configured,
} from "@/lib/b2/client";
import { writeDriveFile, deleteDriveFile } from "@/lib/drive-storage";
import {
  getEffectiveFolderShareLevel,
  userHasInheritedFolderAccess,
  levelAllowsUpload,
} from "@/lib/drive-folder-access";
import { getDriveMaxFileSizeBytesServer } from "@/lib/drive-upload-limits";
import { getDriveProjectStorageCapBytes } from "@/lib/drive-project-storage-cap";

interface RouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const { searchParams } = new URL(request.url);
    const parentIdParam = searchParams.get("parent_id");
    const parentId = parentIdParam && parentIdParam.trim() ? parentIdParam.trim() : null;
    const searchQuery = searchParams.get("q");
    const starredOnly = searchParams.get("starred") === "true";
    const trashedOnly = searchParams.get("trashed") === "true";
    const sharedOnly = searchParams.get("shared") === "true";
    const allFilesOnly = searchParams.get("all_files") === "true";

    console.warn(`[Drive Files GET] params: projectId=${projectId}, parentId=${parentId}, allFiles=${allFilesOnly}, starred=${starredOnly}, trashed=${trashedOnly}, shared=${sharedOnly}`);

    let user = null;
    const authHeader = request.headers.get("authorization");
    console.warn(`[Drive Files GET] authHeader present: ${!!authHeader}, starts with Bearer: ${authHeader?.startsWith("Bearer ")}`);

    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "").trim();
      try {
        const { createClient: createSupabaseClient } = await import("@supabase/supabase-js");
        const supabaseClient = createSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );
        const { data: { user: tokenUser }, error: tokenError } = await supabaseClient.auth.getUser(token);
        if (!tokenError && tokenUser) {
          user = tokenUser;
          console.warn(`[Drive Files GET] Auth OK via Bearer, user=${tokenUser.email}`);
        } else {
          console.warn(`[Drive Files GET] Bearer token rejected: ${tokenError?.message}`);
        }
      } catch (tokenAuthError) {
        console.warn('[Drive Files GET] Bearer token auth failed, trying cookies:', tokenAuthError);
      }
    }

    if (!user) {
      try {
        const supabase = await createClient();
        console.log('[Drive Files GET] Attempting cookie-based authentication...');
        const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();

        if (authError) {
          console.error('[Drive Files GET] Cookie-based auth error:', {
            message: authError.message,
            status: authError.status,
            name: authError.name
          });
        }

        if (authError || !cookieUser) {
          console.error('[Drive Files GET] Cookie-based auth failed:', authError?.message || 'No user');
          return NextResponse.json({
            error: "Unauthorized",
            details: authError?.message || "No authenticated user found"
          }, { status: 401 });
        }
        user = cookieUser;
        console.log('[Drive Files GET] Authenticated via cookies, user:', user.email);
      } catch (authError: any) {
        if (authError?.code === 'UND_ERR_CONNECT_TIMEOUT' ||
          authError?.cause?.code === 'UND_ERR_CONNECT_TIMEOUT' ||
          authError?.message?.includes('timeout') ||
          authError?.message?.includes('fetch failed')) {
          console.error('[Drive Files GET] Supabase connection timeout:', authError.message);
          return NextResponse.json({ error: "Authentication service unavailable" }, { status: 503 });
        }
        console.error('[Drive Files GET] Auth error:', authError?.message || authError);
        return NextResponse.json({
          error: "Unauthorized",
          details: authError?.message || "Authentication failed"
        }, { status: 401 });
      }
    }

    // Use shared project access helper so membership checks are consistent.
    const accessResult = await ensureProjectAccess(projectId, user.id);
    if ("error" in accessResult) {
      console.warn(`[Drive Files GET] Project access denied for user=${user.email}, project=${projectId}`);
      return accessResult.error;
    }

    const access = accessResult.ok;
    const serviceClient = createServiceClient();

    if (!access.isOwner) {
      const perms = access.permissions ?? {};
      if ((perms as any).drive_view_files !== true) {
        return NextResponse.json(
          { error: "You do not have permission to view drive files" },
          { status: 403 }
        );
      }
    }

    console.log(`[Drive Files GET] Query parameters:`, {
      projectId,
      parentId: parentId || null,
      searchQuery: searchQuery || null,
      sharedOnly,
      usingServiceClient: true
    });

    // Shared section root: flat aggregate of shared folders + documents.
    // When parent_id is set (navigating inside a shared folder), fall through to the normal
    // folder listing below so children are returned after the same access check.
    if (sharedOnly && !parentId) {
      // 1) Folders shared with the current user (drive_folder_permissions)
      const { data: permRows, error: permError } = await serviceClient
        .from("drive_folder_permissions")
        .select("folder_id")
        .eq("project_id", projectId)
        .or(`user_id.eq.${user.id},user_id.is.null`);

      const folderIds = [...new Set(
        (permRows as { folder_id: string }[] || [])
          .map((r) => r.folder_id)
          .filter(Boolean)
      )];

      let sharedFolders: Record<string, unknown>[] = [];
      if (!permError && folderIds.length > 0) {
        const { data: sharedFolderFiles, error: sharedFolderError } = await serviceClient
          .from("drive_files")
          .select(`
            id,
            name,
            type,
            mime_type,
            size,
            storage_path,
            uploaded_by,
            starred,
            trashed,
            metadata,
            created_at,
            updated_at,
            parent_id
          `)
          .eq("project_id", projectId)
          .eq("type", "folder")
          .eq("trashed", false)
          .in("id", folderIds)
          .order("type", { ascending: true })
          .order("name", { ascending: true });

        if (!sharedFolderError && sharedFolderFiles) {
          sharedFolders = sharedFolderFiles as Record<string, unknown>[];
        }
      }

      // 2) Documents explicitly shared with or by the user via document_shares
      const userEmailLower =
        user.email && typeof user.email === "string"
          ? String(user.email).toLowerCase()
          : null;

      const { data: docShareRows } = await serviceClient
        .from("document_shares")
        .select("document_id, invited_by, user_id, email");

      const docIds = new Set<string>();
      (docShareRows || []).forEach((row: any) => {
        if (!row?.document_id) return;
        const rowEmailLower =
          row.email && typeof row.email === "string"
            ? (row.email as string).toLowerCase()
            : null;

        if (
          row.user_id === user.id ||
          row.invited_by === user.id ||
          (userEmailLower && rowEmailLower === userEmailLower)
        ) {
          docIds.add(row.document_id as string);
        }
      });

      // 3) Documents shared via link / project-wide (share_mode)
      //    These should also surface in the "Shared" view, even if there is
      //    no individual row in document_shares for the current user.
      const { data: shareModeDocs } = await serviceClient
        .from("drive_files")
        .select("id, share_mode")
        .eq("project_id", projectId)
        .eq("type", "doc")
        .eq("trashed", false)
        .in("share_mode", ["project", "public"] as any);

      (shareModeDocs || []).forEach((file: any) => {
        if (file?.id) {
          docIds.add(file.id as string);
        }
      });

      let sharedDocs: Record<string, unknown>[] = [];
      if (docIds.size > 0) {
        const { data: sharedDocFiles, error: sharedDocError } = await serviceClient
          .from("drive_files")
          .select(`
            id,
            name,
            type,
            mime_type,
            size,
            storage_path,
            uploaded_by,
            starred,
            trashed,
            metadata,
            created_at,
            updated_at,
            parent_id
          `)
          .eq("project_id", projectId)
          .eq("trashed", false)
          .in("id", Array.from(docIds));

        if (!sharedDocError && sharedDocFiles) {
          sharedDocs = (sharedDocFiles as Record<string, unknown>[]).map((file) => ({
            ...file,
            url: null as string | null,
          }));
        }
      }

      const combined = [...sharedFolders, ...sharedDocs];
      if (combined.length === 0) {
        return NextResponse.json({ files: [], folderSharePermission: null });
      }

      const filesWithMeta = combined.map((file) => ({
        ...file,
        url: (file as any).url ?? null,
        shared: true,
      }));

      const uploaderIds = [...new Set(
        filesWithMeta
          .map((f: Record<string, unknown>) => f.uploaded_by as string | undefined)
          .filter(Boolean)
      )] as string[];

      let userMap = new Map<string, { full_name?: string | null; email?: string | null }>();
      if (uploaderIds.length > 0) {
        const { data: users } = await serviceClient
          .from("users")
          .select("id, full_name, email")
          .in("id", uploaderIds);
        userMap = new Map(
          (users || []).map(
            (u: { id: string; full_name?: string | null; email?: string | null }) => [u.id, u],
          ),
        );
      }

      const displayName = (u: { full_name?: string | null; email?: string | null } | undefined) =>
        (u?.full_name as string) || (u?.email as string)?.split("@")[0] || null;

      const enriched = filesWithMeta.map((file: Record<string, unknown>) => {
        const u = file.uploaded_by ? userMap.get(String(file.uploaded_by)) : undefined;
        const name = u ? displayName(u) : null;
        return {
          ...file,
          owner: name ?? undefined,
          uploader: u ? { full_name: u.full_name ?? undefined, email: u.email ?? undefined } : undefined,
        };
      });

      return NextResponse.json({ files: enriched, folderSharePermission: null });
    }

    // When listing a specific folder, verify the current user can access it (direct share or inherited)
    const normalizedParentId = parentId && parentId.trim() ? parentId.trim() : null;
    let folderSharePermission: Awaited<ReturnType<typeof getEffectiveFolderShareLevel>> = null;
    if (normalizedParentId) {
      const canAccess = await userHasInheritedFolderAccess(
        serviceClient,
        projectId,
        user.id,
        normalizedParentId,
      );
      if (!canAccess) {
        return NextResponse.json({ files: [], folderSharePermission: null });
      }
      folderSharePermission = await getEffectiveFolderShareLevel(
        serviceClient,
        projectId,
        user.id,
        normalizedParentId,
      );
    }

    let query = serviceClient
      .from("drive_files")
      .select(`
        id,
        name,
        type,
        mime_type,
        size,
        storage_path,
        uploaded_by,
        starred,
        trashed,
        metadata,
        created_at,
        updated_at,
        parent_id,
        share_token,
        share_mode
      `)
      .eq("project_id", projectId);

    if (trashedOnly) {
      query = query.eq("trashed", true).eq("uploaded_by", user.id);
      console.log(`[Drive Files GET] Filtering for trashed files only (own)`);
    } else {
      query = query.eq("trashed", false);
      if (allFilesOnly) {
        query = query.eq("type", "file").eq("uploaded_by", user.id);
        console.log(`[Drive Files GET] All files (own only)`);
      } else if (starredOnly) {
        query = query.eq("starred", true).eq("type", "file").eq("uploaded_by", user.id);
        console.log(`[Drive Files GET] Filtering for starred files only (own)`);
      } else if (searchQuery && searchQuery.trim()) {
        query = query
          .ilike("name", `%${searchQuery.trim()}%`)
          .eq("uploaded_by", user.id)
          .limit(80);
        console.log(`[Drive Files GET] Search (own files only)`);
      } else if (normalizedParentId) {
        query = query.eq("parent_id", normalizedParentId);
        console.log(`[Drive Files GET] Filtering by parent_id: ${normalizedParentId}`);
      } else {
        query = query.is("parent_id", null).eq("uploaded_by", user.id);
        console.log(`[Drive Files GET] Root files (own only)`);
      }
    }

    query = query.order("type", { ascending: true }).order("name", { ascending: true });

    const { data: files, error } = await query;

    if (error) {
      console.error("[Drive Files GET] Error fetching files:", error);
      console.error("[Drive Files GET] Query details:", {
        projectId,
        parentId,
        errorMessage: error.message,
        errorCode: error.code,
        errorDetails: error.details
      });
      return NextResponse.json({ error: "Failed to fetch files" }, { status: 500 });
    }

    console.warn(`[Drive Files GET] Query returned ${files?.length ?? 0} files for user=${user.email}, project=${projectId}`);
    if (!files || files.length === 0) {
      console.warn(`[Drive Files GET] No files found - running debug query...`);
      const { data: debugFiles, error: debugError } = await serviceClient
        .from("drive_files")
        .select("id, name, project_id, parent_id, trashed, type")
        .eq("project_id", projectId);

      if (!debugError && debugFiles) {
        console.log(`[Drive Files GET] Debug: Found ${debugFiles.length} total files for project (including trashed):`, {
          allFiles: debugFiles.map(f => ({
            id: f.id,
            name: f.name,
            parent_id: f.parent_id,
            trashed: f.trashed,
            type: f.type
          })),
          nonTrashed: debugFiles.filter(f => !f.trashed).length,
          matchingParent: parentId
            ? debugFiles.filter(f => f.parent_id === parentId && !f.trashed).length
            : debugFiles.filter(f => !f.parent_id && !f.trashed).length
        });
      } else if (debugError) {
        console.error(`[Drive Files GET] Debug query error:`, debugError);
      }
    }

    // Determine which folders are shared so UI can show Share/Unshare correctly
    const folderIds = (files || [])
      .filter((f: any) => f.type === "folder")
      .map((f: any) => f.id);
    let sharedFolderIds = new Set<string>();
    if (folderIds.length > 0) {
      const { data: permRows } = await serviceClient
        .from("drive_folder_permissions")
        .select("folder_id")
        .eq("project_id", projectId)
        .in("folder_id", folderIds);
      sharedFolderIds = new Set(
        (permRows || []).map((r: any) => r.folder_id).filter(Boolean)
      );
    }

    // Return list without signed URLs for speed; clients get URL on demand via GET /files/[fileId]?url=1
    const filesWithMeta = (files || []).map((file: Record<string, unknown>) => ({
      ...file,
      url: null as string | null,
      shared:
        (file.type as string | undefined) === "folder"
          ? sharedFolderIds.has(String(file.id))
          : (file as any).shared ?? false,
    }));

    const uploaderIds = [...new Set(
      filesWithMeta.map((f: Record<string, unknown>) => f.uploaded_by as string | undefined).filter(Boolean)
    )] as string[];
    let userMap = new Map<string, { full_name?: string | null; email?: string | null }>();
    if (uploaderIds.length > 0) {
      const { data: users } = await serviceClient
        .from("users")
        .select("id, full_name, email")
        .in("id", uploaderIds);
      userMap = new Map(
        (users || []).map((u: { id: string; full_name?: string | null; email?: string | null }) => [u.id, u])
      );
    }
    const displayName = (u: { full_name?: string | null; email?: string | null } | undefined) =>
      (u?.full_name as string) || (u?.email as string)?.split("@")[0] || null;
    const enriched = filesWithMeta.map((file: Record<string, unknown>) => {
      const u = file.uploaded_by ? userMap.get(String(file.uploaded_by)) : undefined;
      const name = u ? displayName(u) : null;
      return {
        ...file,
        owner: name ?? undefined,
        uploader: u ? { full_name: u.full_name ?? undefined, email: u.email ?? undefined } : undefined,
      };
    });

    return NextResponse.json({
      files: enriched,
      folderSharePermission: normalizedParentId ? folderSharePermission : null,
    });
  } catch (error) {
    console.error("Error in drive files GET:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId } = await context.params;

    let user = null;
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
        if (!tokenError && tokenUser) {
          user = tokenUser;
        }
      } catch (tokenAuthError) {
      }
    }

    if (!user) {
      const supabase = await createClient();
      const { data: { user: cookieUser }, error: authError } = await supabase.auth.getUser();
      if (authError || !cookieUser) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      user = cookieUser;
    }

    // Use shared project access helper and permissions instead of duplicating queries.
    const accessResult = await ensureProjectAccess(projectId, user.id);
    if ("error" in accessResult) return accessResult.error;

    const access = accessResult.ok;
    const serviceClient = createServiceClient();

    if (!access.isOwner) {
      const perms = access.permissions ?? {};
      if ((perms as any).drive_upload_files !== true) {
        return NextResponse.json(
          { error: "You do not have permission to upload files" },
          { status: 403 }
        );
      }
    }

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const parentIdParam = formData.get("parent_id") as string | null;
    const parentId = parentIdParam && parentIdParam.trim() ? parentIdParam.trim() : null;

    if (parentId && !access.isOwner) {
      const canAccessParent = await userHasInheritedFolderAccess(
        serviceClient,
        projectId,
        user.id,
        parentId,
      );
      if (!canAccessParent) {
        return NextResponse.json({ error: "You do not have access to that folder" }, { status: 403 });
      }
      const uploadCap = await getEffectiveFolderShareLevel(
        serviceClient,
        projectId,
        user.id,
        parentId,
      );
      if (!levelAllowsUpload(uploadCap)) {
        return NextResponse.json(
          { error: "Folder share does not allow uploading here" },
          { status: 403 },
        );
      }
    }

    console.log(`[Drive Files POST] Uploading file:`, {
      fileName: file.name,
      fileSize: file.size,
      parentId: parentId,
      projectId: projectId
    });

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const maxFileSizeBytes = getDriveMaxFileSizeBytesServer();
    if (file.size > maxFileSizeBytes) {
      return NextResponse.json(
        {
          error: "File too large for this project.",
          code: "FILE_TOO_LARGE",
          limitBytes: maxFileSizeBytes,
        },
        { status: 400 }
      );
    }

    const { data: storageData } = await serviceClient
      .from("drive_files")
      .select("size")
      .eq("project_id", projectId)
      .eq("trashed", false);

    const usedBytes = (storageData || []).reduce((sum, f) => sum + (f.size || 0), 0);
    const storageCapBytes = getDriveProjectStorageCapBytes();

    if (usedBytes + file.size > storageCapBytes) {
      return NextResponse.json(
        {
          error: "Storage limit reached",
          code: "STORAGE_LIMIT_EXCEEDED",
          message: "You're out of storage. Free up space or add more storage."
        },
        { status: 413 }
      );
    }

    // Detect text files that should be converted to kdocs
    const TEXT_EXTENSIONS = [".txt", ".md", ".markdown", ".text"];
    const isTextFile =
      file.type === "text/plain" ||
      file.type === "text/markdown" ||
      TEXT_EXTENSIONS.some((ext) => file.name.toLowerCase().endsWith(ext));

    if (isTextFile) {
      // Convert text file to a kloudboard document
      const textContent = await file.text();
      const paragraphs = textContent.split(/\n/).map((line) => {
        if (line.trim() === "") {
          return { type: "paragraph" as const, content: [] as never[] };
        }
        return {
          type: "paragraph" as const,
          content: [{ type: "text" as const, text: line }],
        };
      });

      const documentContent = {
        type: "doc",
        content: paragraphs.length > 0 ? paragraphs : [{ type: "paragraph" }],
      };

      // Strip the text extension and add .kdoc
      const extPattern = new RegExp(`(${TEXT_EXTENSIONS.map(e => e.replace(".", "\\.")).join("|")})$`, "i");
      const baseName = file.name.replace(extPattern, "");
      const docName = `${baseName}.kdoc`;

      console.log(`[Drive Files POST] Converting text file to kdoc:`, {
        originalName: file.name,
        docName,
        paragraphs: paragraphs.length,
        projectId,
      });

      const docToken = `rv-${crypto.randomUUID().slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      const { data: driveFile, error: dbError } = await serviceClient
        .from("drive_files")
        .insert({
          project_id: projectId,
          parent_id: parentId || null,
          name: docName,
          type: "doc",
          mime_type: "application/kloudboard.document",
          size: file.size,
          storage_path: null,
          uploaded_by: user.id,
          trashed: false,
          document_content: documentContent,
          share_token: docToken,
          share_mode: "private",
        })
        .select()
        .single();

      if (dbError) {
        console.error("[Drive Files POST] Error creating doc record:", dbError);
        return NextResponse.json({ error: "Failed to create document" }, { status: 500 });
      }

      return NextResponse.json({ file: driveFile }, { status: 201 });
    }

    const timestamp = Date.now();
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const storagePath = `${projectId}/${timestamp}_${sanitizedName}`;

    const fileBuffer = await fileToBuffer(file);

    if (isB2Configured()) {
      try {
        await uploadToB2(
          B2_BUCKETS.DRIVE_FILES,
          storagePath,
          fileBuffer,
          file.type,
          { skipTypeValidation: true }
        );
      } catch (uploadError: unknown) {
        const message = uploadError instanceof Error ? uploadError.message : "";
        const isConfigError =
          typeof message === "string" &&
          (message.includes("Missing B2 configuration") || message.includes("NEXT_PUBLIC_B2_"));
        console.error("Error uploading file to B2:", uploadError);
        return NextResponse.json(
          {
            error: isConfigError
              ? "Upload storage is not configured. Set NEXT_PUBLIC_B2_ENDPOINT, NEXT_PUBLIC_B2_APPLICATION_KEY_ID, and NEXT_PUBLIC_B2_APPLICATION_KEY in .env."
              : "Failed to upload file",
            code: isConfigError ? "UPLOAD_NOT_CONFIGURED" : undefined,
          },
          { status: isConfigError ? 503 : 500 },
        );
      }
    } else {
      try {
        await writeDriveFile(storagePath, fileBuffer);
      } catch (localErr) {
        console.error("Error writing file to local drive-storage:", localErr);
        return NextResponse.json(
          { error: "Failed to save file to local storage" },
          { status: 500 },
        );
      }
    }

    console.log(`[Drive Files POST] Inserting file record:`, {
      project_id: projectId,
      parent_id: parentId || null,
      name: file.name,
      size: file.size,
      storage_path: storagePath,
      uploaded_by: user.id
    });

    const reviewToken = `rv-${crypto.randomUUID().slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const { data: driveFile, error: dbError } = await serviceClient
      .from("drive_files")
      .insert({
        project_id: projectId,
        parent_id: parentId || null,
        name: file.name,
        type: "file",
        mime_type: file.type,
        size: file.size,
        storage_path: storagePath,
        uploaded_by: user.id,
        trashed: false,
        share_token: reviewToken,
        share_mode: "private",
      })
      .select()
      .single();

    if (dbError) {
      console.error("[Drive Files POST] Error creating file record:", dbError);
      if (isB2Configured()) {
        const { deleteFromB2 } = await import("@/lib/b2/client");
        await deleteFromB2(B2_BUCKETS.DRIVE_FILES, storagePath).catch(() => {});
      } else {
        await deleteDriveFile(storagePath).catch(() => {});
      }
      return NextResponse.json({ error: "Failed to create file record" }, { status: 500 });
    }

    console.log(`[Drive Files POST] File record created successfully:`, {
      id: driveFile?.id,
      name: driveFile?.name,
      project_id: driveFile?.project_id,
      parent_id: driveFile?.parent_id
    });

    // For uploads from the Drive UI we don't need a signed URL immediately.
    // The client will fetch URLs on demand via GET /drive/files/[fileId]?url=1.
    // Skipping the verification query and signed URL generation makes the API
    // return faster so the "Uploading…" state is shorter.
    return NextResponse.json({
      file: { ...driveFile, url: null },
    }, { status: 201 });
  } catch (error) {
    console.error("Error in drive files POST:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
