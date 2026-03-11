/**
 * Client-side API client. All requests go directly to the backend URL so that
 * no API request is handled by the Next.js server—the backend is the sole processor.
 */
import { ensureAuthToken } from "@/lib/axios";

const BACKEND_BASE =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.BACKEND_URL ||
  "http://localhost:5000";

export function getBackendUrl(): string {
  return BACKEND_BASE.replace(/\/$/, "").replace(/\/api\/?$/, "");
}

/**
 * Get auth headers (Bearer token) for backend requests.
 * Uses Supabase session first, then localStorage accessToken so auth matches
 * the token used by the auth context and other API calls (e.g. /auth/get-me).
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await ensureAuthToken();
  if (token) {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
}

/**
 * Paths handled by Next.js API routes (not proxied to backend). Use same-origin
 * so the request hits this app and avoids 404 when backend doesn't have the route.
 */
function isNextApiPath(path: string): boolean {
  const p = path.startsWith("/") ? path : `/${path}`;
  const normalized = p.split("?")[0];
  // Only treat specific drive routes as Next.js API routes (lists),
  // and let more granular drive endpoints (e.g. folder permissions)
  // hit the backend directly.
  const isDriveFilesList =
    /^\/api\/projects\/[^/]+\/drive\/files\/?$/.test(normalized);
  const isDriveFoldersList =
    /^\/api\/projects\/[^/]+\/drive\/folders\/?$/.test(normalized);
  return (
    normalized.includes("/member-permissions") ||
    // Board templates + related helpers
    normalized.startsWith("/api/boards/templates") ||
    normalized.startsWith("/api/board-templates") ||
    /\/api\/projects\/[^/]+\/boards\/[^/]+\/save-as-template$/.test(
      normalized
    ) ||
    // Project stages & templates
    /\/api\/projects\/[^/]+\/stages$/.test(normalized) ||
    /^\/api\/projects\/[^/]+\/templates(\/[^/]+)?$/.test(normalized) ||
    // Project drive list routes (files, folders). Other drive routes go to backend.
    isDriveFilesList ||
    isDriveFoldersList ||
    normalized === "/api/notifications/self"
  );
}

/**
 * Fetch from the backend directly (same path as before, e.g. /api/projects/...).
 * Paths for member-permissions and project stages go to this app's API routes instead.
 * When NEXT_PUBLIC_API_TIMING is set to "1", logs basic timing information so
 * you can see which endpoints are slow without opening browser DevTools.
 * On 401 from the backend, retries once after syncing the token from the current Supabase session.
 */
export async function apiFetch(
  path: string,
  init?: RequestInit,
  retried = false
): Promise<Response> {
  const authHeaders = await getAuthHeaders();
  const headers = new Headers(init?.headers);
  if (authHeaders.Authorization && !headers.has("Authorization")) {
    headers.set("Authorization", authHeaders.Authorization);
  }
  if (!headers.has("Content-Type") && typeof init?.body === "string") {
    headers.set("Content-Type", "application/json");
  }

  const useNextApi =
    typeof window !== "undefined" && isNextApiPath(path);
  const url = path.startsWith("http")
    ? path
    : useNextApi
      ? (path.startsWith("/") ? path : `/${path}`)
      : `${getBackendUrl()}${path.startsWith("/") ? "" : "/"}${path}`;

  // So backend can build OAuth redirect_uri matching this origin (fixes redirect_uri_mismatch).
  if (typeof window !== "undefined" && path.includes("/api/social/") && !headers.has("X-Frontend-Origin")) {
    headers.set("X-Frontend-Origin", window.location.origin);
  }
  // X (Twitter) does not allow localhost; backend uses this to send 127.0.0.1 as callback (must match X Developer Portal).
  if (typeof window !== "undefined" && path.includes("/api/social/") && path.includes("twitter") && !headers.has("X-Callback-Base")) {
    headers.set("X-Callback-Base", getBackendUrl().replace(/localhost/g, "127.0.0.1"));
  }

  const timingEnabled =
    process.env.NEXT_PUBLIC_API_TIMING === "1" ||
    (typeof window !== "undefined" &&
      (window as any).__KLOUD_API_TIMING__ === true);
  const method = init?.method ?? "GET";
  const start =
    typeof performance !== "undefined" && performance.now
      ? performance.now()
      : Date.now();

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: useNextApi ? "include" : init?.credentials,
  });

  if (timingEnabled) {
    const end =
      typeof performance !== "undefined" && performance.now
        ? performance.now()
        : Date.now();
    const durationMs = end - start;
    const sizeHeader = response.headers.get("content-length");
    // eslint-disable-next-line no-console
    console.debug("[apiFetch]", {
      method,
      url,
      status: response.status,
      durationMs: Number.isFinite(durationMs)
        ? Number(durationMs.toFixed(1))
        : durationMs,
      bytes: sizeHeader ? Number(sizeHeader) || sizeHeader : undefined,
    });
  }

  // Retry once on 401 when hitting the backend (token may not have been ready or may be expired)
  if (
    !retried &&
    response.status === 401 &&
    !useNextApi &&
    typeof window !== "undefined"
  ) {
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const { setAccessToken } = await import("@/lib/utils/token");
      const supabase = createClient();
      // Try refresh first so expired tokens get a new access token
      const { data: refreshData } = await supabase.auth.refreshSession();
      const session =
        refreshData?.session ?? (await supabase.auth.getSession()).data?.session;
      if (session?.access_token) {
        setAccessToken(session.access_token);
        const retryHeaders = new Headers(init?.headers);
        retryHeaders.set("Authorization", `Bearer ${session.access_token}`);
        if (!retryHeaders.has("Content-Type") && typeof init?.body === "string") {
          retryHeaders.set("Content-Type", "application/json");
        }
        return apiFetch(path, { ...init, headers: retryHeaders }, true);
      }
    } catch {
      // ignore
    }
  }

  return response;
}
