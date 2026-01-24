"use client";

import { ReactNode } from "react";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

interface DashboardLayoutProps {
  children: ReactNode;
  userEmail: string;
  projects?: Array<{ id: string; name: string }>;
  currentProjectId?: string;
}

export function DashboardLayout({
  children,
  userEmail,
  projects = [],
  currentProjectId,
}: DashboardLayoutProps) {
  return (
    <TooltipProvider>
      <div className="h-screen w-screen flex overflow-hidden p-2 bg-[#f2f2f2]">
        { }
        <DashboardSidebar
          projects={projects}
          currentProjectId={currentProjectId}
          userEmail={userEmail}
        />

        { }
        <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden rounded-[8px] border border-[#dddfe4]">
          {children}
        </main>
      </div>
    </TooltipProvider>
  );
}
