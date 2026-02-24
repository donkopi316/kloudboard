"use client";

import { ReactNode } from "react";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

interface DashboardLayoutProps {
  children: ReactNode;
  userEmail: string;
  userName?: string;
  userAvatarUrl?: string;
  projects?: Array<{ id: string; name: string }>;
  currentProjectId?: string;
}

export function DashboardLayout({
  children,
  userEmail,
  userName,
  userAvatarUrl,
  projects = [],
  currentProjectId,
}: DashboardLayoutProps) {
  return (
    <TooltipProvider>
      <div className="h-screen w-screen flex overflow-hidden bg-[#f4f4f6] pt-2 pr-2 pb-2">
        { }
        <DashboardSidebar
          projects={projects}
          currentProjectId={currentProjectId}
          userEmail={userEmail}
          userName={userName}
          userAvatarUrl={userAvatarUrl}
        />

        { }
        <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden rounded-2xl shadow-lg ml-2 bg-white">
          {children}
        </main>
      </div>
    </TooltipProvider>
  );
}
