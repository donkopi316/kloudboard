"use client";

import { LayoutDashboard, ClipboardList } from "lucide-react";

export type DashboardView = "overview" | "tasks";

interface DashboardViewToggleProps {
  activeView: DashboardView;
  onChange: (view: DashboardView) => void;
}

export function DashboardViewToggle({ activeView, onChange }: DashboardViewToggleProps) {
  return (
    <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
      <button
        onClick={() => onChange("overview")}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
          activeView === "overview"
            ? "bg-white text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <LayoutDashboard size={14} />
        Overview
      </button>
      <button
        onClick={() => onChange("tasks")}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
          activeView === "tasks"
            ? "bg-white text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <ClipboardList size={14} />
        My Work
      </button>
    </div>
  );
}
