/**
 * Shared user display utilities.
 * Canonical source for display-name and initials logic across the app.
 */

/** Resolve a human-readable name for a user/member record. */
export function getDisplayName(
  member: { full_name?: string | null; email?: string | null },
): string {
  if (member.full_name) return member.full_name;
  if (member.email) return member.email.split("@")[0];
  return "Unknown";
}

/** Derive 1–2 character initials from a name string. */
export function getUserInitials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}
