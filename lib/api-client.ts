/**
 * Client-side API client. All requests go directly to the backend URL so that
 * no API request is handled by the Next.js server—the backend is the sole processor.
 */
import { createClient } from "@/lib/supabase/client";

const BACKEND_BASE =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.BACKEND_URL ||
  "http://localhost:5000";

export function getBackendUrl(): string {
  return BACKEND_BASE.replace(/\/$/, "").replace(/\/api\/?$/, "");
}

/**
 * Get auth headers (Bearer token from Supabase session) for backend requests.
 * Call this from the client; returns empty object if no session.
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  try {
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // ignore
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
  return fetch(url, {
    ...init,
    headers,
  });
}
