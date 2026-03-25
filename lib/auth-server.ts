import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getBackendUrl } from "@/lib/api-client";

type BackendUser = any;

export interface ServerAuthResult {
  user: BackendUser;
  accessToken: string;
}

/**
 * Read Supabase session cookies on the server and fetch the corresponding
 * backend user via /api/auth/get-me.
 *
 * Returns null when there is no valid session or backend user.
 */
export async function getServerAuthUser(): Promise<ServerAuthResult | null> {
  const supabase = await createClient();

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const accessToken = session?.access_token;
  if (!accessToken) {
    return null;
  }

  const base = getBackendUrl();
  const url = `${base}/api/auth/get-me`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    return null;
  }

  let json: any;
  try {
    json = await response.json();
  } catch {
    return null;
  }

  const user = json?.data?.user ?? json?.data ?? null;
  const success = json?.success ?? Boolean(user);

  if (!success || !user) {
    return null;
  }

  return {
    user,
    accessToken,
  };
}

/**
 * Helper for server components that require an authenticated user.
 * Redirects to /login when no valid session/user is present.
 */
export async function requireServerAuthUser(): Promise<ServerAuthResult> {
  const result = await getServerAuthUser();
  if (!result) {
    redirect("/login");
  }
  return result;
}

