import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type BetaSignupPayload = {
  email?: string;
  creatorType?: string;
  website?: string;
  teamSize?: string;
  reason?: string;
};

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Supabase environment variables are missing" },
      { status: 500 },
    );
  }

  let payload: BetaSignupPayload = {};
  try {
    payload = (await request.json()) as BetaSignupPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const email = (payload.email || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  try {
    const supabase = createServiceClient();
    const { error } = await supabase.from("beta_signups").insert({
      email,
      creator_type: payload.creatorType?.trim() || null,
      website: payload.website?.trim() || null,
      team_size: payload.teamSize?.trim() || null,
      reason: payload.reason?.trim() || null,
      notified: false,
      added_to_resend_general: false,
      created_at: new Date().toISOString(),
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
