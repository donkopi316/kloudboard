import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type WaitlistPayload = {
  email?: string;
  source?: string;
};

const SUPPORTED_SOURCES = new Set(["beta", "beta-page", "landing"]);

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Supabase environment variables are missing" },
      { status: 500 },
    );
  }

  let payload: WaitlistPayload = {};
  try {
    payload = (await request.json()) as WaitlistPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const email = (payload.email || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  const source =
    payload.source && SUPPORTED_SOURCES.has(payload.source)
      ? payload.source
      : "beta";

  try {
    const supabase = createServiceClient();
    const { error } = await supabase.from("waitlist").insert({
      email,
      source,
    });

    if (error) {
      const isDuplicate = error.code === "23505";
      return NextResponse.json(
        { ok: true, duplicate: isDuplicate },
        { status: 200 },
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
