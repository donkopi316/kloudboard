/** Normalize string fields from Supabase / get-me style user objects. */
function pickString(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t.length > 0 ? t : undefined;
}

/**
 * Viewer profile for UI (avatars, display name). Supabase OAuth often stores the picture in
 * `user_metadata.picture`; our DB-backed activity uses `avatar_url` on joined `users` rows.
 */
export function getAuthViewerProfile(authUser: unknown): {
  userId: string;
  avatar_url?: string;
  full_name?: string;
  email?: string;
} | null {
  if (!authUser || typeof authUser !== "object") return null;
  const u = authUser as Record<string, unknown>;
  const userId = pickString(u.id);
  if (!userId) return null;
  const meta = (u.user_metadata as Record<string, unknown>) || {};
  const avatar_url =
    pickString(u.avatar_url) ??
    pickString(meta.avatar_url) ??
    pickString(meta.picture) ??
    pickString(meta.avatarUrl) ??
    pickString(meta.image);
  const full_name =
    pickString(u.full_name) ??
    pickString(meta.full_name) ??
    pickString(meta.name) ??
    pickString(meta.display_name);
  const email = pickString(u.email);
  return { userId, avatar_url, full_name, email };
}
