import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

/** True when profile onboarding includes a saved timezone + weekly availability (matches PATCH /users/profile-onboarding). */
function hasAvailabilityOnboarding(profileOnboarding: unknown): boolean {
  if (!profileOnboarding || typeof profileOnboarding !== "object") {
    return false;
  }
  const po = profileOnboarding as Record<string, unknown>;
  const tz = po.timezone;
  if (typeof tz !== "string" || !tz.trim()) {
    return false;
  }
  const av = po.availability;
  if (!av || typeof av !== "object" || Array.isArray(av)) {
    return false;
  }
  return Object.keys(av as Record<string, unknown>).length > 0;
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const authHeader = request.headers.get("authorization");
    let authUser: { id: string } | null = null;

    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser(token);
      if (error || !user) {
        return NextResponse.json({ completed_items: [] });
      }
      authUser = user;
    } else {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (error || !user) {
        return NextResponse.json({ completed_items: [] });
      }
      authUser = user;
    }

    const completed: string[] = ["account_created", "profile_setup"];
    const projectId = request.nextUrl.searchParams.get("projectId")?.trim();

    // Use a single service client for all checklist-related reads
    const service = createServiceClient();

    // ----- User-level checklist items (bank / payout) -----
    if (authUser?.id) {
      try {
        const userId = authUser.id;

        const [profileResult, linkedResult] = await Promise.all([
          service
            .from("users")
            .select(
              "bank_details_completed_at, payout_method, payout_details, profile_onboarding",
            )
            .eq("id", userId)
            .maybeSingle(),
          service
            .from("user_app_ach_linked")
            .select("user_id")
            .eq("user_id", userId)
            .maybeSingle(),
        ]);

        const profile = profileResult.data;
        const profileError = profileResult.error;

        if (
          !profileError &&
          hasAvailabilityOnboarding(
            (profile as { profile_onboarding?: unknown } | null)?.profile_onboarding,
          )
        ) {
          completed.push("set_availability");
        }

        const hasBankCompleted =
          !profileError && !!profile?.bank_details_completed_at;
        const hasPayoutPreference =
          !!(profile as any)?.payout_method ||
          (profile &&
            typeof (profile as any).payout_details === "object" &&
            Object.keys((profile as any).payout_details ?? {}).length > 0);

        const linkedRow = linkedResult.data;
        const linkedError = linkedResult.error;

        if (hasBankCompleted || hasPayoutPreference) {
          completed.push("add_payout");
        } else if (!linkedError && linkedRow) {
          // Fallback: any linked ACH record also counts as "add_payout"
          completed.push("add_payout");
        }
      } catch {
        // ignore user-level checklist errors
      }
    }

    // ----- Project-level checklist items (project created, invite member, upload asset) -----
    if (projectId) {
      try {
        const trimmedId = projectId.trim();

        const [projectResult, membersResult, filesResult] = await Promise.all([
          service
            .from("projects")
            .select("id")
            .eq("id", trimmedId)
            .maybeSingle(),
          service
            .from("project_members")
            .select("*", { count: "exact", head: true })
            .eq("project_id", trimmedId),
          service
            .from("drive_files")
            .select("*", { count: "exact", head: true })
            .eq("project_id", trimmedId)
            .eq("type", "file")
            .eq("trashed", false),
        ]);

        const project = projectResult.data;
        const projectError = projectResult.error;

        if (!projectError && project) {
          completed.push("project_created");

          const membersCount = membersResult.count;
          const membersError = membersResult.error;

          if (!membersError && membersCount != null && membersCount >= 2) {
            completed.push("invite_member");
          }

          const filesCount = filesResult.count;
          const filesError = filesResult.error;

          if (!filesError && filesCount != null && filesCount >= 1) {
            completed.push("upload_asset");
          }
        }
      } catch {
        // keep default completed only
      }
    }

    return NextResponse.json({ completed_items: completed });
  } catch {
    return NextResponse.json({ completed_items: [] });
  }
}
