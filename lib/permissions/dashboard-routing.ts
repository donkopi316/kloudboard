import type { PermissionKey } from "@/lib/permissions/types";

/**
 * Returns the first dashboard route the user has permission to access.
 * If no dashboard sections are accessible, returns null.
 */
export function getFirstAccessibleDashboardRoute(
  can: (key: PermissionKey) => boolean,
  currentProjectId: string | null,
): string | null {
  // Dashboard home (only useful if caller hasn't already checked)
  if (can("page_dashboard")) {
    return "/dashboard";
  }

  if (can("page_chat")) {
    return "/chat";
  }

  if (can("page_board")) {
    return "/board";
  }

  if (can("page_calendar")) {
    return "/calendar";
  }

  if (
    can("page_drive") &&
    (can("drive_view_files") || can("drive_upload_files"))
  ) {
    return currentProjectId
      ? `/projects/${currentProjectId}/drive`
      : "/drive";
  }

  if (can("page_economy")) {
    return "/economy";
  }

  if (can("page_settings")) {
    return "/settings";
  }

  return null;
}

