import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { B2_BUCKETS, abortMultipartUpload } from "@/lib/b2";

interface RouteContext {
  params: Promise<{ projectId: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  await context.params; // consume params

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { uploadId, storagePath } = body as {
    uploadId?: string;
    storagePath?: string;
  };

  if (!uploadId || !storagePath) {
    return NextResponse.json(
      { error: "uploadId and storagePath are required" },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await abortMultipartUpload(B2_BUCKETS.DRIVE_FILES, storagePath, uploadId);
  } catch (err) {
    console.error(
      "[multipart-abort]",
      err instanceof Error ? err.message : err,
    );
  }

  return NextResponse.json({ ok: true });
}
