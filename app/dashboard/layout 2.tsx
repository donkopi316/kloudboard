import type { ReactNode } from "react";
import { cookies } from "next/headers";
import DashboardLayoutClient from "./layout-client 2";
import { requireServerAuthUser } from "@/lib/auth-server";
import { getServerProjects } from "@/lib/server-projects";

interface DashboardLayoutProps {
  children: ReactNode;
}

export default async function DashboardLayout({
  children,
}: DashboardLayoutProps) {
  const { user, accessToken } = await requireServerAuthUser();

  const [projects, cookieStore] = await Promise.all([
    getServerProjects(accessToken),
    cookies(),
  ]);

  const selectedProjectId =
    cookieStore.get("selectedProjectId")?.value?.trim() || null;

  return (
    <DashboardLayoutClient
      initialUser={user}
      initialProjects={projects}
      initialProjectId={selectedProjectId}
    >
      {children}
    </DashboardLayoutClient>
  );
}