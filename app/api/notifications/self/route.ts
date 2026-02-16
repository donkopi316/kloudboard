import { createClient, createServiceClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

const ALLOWED_TYPES = ["event_created", "meeting_created"] as const;

const RETRY_DELAY_MS = 2000;
const MAX_ATTEMPTS = 3;

function isNetworkError(err: unknown): boolean {
  const msg = toErrorMessage(err);
  return (
    msg.includes("fetch failed") ||
    msg.includes("EAI_AGAIN") ||
    msg.includes("getaddrinfo") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT")
  );
}

function toErrorMessage(err: unknown): string {
  if (err == null) return "Unknown error";
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err && typeof (err as { message: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const authHeader = request.headers.get("authorization");
    let userId: string;
    let accessToken: string | null = null;
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      accessToken = token;
      const { data: { user }, error } = await supabase.auth.getUser(token);
      if (error || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      userId = user.id;
    } else {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      userId = user.id;
      const { data: { session } } = await supabase.auth.getSession();
      accessToken = session?.access_token ?? null;
    }

    const body = await request.json();
    const { type, title, message, link } = body as {
      type?: string;
      title?: string;
      message?: string;
      link?: string | null;
    };

    if (!type || !title || !message) {
      return NextResponse.json(
        { error: "Missing type, title, or message" },
        { status: 400 }
      );
    }
    if (!ALLOWED_TYPES.includes(type as (typeof ALLOWED_TYPES)[number])) {
      return NextResponse.json({ error: "Disallowed notification type" }, { status: 400 });
    }

    const row: Record<string, unknown> = {
      user_id: userId,
      type,
      title,
      message,
    };
    if (link != null && link !== "") row.link = link;

    let insertClient = supabase;
    if (accessToken) {
      insertClient = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          global: { headers: { Authorization: `Bearer ${accessToken}` } },
          auth: { autoRefreshToken: false, persistSession: false },
        }
      );
    }

    let lastError: unknown = null;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const { data, error } = await insertClient
          .from("notifications")
          .insert(row)
          .select("id")
          .single();

        if (!error && data) {
          return NextResponse.json({ id: data.id, created: true });
        }
        if (error && !isNetworkError(error)) {
          lastError = error;
          break;
        }
        lastError = error;
      } catch (e) {
        lastError = e;
        if (!isNetworkError(e) || attempt === MAX_ATTEMPTS) break;
        await sleep(RETRY_DELAY_MS);
      }
      if (attempt < MAX_ATTEMPTS) await sleep(RETRY_DELAY_MS);
    }

    try {
      const service = createServiceClient();
      const { data: serviceData, error: serviceError } = await service
        .from("notifications")
        .insert(row)
        .select("id")
        .single();
      if (!serviceError && serviceData) {
        return NextResponse.json({ id: serviceData.id, created: true });
      }
    } catch {
      // Service role not available or failed
    }

    const errMsg = toErrorMessage(lastError) || "Failed to create notification";
    console.warn("[notifications/self]", errMsg);
    return NextResponse.json(
      { error: errMsg, created: false },
      { status: 200 }
    );
  } catch (e) {
    const errMsg = toErrorMessage(e) || "Internal server error";
    console.warn("[notifications/self]", e);
    return NextResponse.json(
      { error: errMsg, created: false },
      { status: 200 }
    );
  }
}
