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

/**
 * Initials for profile-style avatars (Account page + sidebar). Splits on any
 * whitespace so "Don  Kopi" matches two-word handling.
 */
export function getAvatarInitials(nameOrEmail?: string | null): string {
  const raw = (nameOrEmail ?? "").trim();
  const text = raw.length > 0 ? raw : "U";
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return text.substring(0, 2).toUpperCase();
}
