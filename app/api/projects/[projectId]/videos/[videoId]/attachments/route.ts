import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { B2_BUCKETS, type B2Bucket, uploadToB2, getSignedDownloadUrl, getPublicUrl, fileToBuffer } from "@/lib/b2/client";

export const maxDuration = 120;

/** Supabase Storage bucket used when B2 is not configured */
const SUPABASE_VIDEO_ATTACHMENTS_BUCKET = "video-attachments";

interface RouteContext {
  params: Promise<{ projectId: string; videoId: string }>;
}

function getServiceClientIfAvailable(): ReturnType<typeof createServiceClient> | null {
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY)
      return createServiceClient();
  } catch {
    // ignore
  }
  return null;
}

type AuthResult =
  | { error: NextResponse }
  | { user: { id: string } };

async function ensureProjectMember(projectId: string, request: NextRequest): Promise<AuthResult> {
  const supabase = await createClient();
  let user: { id: string } | null = null;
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
  return { user };
}

const ALLOWED_ATTACHMENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "application/pdf",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/octet-stream",
]);

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if ("error" in auth) return auth.error;

    const supabase = await createClient();
    const db = getServiceClientIfAvailable() ?? supabase;

    const { data: video } = await db
      .from("videos")
      .select("id")
      .eq("id", videoId)
      .eq("project_id", projectId)
      .single();
    if (!video) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const { data: rows, error } = await db
      .from("video_attachments")
      .select("id, video_id, uploaded_by, name, storage_bucket, storage_key, file_type, file_size, is_cover, created_at")
      .eq("video_id", videoId)
      .order("created_at", { ascending: false });

    if (error) {
      // Table may not exist yet if migration hasn't been run
      const msg = typeof error.message === "string" ? error.message : "";
      const missingTable =
        error.code === "42P01" || msg.includes("does not exist") || msg.includes("relation");
      if (missingTable) {
        return NextResponse.json([]);
      }
      console.error("Error fetching video attachments:", error);
      return NextResponse.json({ error: "Failed to fetch attachments" }, { status: 500 });
    }

    const SIGNED_URL_EXPIRY = 86400;
    const attachments = await Promise.all(
      (rows || []).map(async (row) => {
        let file_url: string;
        if (row.storage_bucket === SUPABASE_VIDEO_ATTACHMENTS_BUCKET) {
          const { data: signed } = await db.storage
            .from(SUPABASE_VIDEO_ATTACHMENTS_BUCKET)
            .createSignedUrl(row.storage_key, SIGNED_URL_EXPIRY);
          file_url = signed?.signedUrl ?? "";
        } else {
          try {
            file_url = await getSignedDownloadUrl(
              row.storage_bucket as B2Bucket,
              row.storage_key,
              SIGNED_URL_EXPIRY
            );
          } catch {
            file_url = getPublicUrl(row.storage_bucket as B2Bucket, row.storage_key);
          }
        }
        return {
          id: row.id,
          video_id: row.video_id,
          uploaded_by: row.uploaded_by,
          name: row.name,
          file_url,
          file_type: row.file_type ?? undefined,
          file_size: row.file_size ?? undefined,
          is_cover: row.is_cover,
          created_at: row.created_at,
        };
      })
    );

    return NextResponse.json(attachments);
  } catch (e) {
    console.error("Error in GET video attachments:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { projectId, videoId } = await context.params;
    const auth = await ensureProjectMember(projectId, request);
    if ("error" in auth) return auth.error;
    const userId = auth.user.id;

    const serviceClient = getServiceClientIfAvailable();
    if (!serviceClient) {
      return NextResponse.json(
        {
          error:
            "Uploads require server configuration. Set SUPABASE_SERVICE_ROLE_KEY in .env.local (Supabase Dashboard → Settings → API → service_role key).",
        },
        { status: 503 }
      );
    }

    const { data: video } = await serviceClient
      .from("videos")
      .select("id")
      .eq("id", videoId)
      .eq("project_id", projectId)
      .single();
    if (!video) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const isFileOrBlob = file != null && typeof file === "object" && ("size" in file && "arrayBuffer" in file);
    if (!isFileOrBlob) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    const fileBlob = file as File | Blob;
    const fileName = file instanceof File ? file.name : "file";
    const fileSize = fileBlob.size;
    const contentType = (file instanceof File ? file.type : null) || "application/octet-stream";
    if (!ALLOWED_ATTACHMENT_TYPES.has(contentType)) {
      return NextResponse.json(
        { error: "File type not allowed. Allowed: images, PDF, text, Word, Excel." },
        { status: 400 }
      );
    }

    const sanitizedName = (fileName || "file").replace(/[^a-zA-Z0-9._-]/g, "_");
    let storage_bucket: string;
    let storage_key: string;

    const buffer = await fileToBuffer(fileBlob);
    const b2Key = `video-attachments/${projectId}/${videoId}/${userId}/${Date.now()}-${sanitizedName}`;
    try {
      const result = await uploadToB2(
        B2_BUCKETS.CHAT_ATTACHMENTS,
        b2Key,
        buffer,
        contentType,
        { skipTypeValidation: true }
      );
      storage_bucket = result.bucket;
      storage_key = result.key;
    } catch (b2Error) {
      const supabasePath = `${projectId}/${videoId}/${userId}/${Date.now()}-${sanitizedName}`;
      let uploadError: { message?: string; statusCode?: string } | null = null;

      const tryUpload = async () =>
        serviceClient.storage
          .from(SUPABASE_VIDEO_ATTACHMENTS_BUCKET)
          .upload(supabasePath, buffer, {
            contentType: contentType || undefined,
            upsert: false,
          });

      let result = await tryUpload();
      uploadError = result.error;

      if (uploadError) {
        const isBucketNotFound =
          uploadError.message?.includes("Bucket not found") ||
          uploadError.message?.includes("bucket") ||
          (uploadError as { statusCode?: string }).statusCode === "404";
        if (isBucketNotFound) {
          const { error: createErr } = await serviceClient.storage.createBucket(
            SUPABASE_VIDEO_ATTACHMENTS_BUCKET,
            { public: false }
          );
          if (!createErr) {
            result = await tryUpload();
            uploadError = result.error;
          }
        }
      }

      if (uploadError) {
        console.error("Supabase Storage upload error:", uploadError);
        return NextResponse.json(
          {
            error: "Failed to upload file. Create a storage bucket named 'video-attachments' in Supabase Dashboard → Storage, or configure B2 (NEXT_PUBLIC_B2_* env vars).",
          },
          { status: 503 }
        );
      }
      storage_bucket = SUPABASE_VIDEO_ATTACHMENTS_BUCKET;
      storage_key = supabasePath;
    }

    let file_url: string;
    try {
      if (storage_bucket === SUPABASE_VIDEO_ATTACHMENTS_BUCKET) {
        const { data: signed } = await serviceClient.storage
          .from(SUPABASE_VIDEO_ATTACHMENTS_BUCKET)
          .createSignedUrl(storage_key, 86400);
        file_url = signed?.signedUrl ?? "";
      } else {
        try {
          file_url = await getSignedDownloadUrl(
            storage_bucket as B2Bucket,
            storage_key,
            86400
          );
        } catch {
          file_url = getPublicUrl(storage_bucket as B2Bucket, storage_key);
        }
      }
    } catch (urlError) {
      console.warn("Signed URL creation failed, using placeholder:", urlError);
      file_url = "";
    }

    const basePayload = {
      video_id: videoId,
      uploaded_by: userId,
      name: fileName || "file",
      storage_bucket,
      storage_key,
      file_type: contentType || null,
      file_size: fileSize ?? null,
      is_cover: false,
    };

    let result = await serviceClient
      .from("video_attachments")
      .insert(basePayload)
      .select("id, video_id, uploaded_by, name, storage_bucket, storage_key, file_type, file_size, is_cover, created_at")
      .single();

    if (result.error && result.error.code === "23502") {
      result = await serviceClient
        .from("video_attachments")
        .insert({ ...basePayload, file_url })
        .select("id, video_id, uploaded_by, name, storage_bucket, storage_key, file_type, file_size, is_cover, created_at")
        .single();
    }

    const insertError = result.error;
    const attachment = result.data;

    if (insertError) {
      console.error("Error inserting video attachment:", insertError);
      const missingTable =
        insertError.code === "42P01" ||
        (typeof insertError.message === "string" && (insertError.message.includes("does not exist") || insertError.message.includes("relation")));
      const missingColumn =
        insertError.code === "PGRST204" ||
        (typeof insertError.message === "string" && insertError.message.includes("Could not find") && insertError.message.includes("column"));
      const nullConstraint = insertError.code === "23502";
      return NextResponse.json(
        {
          error: missingTable
            ? "Video attachments table not found. Run create_video_attachments.sql in Supabase SQL Editor."
            : missingColumn
              ? "Video attachments table is missing storage_bucket/storage_key columns. Run add_video_attachments_storage_columns.sql in Supabase SQL Editor."
              : nullConstraint
                ? "Video attachments table has a NOT NULL column (e.g. file_url) that was not filled. Add file_url to the insert or make the column nullable in Supabase."
                : "Failed to save attachment.",
        },
        { status: missingTable || missingColumn || nullConstraint ? 503 : 500 }
      );
    }

    if (!attachment) {
      return NextResponse.json({ error: "Failed to save attachment." }, { status: 500 });
    }

    return NextResponse.json({
      id: attachment.id,
      video_id: attachment.video_id,
      uploaded_by: attachment.uploaded_by,
      name: attachment.name,
      file_url,
      file_type: attachment.file_type ?? undefined,
      file_size: attachment.file_size ?? undefined,
      is_cover: attachment.is_cover,
      created_at: attachment.created_at,
    });
  } catch (e) {
    console.error("Error in POST video attachments:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
