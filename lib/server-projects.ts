import "server-only";
import { getBackendUrl } from "@/lib/api-client";

export interface ServerProject {
  id: string;
  name?: string;
  user_id?: string;
  [key: string]: unknown;
}

/**
 * Fetch the current user's projects from the backend using a server-held access token.
 * Used by the dashboard layout to send initial data and avoid client-side waterfall.
 */
export async function getServerProjects(
  accessToken: string
): Promise<ServerProject[]> {
  const base = getBackendUrl();
  const url = `${base}/api/projects`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    return [];
  }

  let json: { data?: { projects?: unknown[] }; projects?: unknown[] };
  try {
    json = await response.json();
  } catch {
    return [];
  }

  const raw =
    json?.data?.projects ?? json?.projects ?? (Array.isArray(json) ? json : []);
  return (raw as ServerProject[]).filter(
    (p): p is ServerProject => p != null && typeof p.id === "string"
  );
}
