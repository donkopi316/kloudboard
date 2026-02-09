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
    const allFilesOnly = searchParams.get("all_files") === "true";

    console.log(`[Drive Files GET] Request params:`, {
      projectId,
      parentId,
      searchQuery,
      starredOnly,
      trashedOnly,
      allFilesOnly,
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
    
    const supabase = await createClient();

    const { data: membership } = await supabase
      .from("project_members")
      .select("id")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: project, error: projectError } = await supabase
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

    const serviceClient = createServiceClient();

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
        parent_id
      `)
      .eq("project_id", projectId)
      .eq("trashed", trashedOnly);

    if (trashedOnly) {
      console.log(`[Drive Files GET] Filtering for trashed files only`);
    } else if (allFilesOnly) {
      query = query.eq("type", "file");
      console.log(`[Drive Files GET] Filtering for all files (All Uploads)`);
    } else if (starredOnly) {
      query = query.eq("starred", true);
      query = query.eq("type", "file");
      console.log(`[Drive Files GET] Filtering for starred files only`);
    } else if (searchQuery && searchQuery.trim()) {
      query = query.ilike("name", `%${searchQuery.trim()}%`);
      query = query.eq("type", "file");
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

    console.log(`[Drive Files GET] Query result:`, {
      foundCount: files?.length || 0,
      projectId,
      parentId: parentId || 'root',
      searchQuery: searchQuery || null,
      files: files?.map(f => ({ 
        id: f.id, 
        name: f.name, 
        parent_id: f.parent_id,
        type: f.type,
        trashed: f.trashed
      })) || []
    });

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

    const SIGNED_URL_EXPIRY = 86400;
    const filesWithUrls = await Promise.all(
      (files || []).map(async (file) => {
        if (file.type === "folder" || !file.storage_path) {
          return { ...file, url: null };
        }

        try {
          const signedUrl = await getSignedDownloadUrl(
            B2_BUCKETS.DRIVE_FILES,
            file.storage_path,
            SIGNED_URL_EXPIRY
          );
          return { ...file, url: signedUrl };
        } catch (error) {
          console.error("Error generating signed URL:", error);
          return { ...file, url: null };
        }
      })
    );

    return NextResponse.json({ files: filesWithUrls });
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

    const supabase = await createClient();

    const { data: membership } = await supabase
      .from("project_members")
      .select("id")
      .eq("project_id", projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: projectAccess, error: projectAccessError } = await supabase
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

    const serviceClient = createServiceClient();

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const parentIdParam = formData.get("parent_id") as string | null;
    const parentId = parentIdParam && parentIdParam.trim() ? parentIdParam.trim() : null;

    const isBlobLike = file && typeof (file as Blob).arrayBuffer === "function";
    if (!file || !isBlobLike) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const fileName = typeof (file as File).name === "string" ? (file as File).name : "file";
    const fileSize = typeof (file as Blob).size === "number" ? (file as Blob).size : 0;
    const rawType = (file as File).type;
    const mimeType = typeof rawType === "string" && rawType.length > 0 ? rawType : "application/octet-stream";

    console.log(`[Drive Files POST] Uploading file:`, {
      fileName,
      fileSize,
      parentId: parentId ?? null,
      projectId,
    });

    const MAX_FILE_SIZE = 100 * 1024 * 1024;
    if (fileSize > MAX_FILE_SIZE) {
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

    if (usedBytes + fileSize > DEFAULT_LIMIT) {
      return NextResponse.json(
        { 
          error: "Storage limit reached",
          code: "STORAGE_LIMIT_EXCEEDED",
          message: "You're out of storage. Free up space or add more storage."
        },
        { status: 413 }
      );
    }

    const timestamp = Date.now();
    const sanitizedName = fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
    const storagePath = `${projectId}/${timestamp}_${sanitizedName}`;

    try {
      const fileBuffer = await fileToBuffer(file);
      await uploadToB2(
        B2_BUCKETS.DRIVE_FILES,
        storagePath,
        fileBuffer,
        mimeType,
        { skipTypeValidation: true }
      );
    } catch (uploadError) {
      console.error("Error uploading file to B2:", uploadError);
      return NextResponse.json({ error: "Failed to upload file" }, { status: 500 });
    }

    console.log(`[Drive Files POST] Inserting file record:`, {
      project_id: projectId,
      parent_id: parentId ?? null,
      name: fileName,
      size: fileSize,
      storage_path: storagePath,
      uploaded_by: user.id,
    });

    const { data: driveFile, error: dbError } = await serviceClient
      .from("drive_files")
      .insert({
        project_id: projectId,
        parent_id: parentId ?? null,
        name: fileName,
        type: "file",
        mime_type: mimeType,
        size: fileSize,
        storage_path: storagePath,
        uploaded_by: user.id,
        trashed: false,
      })
      .select()
      .single();

    if (dbError) {
      console.error("[Drive Files POST] Error creating file record:", dbError);
      const { deleteFromB2 } = await import("@/lib/b2/client");
      await deleteFromB2(B2_BUCKETS.DRIVE_FILES, storagePath).catch(() => {});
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
    const message = error instanceof Error ? error.message : "Unknown error";
    const stack = error instanceof Error ? error.stack : undefined;
    console.error("[Drive Files POST] Error:", message, stack);
    return NextResponse.json(
      { error: "Internal server error", details: process.env.NODE_ENV === "development" ? message : undefined },
      { status: 500 }
    );
  }
}
