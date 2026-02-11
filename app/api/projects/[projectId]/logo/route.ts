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

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
];

async function getAuthUser(request: NextRequest): Promise<{
  user: { id: string };
  accessToken: string | null;
} | null> {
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
        return { user: tokenUser, accessToken: token };
      }
    } catch {
      // ignore
    }
  }
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) return null;
  return {
    user: session.user,
    accessToken: session.access_token ?? null,
  };
}

async function checkProjectAccess(
  projectId: string,
  userId: string,
  serviceClient: ReturnType<typeof createServiceClient>
) {
  const { data: membership } = await serviceClient
    .from("project_members")
    .select("id")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();

  const { data: project, error: projectError } = await serviceClient
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();

  if (projectError || !project) {
    return { allowed: false, status: 404 as const, error: "Project not found" };
  }
  const isOwner = project.user_id === userId;
  const isMember = !!membership;
  if (!isOwner && !isMember) {
    return {
      allowed: false,
      status: 403 as const,
      error: "Not a project member",
    };
  }
  return { allowed: true as const };
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const auth = await getAuthUser(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const serviceClient = createServiceClient();
    const access = await checkProjectAccess(projectId, auth.user.id, serviceClient);
    if (!access.allowed) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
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
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        {
          error:
            "Invalid file type. Use JPEG, PNG, WebP, GIF, or SVG.",
        },
        { status: 400 }
      );
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File too large. Maximum size is 5MB." },
        { status: 400 }
      );
    }

    const fileName = file.name || "logo";
    const sanitizedName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const key = `${projectId}/${auth.user.id}/${Date.now()}-${sanitizedName}`;

    const fileBuffer = await fileToBuffer(file);
    const contentType = file.type || "image/png";

    try {
      await uploadToB2(
        B2_BUCKETS.PROJECT_LOGOS,
        key,
        fileBuffer,
        contentType,
        { skipTypeValidation: false }
      );
    } catch (uploadError) {
      console.error("[Project logo] B2 upload error:", uploadError);
      return NextResponse.json(
        { error: "Failed to upload file" },
        { status: 500 }
      );
    }

    const publicUrl = getPublicUrl(B2_BUCKETS.PROJECT_LOGOS, key);
    const backendUrl = `${getBackendUrl()}/api/projects/${projectId}`;
    const headers: HeadersInit = {
      "Content-Type": "application/json",
    };
    if (auth.accessToken) {
      headers["Authorization"] = `Bearer ${auth.accessToken}`;
    }

    const updateRes = await fetch(backendUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify({ logo_url: publicUrl }),
    });

    if (!updateRes.ok) {
      const errText = await updateRes.text();
      console.error("[Project logo] Backend update failed:", errText);
      let message = "Failed to update project logo";
      try {
        const errJson = JSON.parse(errText);
        message = errJson.message || errJson.error || message;
      } catch {
        if (errText && errText.length < 200) message = errText;
      }
      return NextResponse.json(
        { error: message },
        { status: updateRes.status }
      );
    }

    return NextResponse.json({ logo_url: publicUrl });
  } catch (error) {
    console.error("[Project logo] Error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const auth = await getAuthUser(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const serviceClient = createServiceClient();
    const access = await checkProjectAccess(projectId, auth.user.id, serviceClient);
    if (!access.allowed) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status }
      );
    }

    const backendUrl = `${getBackendUrl()}/api/projects/${projectId}`;
    const headers: HeadersInit = {
      "Content-Type": "application/json",
    };
    if (auth.accessToken) {
      headers["Authorization"] = `Bearer ${auth.accessToken}`;
    }

    const updateRes = await fetch(backendUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify({ logo_url: null }),
    });

    if (!updateRes.ok) {
      const errText = await updateRes.text();
      console.error("[Project logo] Backend delete logo failed:", errText);
      return NextResponse.json(
        { error: "Failed to remove logo" },
        { status: updateRes.status }
      );
    }

    return NextResponse.json({ logo_url: null });
  } catch (error) {
    console.error("[Project logo] Error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
