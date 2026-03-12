import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import {
  B2_BUCKETS,
  uploadToB2,
  getSignedDownloadUrl,
  fileToBuffer,
} from "@/lib/b2/client";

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
    const foldersOnly = searchParams.get("folders_only") === "true";
    const allItems = searchParams.get("all") === "true";

    console.log(`[Drive Files GET] Request params:`, {
      projectId,
      parentId,
      searchQuery,
      starredOnly,
      trashedOnly,
      url: request.url
    });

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
          console.log('[Drive Files GET] Authenticated via Bearer token');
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

    // Use service client for membership check so RLS does not block invited members
    // (e.g. project_members row inserted by backend on invite accept).
    const serviceClient = createServiceClient();

    const { data: membership } = await serviceClient
      .from("project_members")
      .select("id")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: project, error: projectError } = await serviceClient
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (projectError) {
      console.error("Error checking project:", projectError);
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const isOwner = project.user_id === user.id;
    const isMember = !!membership;

    if (!isOwner && !isMember) {
      return NextResponse.json({ error: "Not a project member" }, { status: 403 });
    }

    // For non-owners: check drive permissions and detect guest file restrictions
    let guestFileIds: string[] | null = null;
    let guestFolderIds: string[] | null = null;
    if (!isOwner && membership) {
      const { data: memberRow } = await serviceClient
        .from("project_members")
        .select("permissions, role_tier")
        .eq("project_id", projectId)
        .eq("user_id", user.id)
        .maybeSingle();
      const perms = (memberRow?.permissions as Record<string, any> | null) ?? {};
      if (perms.drive_view_files !== true) {
        return NextResponse.json({ error: "You do not have permission to view drive files" }, { status: 403 });
      }
      // Guests can only see files/folders explicitly granted to them
      if (memberRow?.role_tier === "guest") {
        guestFileIds = Array.isArray(perms.guest_file_ids) ? perms.guest_file_ids : [];
        guestFolderIds = Array.isArray(perms.guest_folder_ids) ? perms.guest_folder_ids : [];
      }
    }

    console.log(`[Drive Files GET] Query parameters:`, {
      projectId,
      parentId: parentId || null,
      searchQuery: searchQuery || null,
      usingServiceClient: true
    });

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

    if (allItems) {
      query = query.eq("trashed", false);
      console.log(`[Drive Files GET] Returning all files and folders`);
    } else if (foldersOnly) {
      query = query.eq("trashed", false).eq("type", "folder");
      console.log(`[Drive Files GET] Filtering for all folders only`);
    } else if (trashedOnly) {
      query = query.eq("trashed", true);
      console.log(`[Drive Files GET] Filtering for trashed files only`);
    } else {
      query = query.eq("trashed", false);
      if (starredOnly) {
        query = query.eq("starred", true);
        query = query.eq("type", "file");
        console.log(`[Drive Files GET] Filtering for starred files only`);
      } else if (searchQuery && searchQuery.trim()) {
        query = query.ilike("name", `%${searchQuery.trim()}%`);
        query = query.eq("type", "file");
        query = query.limit(80);
      } else {
        const normalizedParentId = parentId && parentId.trim() ? parentId.trim() : null;
        if (normalizedParentId) {
          query = query.eq("parent_id", normalizedParentId);
          console.log(`[Drive Files GET] Filtering by parent_id: ${normalizedParentId}`);
        } else {
          query = query.is("parent_id", null);
          console.log(`[Drive Files GET] Filtering for root files (parent_id is null)`);
        }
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

    if (!files || files.length === 0) {
      console.log(`[Drive Files GET] No files found - running debug query...`);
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

    // Guest file filtering: only show files/folders explicitly granted
    let filteredFiles = files || [];
    if (guestFileIds !== null || guestFolderIds !== null) {
      const allowedIds = new Set([...(guestFileIds || []), ...(guestFolderIds || [])]);
      filteredFiles = filteredFiles.filter((f: any) => allowedIds.has(f.id));
    }

    // Return list without signed URLs for speed; clients get URL on demand via GET /files/[fileId]?url=1
    const filesWithMeta = filteredFiles.map((file: Record<string, unknown>) => ({
      ...file,
      url: null as string | null,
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

    return NextResponse.json({ files: enriched });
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

    // Use service client for membership check so RLS does not block invited members
    // (e.g. project_members row inserted by backend on invite accept).
    const serviceClient = createServiceClient();

    const { data: membership } = await serviceClient
      .from("project_members")
      .select("id")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: projectAccess, error: projectAccessError } = await serviceClient
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .single();

    if (projectAccessError) {
      console.error("Error checking project:", projectAccessError);
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const isOwner = projectAccess.user_id === user.id;
    const isMember = !!membership;

    if (!isOwner && !isMember) {
      return NextResponse.json({ error: "Not a project member" }, { status: 403 });
    }

    if (!isOwner && membership) {
      const { data: memberRow } = await serviceClient
        .from("project_members")
        .select("permissions")
        .eq("project_id", projectId)
        .eq("user_id", user.id)
        .maybeSingle();
      const perms = (memberRow?.permissions as Record<string, boolean> | null) ?? {};
      if (perms.drive_upload_files !== true) {
        return NextResponse.json({ error: "You do not have permission to upload files" }, { status: 403 });
      }
    }

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const parentIdParam = formData.get("parent_id") as string | null;
    const parentId = parentIdParam && parentIdParam.trim() ? parentIdParam.trim() : null;

    console.log(`[Drive Files POST] Uploading file:`, {
      fileName: file.name,
      fileSize: file.size,
      parentId: parentId,
      projectId: projectId
    });

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const MAX_FILE_SIZE = 100 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File too large. Maximum size is 100MB." },
        { status: 400 }
      );
    }

    const { data: storageData } = await serviceClient
      .from("drive_files")
      .select("size")
      .eq("project_id", projectId)
      .eq("trashed", false);

    const usedBytes = (storageData || []).reduce((sum, f) => sum + (f.size || 0), 0);
    const DEFAULT_LIMIT = 10 * 1024 * 1024 * 1024;

    if (usedBytes + file.size > DEFAULT_LIMIT) {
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

    try {
      const fileBuffer = await fileToBuffer(file);
      await uploadToB2(
        B2_BUCKETS.DRIVE_FILES,
        storagePath,
        fileBuffer,
        file.type,
        { skipTypeValidation: true }
      );
    } catch (uploadError) {
      console.error("Error uploading file to B2:", uploadError);
      return NextResponse.json({ error: "Failed to upload file" }, { status: 500 });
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
      const { deleteFromB2 } = await import("@/lib/b2/client");
      await deleteFromB2(B2_BUCKETS.DRIVE_FILES, storagePath).catch(() => { });
      return NextResponse.json({ error: "Failed to create file record" }, { status: 500 });
    }

    console.log(`[Drive Files POST] File record created successfully:`, {
      id: driveFile?.id,
      name: driveFile?.name,
      project_id: driveFile?.project_id,
      parent_id: driveFile?.parent_id
    });

    const { data: verifyFile, error: verifyError } = await serviceClient
      .from("drive_files")
      .select("*")
      .eq("id", driveFile.id)
      .single();

    if (verifyError || !verifyFile) {
      console.error("[Drive Files POST] Verification query failed:", verifyError);
    } else {
      console.log(`[Drive Files POST] Verification successful - file exists in DB:`, {
        id: verifyFile.id,
        name: verifyFile.name,
        project_id: verifyFile.project_id,
        parent_id: verifyFile.parent_id,
        trashed: verifyFile.trashed
      });
    }

    const signedUrl = await getSignedDownloadUrl(
      B2_BUCKETS.DRIVE_FILES,
      storagePath,
      3600
    );

    return NextResponse.json({
      file: { ...driveFile, url: signedUrl },
    }, { status: 201 });
  } catch (error) {
    console.error("Error in drive files POST:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
