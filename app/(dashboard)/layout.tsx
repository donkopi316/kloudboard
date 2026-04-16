import { getServerAuthUser } from "@/lib/auth-server";
import { getBackendUrl } from "@/lib/api-client";
import DashboardLayoutWithAuth from "./dashboard-layout-client";

/**
 * Server component wrapper for the dashboard layout.
 *
 * Fetches user on the server, then projects using the same token.
 * This eliminates the client-side waterfall: mount → ensureAuthToken →
 * /auth/get-me → set user → fetch projects (~1-2 seconds saved).
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let initialUser: any = null;
  let initialProjects: any[] | null = null;

  try {
    const auth = await getServerAuthUser();
    if (auth?.user && auth.accessToken) {
      initialUser = auth.user;

      // Fetch projects using the same token — no extra auth round-trip
      try {
        const base = getBackendUrl();
        const res = await fetch(`${base}/api/projects`, {
          headers: {
            Authorization: `Bearer ${auth.accessToken}`,
            Accept: "application/json",
          },
          cache: "no-store",
        });

        if (res.ok) {
          const json = (await res.json()) as
            | { projects?: unknown[] }
            | unknown[];
          initialProjects = (
            Array.isArray(json) ? json : json?.projects ?? []
          ) as any[];
        }
      } catch {
        // Projects fetch failed — client will retry
      }
    }
  } catch {
    // Auth failed — client will handle login redirect
  }

  return (
    <DashboardLayoutWithAuth
      initialUser={initialUser}
      initialProjects={initialProjects}
    >
      {children}
    </DashboardLayoutWithAuth>
  );
}
