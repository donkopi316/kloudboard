import { createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { fromDbPermissions } from "@/lib/permissions/legacy-compat";
import type { Permissions } from "@/lib/permissions/types";
import { OWNER_DEFAULTS } from "@/lib/permissions/defaults";

export type ProjectAccess = {
  isOwner: boolean;
  /** Resolved permissions (legacy format converted to new keys). */
  permissions: Partial<Permissions> | null;
};

function isLegacyFormat(obj: Record<string, unknown>): boolean {
  return "can_view_videos" in obj || "can_view_dashboard" in obj;
}

function resolvePermissions(raw: Record<string, unknown> | null): Partial<Permissions> | null {
  if (!raw || typeof raw !== "object") return null;
  if (isLegacyFormat(raw as Record<string, unknown>)) {
    return fromDbPermissions(raw as Parameters<typeof fromDbPermissions>[0]);
  }
  return raw as Partial<Permissions>;
}

/**
 * Ensures the user is authenticated and a project member.
 * Returns project access (owner + resolved permissions) or an error response.
 * Use hasBoardPermission(access, key) to check board_* keys.
 */
export async function ensureProjectAccess(
  projectId: string,
  userId: string
): Promise<{ error: NextResponse } | { ok: ProjectAccess }> {
  const service = createServiceClient();
  const [projectResult, membershipResult] = await Promise.all([
    service
      .from("projects")
      .select("user_id")
      .eq("id", projectId)
      .maybeSingle(),
    service
      .from("project_members")
      .select("permissions, role_tier")
      .eq("project_id", projectId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const { data: project, error: projectError } = projectResult;
  if (projectError || !project) {
    return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };
  }

  const { data: membership } = membershipResult;
  const isOwner = project.user_id === userId;
  const isMember = !!membership;
  if (!isOwner && !isMember) {
    return { error: NextResponse.json({ error: "Not a project member" }, { status: 403 }) };
  }

  const raw = (membership?.permissions as Record<string, unknown> | null) ?? null;
  const roleTier = ((membership as any)?.role_tier as string) || "member";
  // Non-guest members with no explicit permissions get full access defaults
  const permissions = raw
    ? resolvePermissions(raw)
    : (isMember && roleTier !== "guest" ? { ...OWNER_DEFAULTS } : null);
  return { ok: { isOwner, permissions } };
}

/** Check a board permission (e.g. board_manage_stages). Owners always have access. */
export function hasBoardPermission(
  access: ProjectAccess,
  key: keyof Permissions
): boolean {
  if (access.isOwner) return true;
  return access.permissions?.[key] === true;
}
