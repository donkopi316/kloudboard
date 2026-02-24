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
    return "/dashboard/chat";
  }

  if (can("page_board")) {
    return "/dashboard/board";
  }

  if (can("page_calendar")) {
    return "/dashboard/calendar";
  }

  if (
    can("page_drive") &&
    (can("drive_view_files") || can("drive_upload_files"))
  ) {
    return currentProjectId
      ? `/dashboard/projects/${currentProjectId}/drive`
      : "/dashboard/drive";
  }

  if (can("page_economy")) {
    return "/dashboard/economy";
  }

  if (can("page_settings")) {
    return "/dashboard/settings";
  }

  return null;
}

