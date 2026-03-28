import type { SupabaseClient } from "@supabase/supabase-js";

/** Shown when the user is only a member of others' projects and cannot own a new one. */
export const INDEPENDENT_PROJECT_FORBIDDEN_TITLE = "Cannot create a workspace";

export const INDEPENDENT_PROJECT_FORBIDDEN_DESCRIPTION =
  "Team members invited to a project cannot create their own independent workspaces. Ask a project owner if you need a separate workspace.";

export type IndependentProjectCreationEligibility =
  | { allowed: true }
  | { allowed: false; reason: "member_only" | "error"; message?: string };

/**
 * Users who already own at least one project may create more (subject to plan limits elsewhere).
 * Users with no owned projects but at least one `project_members` row are invite-only members — block.
 * Users with no memberships may create their first owned project (direct signup).
 */
export async function getIndependentProjectCreationEligibility(
  supabase: SupabaseClient,
  userId: string,
): Promise<IndependentProjectCreationEligibility> {
  const { count: ownedCount, error: ownedError } = await supabase
    .from("projects")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if (ownedError) {
    return { allowed: false, reason: "error", message: ownedError.message };
  }

  if ((ownedCount ?? 0) > 0) {
    return { allowed: true };
  }

  const { count: memberCount, error: memberError } = await supabase
    .from("project_members")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if (memberError) {
    return { allowed: false, reason: "error", message: memberError.message };
  }

  if ((memberCount ?? 0) > 0) {
    return { allowed: false, reason: "member_only" };
  }

  return { allowed: true };
}

/**
 * Prefer this for UI when the projects list is already loaded (e.g. sidebar).
 * If `userId` is empty, returns false so we do not flash "create" before auth resolves.
 */
export function canCreateIndependentProjectFromProjectList(
  userId: string,
  projects: Array<{ user_id?: string | null }>,
): boolean {
  if (!userId) return false;
  if (projects.some((p) => p.user_id === userId)) return true;
  if (projects.length > 0) return false;
  return true;
}
