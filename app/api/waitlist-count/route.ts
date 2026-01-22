import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const FALLBACK_COUNT = 247;

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({
      count: FALLBACK_COUNT,
      warning: "Supabase environment variables are missing",
    });
  }

  try {
    const supabase = createServiceClient();
    const { count, error } = await supabase
      .from("waitlist")
      .select("id", { count: "exact", head: true });

    if (error) {
      return NextResponse.json({
        count: FALLBACK_COUNT,
        warning: error.message,
      });
    }

    return NextResponse.json({ count: count ?? FALLBACK_COUNT });
  } catch (error) {
    return NextResponse.json({
      count: FALLBACK_COUNT,
      warning: error instanceof Error ? error.message : "Unknown error",
    });
  }
}
