/**
 * Client-side API client. All requests go directly to the backend URL so that
 * no API request is handled by the Next.js server—the backend is the sole processor.
 */
import { getSafeSession } from "@/lib/supabase/client";
import { getAccessToken } from "@/lib/utils/token";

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
  const session = await getSafeSession();
  if (session?.access_token) {
    return { Authorization: `Bearer ${session.access_token}` };
  }
  const token = getAccessToken();
  if (token) {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
}

/**
 * Fetch from the backend directly (same path as before, e.g. /api/projects/...).
 * Auth is added from the current session. Use this instead of fetch('/api/...')
 * so requests hit the backend, not the Next.js server.
 */
export async function apiFetch(
  path: string,
  init?: RequestInit
): Promise<Response> {
  const base = getBackendUrl();
  const url = path.startsWith("http") ? path : `${base}${path.startsWith("/") ? "" : "/"}${path}`;
  const authHeaders = await getAuthHeaders();
  const headers = new Headers(init?.headers);
  if (authHeaders.Authorization && !headers.has("Authorization")) {
    headers.set("Authorization", authHeaders.Authorization);
  }
  if (!headers.has("Content-Type") && typeof init?.body === "string") {
    headers.set("Content-Type", "application/json");
  }
  // So backend can build OAuth redirect_uri matching this origin (fixes redirect_uri_mismatch).
  if (typeof window !== "undefined" && path.includes("/api/social/") && !headers.has("X-Frontend-Origin")) {
    headers.set("X-Frontend-Origin", window.location.origin);
  }
  // X (Twitter) does not allow localhost; backend uses this to send 127.0.0.1 as callback (must match X Developer Portal).
  if (typeof window !== "undefined" && path.includes("/api/social/") && path.includes("twitter") && !headers.has("X-Callback-Base")) {
    headers.set("X-Callback-Base", getBackendUrl().replace(/localhost/g, "127.0.0.1"));
  }
  return fetch(url, {
    ...init,
    headers,
  });
}
