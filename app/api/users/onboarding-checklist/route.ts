import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const authHeader = request.headers.get("authorization");
    let authUser: { id: string } | null = null;
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      const { data: { user }, error } = await supabase.auth.getUser(token);
      if (error || !user) {
        return NextResponse.json({ completed_items: [] });
      }
      authUser = user;
    } else {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) {
        return NextResponse.json({ completed_items: [] });
      }
      authUser = user;
    }

    const completed: string[] = ["account_created", "profile_setup"];
    const projectId = request.nextUrl.searchParams.get("projectId")?.trim();

    if (authUser?.id) {
      try {
        const service = createServiceClient();
        const { data: profile, error: profileError } = await service
          .from("users")
          .select("bank_details_completed_at")
          .eq("id", authUser.id)
          .maybeSingle();
        if (!profileError && profile?.bank_details_completed_at) {
          completed.push("add_payout");
        }
      } catch {
        // ignore
      }
    }

    if (projectId) {
      try {
        const service = createServiceClient();
        const { data: project, error: projectError } = await service
          .from("projects")
          .select("id")
          .eq("id", projectId)
          .maybeSingle();
        if (!projectError && project) {
          completed.push("project_created");
          const { count, error: countError } = await service
            .from("project_members")
            .select("*", { count: "exact", head: true })
            .eq("project_id", projectId);
          if (!countError && count != null && count >= 2) {
            completed.push("invite_member");
          }
          const { count: filesCount, error: filesError } = await service
            .from("drive_files")
            .select("*", { count: "exact", head: true })
            .eq("project_id", projectId)
            .eq("type", "file")
            .eq("trashed", false);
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
