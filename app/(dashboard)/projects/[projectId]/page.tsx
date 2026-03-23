"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

/**
 * Opens when user picks a workspace from global search (`/projects/:id`).
 * Switches the active project and sends them to the dashboard home.
 */
export default function ProjectSelectPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = typeof params.projectId === "string" ? params.projectId : "";

  useEffect(() => {
    if (!projectId) {
      router.replace("/dashboard");
      return;
    }
    try {
      localStorage.setItem("selectedProjectId", projectId);
      document.cookie = `selectedProjectId=${encodeURIComponent(
        projectId,
      )}; path=/; SameSite=Lax`;
    } catch {
      // ignore storage / cookie errors
    }
    window.dispatchEvent(
      new CustomEvent("projectChange", { detail: projectId }),
    );
    router.replace("/dashboard");
  }, [projectId, router]);

  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );
}
