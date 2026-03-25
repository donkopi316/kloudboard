import { getAuthHeaders } from "@/lib/api-client";

/**
 * Get or create a shareable review URL for a drive file.
 *
 * Reuses the same share_token mechanism as the review viewer and
 * share-review modal so there is a single canonical review link.
 */
export async function getOrCreateReviewShareUrl(
  projectId: string,
  fileId: string,
): Promise<string | null> {
  try {
    const headers = await getAuthHeaders();

    // 1) Load the file to see if a review share token already exists
    const getRes = await fetch(
      `/api/projects/${projectId}/drive/files/${fileId}`,
      {
        credentials: "include",
        headers,
      },
    );

    if (!getRes.ok) {
      console.error("[review-links] Failed to fetch file for share link", {
        status: getRes.status,
      });
      return null;
    }

    const { file } = (await getRes.json()) as {
      file?: { id: string; share_token?: string | null };
    };

    if (!file) {
      return null;
    }

    let token = file.share_token ?? null;

    // 2) Auto-generate a token when missing (same pattern as review-viewer)
    if (!token) {
      token = `rv-${file.id.slice(0, 8)}-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 10)}`;

      const patchHeaders: HeadersInit = {
        ...headers,
        "Content-Type": "application/json",
      };

      const patchRes = await fetch(
        `/api/projects/${projectId}/drive/files/${file.id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: patchHeaders,
          body: JSON.stringify({
            // Keep share_mode the same semantics as review-viewer:
            // token exists even when mode is "private"
            share_mode: "private",
            share_token: token,
          }),
        },
      );

      if (!patchRes.ok) {
        console.error(
          "[review-links] Failed to persist review share token",
          { status: patchRes.status },
        );
        return null;
      }
    }

    const base =
      typeof window !== "undefined"
        ? window.location.origin
        : process.env.NEXT_PUBLIC_APP_URL || "";

    if (!base) {
      // Fallback to relative path; callers can still use it.
      return `/share/review/${token}`;
    }

    return `${base.replace(/\/$/, "")}/share/review/${token}`;
  } catch (error) {
    console.error("[review-links] Error creating review share URL", error);
    return null;
  }
}

