"use client";

import { useState } from "react";
import { PanelLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { PlaygroundSidebar } from "./playground-sidebar";
import { PlaygroundChat } from "./playground-chat";

export function PlaygroundLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden bg-white">
      {/* Sidebar */}
      <div
        className={cn(
          "h-full flex-shrink-0 border-r border-[#E4E7EB]/60 transition-all duration-200 overflow-hidden",
          sidebarOpen ? "w-[260px]" : "w-0"
        )}
      >
        <PlaygroundSidebar className="h-full" onNewChat={() => {}} />
      </div>

      {/* Main area */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Tiny top bar — sidebar toggle only */}
        <div className="flex items-center h-10 px-2.5 shrink-0">
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            title={sidebarOpen ? "Close sidebar" : "Open sidebar"}
          >
            <PanelLeft className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Chat fills remaining space */}
        <PlaygroundChat />
      </div>
    </div>
  );
}
