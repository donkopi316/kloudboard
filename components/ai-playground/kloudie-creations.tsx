"use client";

import { useState } from "react";
import {
  AppWindow,
  Workflow,
  Code2,
  FileText,
  Server,
  BarChart3,
  MoreHorizontal,
  Search,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

type CreationType = "app" | "automation" | "code" | "report" | "deployment" | "content";
type CreationStatus = "running" | "deployed" | "draft" | "paused" | "completed";

interface Creation {
  id: string;
  name: string;
  description: string;
  type: CreationType;
  status: CreationStatus;
  updatedAt: string;
  url?: string;
}

const typeConfig: Record<CreationType, { icon: typeof AppWindow; label: string; color: string; bg: string }> = {
  app: { icon: AppWindow, label: "App", color: "text-blue-600", bg: "bg-blue-50" },
  automation: { icon: Workflow, label: "Automation", color: "text-violet-600", bg: "bg-violet-50" },
  code: { icon: Code2, label: "Code", color: "text-orange-600", bg: "bg-orange-50" },
  report: { icon: BarChart3, label: "Report", color: "text-emerald-600", bg: "bg-emerald-50" },
  deployment: { icon: Server, label: "Deployment", color: "text-rose-600", bg: "bg-rose-50" },
  content: { icon: FileText, label: "Content", color: "text-gray-600", bg: "bg-gray-100" },
};

const statusConfig: Record<CreationStatus, { label: string; dot: string }> = {
  running: { label: "Running", dot: "bg-green-500" },
  deployed: { label: "Deployed", dot: "bg-blue-500" },
  draft: { label: "Draft", dot: "bg-gray-300" },
  paused: { label: "Paused", dot: "bg-amber-400" },
  completed: { label: "Completed", dot: "bg-gray-400" },
};

// Mock data — will be replaced with real data from backend
const mockCreations: Creation[] = [];

type FilterType = "all" | CreationType;

export function KloudieCreations() {
  const [filter, setFilter] = useState<FilterType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const filtered = mockCreations.filter((c) => {
    if (filter !== "all" && c.type !== filter) return false;
    if (searchQuery && !c.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const filterOptions: { value: FilterType; label: string }[] = [
    { value: "all", label: "All" },
    { value: "app", label: "Apps" },
    { value: "automation", label: "Automations" },
    { value: "code", label: "Code" },
    { value: "report", label: "Reports" },
    { value: "deployment", label: "Deployments" },
    { value: "content", label: "Content" },
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
      {/* Toolbar */}
      <div className="shrink-0 px-4 md:px-6 pt-4 pb-3 flex items-center gap-2 md:gap-3">
        {/* Search */}
        <div className="relative shrink-0 w-36 md:flex-1 md:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#E4E7EB] bg-white text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        </div>

        {/* Filter pills — horizontally scrollable on mobile */}
        <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto scrollbar-hide -mx-1 px-1">
          {filterOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setFilter(opt.value)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all whitespace-nowrap shrink-0",
                filter === opt.value
                  ? "bg-gray-900 text-white"
                  : "text-gray-500 hover:bg-gray-100 hover:text-gray-700"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-6 pb-6">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full -mt-8">
            <div className="h-14 w-14 rounded-2xl bg-gray-50 border border-[#E4E7EB] flex items-center justify-center mb-4">
              <Sparkles className="h-6 w-6 text-gray-300" />
            </div>
            <h3 className="text-[15px] font-semibold text-gray-900">
              {searchQuery || filter !== "all" ? "No results found" : "Nothing created yet"}
            </h3>
            <p className="text-[13px] text-gray-400 mt-1.5 text-center max-w-sm leading-relaxed">
              {searchQuery || filter !== "all"
                ? "Try adjusting your search or filters"
                : "Apps, automations, reports, and everything else you build with Kloudie will appear here"
              }
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((creation) => {
              const type = typeConfig[creation.type];
              const status = statusConfig[creation.status];
              const TypeIcon = type.icon;

              return (
                <div
                  key={creation.id}
                  onMouseEnter={() => setHoveredId(creation.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className="group relative rounded-xl border border-[#E4E7EB] bg-white p-4 hover:border-gray-300 hover:shadow-sm transition-all cursor-pointer"
                >
                  {/* Top row: type badge + actions */}
                  <div className="flex items-start justify-between mb-3">
                    <div className={cn("h-9 w-9 rounded-lg flex items-center justify-center", type.bg)}>
                      <TypeIcon className={cn("h-4 w-4", type.color)} />
                    </div>
                    <div className="flex items-center gap-1">
                      {/* Status */}
                      <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-gray-50">
                        <span className={cn("h-1.5 w-1.5 rounded-full", status.dot)} />
                        <span className="text-[11px] font-medium text-gray-500">{status.label}</span>
                      </div>
                      {hoveredId === creation.id && (
                        <button className="h-7 w-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors">
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Name + description */}
                  <h4 className="text-[14px] font-medium text-gray-900 truncate">{creation.name}</h4>
                  <p className="text-[12px] text-gray-400 mt-0.5 line-clamp-2 leading-relaxed">{creation.description}</p>

                  {/* Footer */}
                  <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
                    <span className="text-[11px] text-gray-300">{creation.updatedAt}</span>
                    <span className={cn(
                      "text-[11px] font-medium px-2 py-0.5 rounded-md",
                      type.bg, type.color
                    )}>
                      {type.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
