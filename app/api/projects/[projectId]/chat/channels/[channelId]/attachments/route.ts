import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import {
  B2_BUCKETS,
  uploadToB2,
  getPublicUrl,
  fileToBuffer,
} from "@/lib/b2/client";

const BACKEND_BASE =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.BACKEND_URL ||
  "http://localhost:5000";

function getBackendUrl(): string {
  return BACKEND_BASE.replace(/\/$/, "").replace(/\/api\/?$/, "");
}

const MAX_FILE_SIZE = 100 * 1024 * 1024;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; channelId: string }> }
) {
  try {
    const { projectId, channelId } = await context.params;

    let user: { id: string } | null = null;
    let accessToken: string | null = null;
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
        if (!tokenError && tokenUser) {
          user = tokenUser;
          accessToken = token;
        }
      } catch {
        // ignore
      }
    }

    if (!user) {
      const supabase = await createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      user = session.user;
      accessToken = session.access_token ?? null;
    }

    // Use service client for membership check so RLS does not block reading project_members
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

    if (projectError || !project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const isOwner = project.user_id === user.id;
    const isMember = !!membership;
    if (!isOwner && !isMember) {
      return NextResponse.json(
        { error: "Not a project member" },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File too large. Maximum size is 100MB." },
        { status: 400 }
      );
    }

    const fileName = file.name || "file";
    const sanitizedName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const key = `${projectId}/${channelId}/${user.id}/${Date.now()}-${sanitizedName}`;

    const fileBuffer = await fileToBuffer(file);
    const contentType = file.type || "application/octet-stream";

    try {
      await uploadToB2(
        B2_BUCKETS.CHAT_ATTACHMENTS,
        key,
        fileBuffer,
        contentType,
        { skipTypeValidation: false }
      );
    } catch (uploadError) {
      console.error("[Chat attachments] B2 upload error:", uploadError);
      return NextResponse.json(
        { error: "Failed to upload file" },
        { status: 500 }
      );
    }

    const publicUrl = getPublicUrl(B2_BUCKETS.CHAT_ATTACHMENTS, key);
    const backendUrl = `${getBackendUrl()}/api/projects/${projectId}/chat/messages`;
    const headers: HeadersInit = {
      "Content-Type": "application/json",
    };
    if (accessToken) {
      headers["Authorization"] = `Bearer ${accessToken}`;
    }

    const createRes = await fetch(backendUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        channelId,
        content: `📎 ${fileName}`,
        attachments: [publicUrl],
      }),
    });

    if (!createRes.ok) {
      const errText = await createRes.text();
      console.error("[Chat attachments] Backend create message failed:", errText);
      let message = "Failed to create message";
      try {
        const errJson = JSON.parse(errText);
        message = errJson.message || errJson.error || message;
      } catch {
        if (errText && errText.length < 200) message = errText;
      }
      return NextResponse.json(
        { error: message },
        { status: createRes.status }
      );
    }

    const created = await createRes.json();
    return NextResponse.json(created);
  } catch (error) {
    console.error("[Chat attachments] Error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
