"use client";

import { ArrowRight } from "lucide-react";

interface AutomationCardProps {
  name: string;
  description: string;
  trigger: string;
  action: string;
  status: "active" | "paused";
  lastRun?: string;
  triggerIcon: React.ReactNode;
  actionIcon: React.ReactNode;
}

export function AutomationCard({
  name,
  description,
  trigger,
  action,
  status,
  lastRun,
  triggerIcon,
  actionIcon,
}: AutomationCardProps) {
  return (
    <div className="border border-[#E4E7EB] rounded-xl bg-white p-5 hover:shadow-sm transition-shadow">
      {/* Header: name + status */}
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-gray-900">{name}</h3>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              status === "active" ? "bg-emerald-500" : "bg-gray-400"
            }`}
          />
          <span className={status === "active" ? "text-emerald-600" : "text-gray-500"}>
            {status === "active" ? "Active" : "Paused"}
          </span>
        </span>
      </div>

      {/* Description */}
      <p className="text-sm text-gray-500 mb-4">{description}</p>

      {/* Trigger → Action flow */}
      <div className="flex items-center gap-2 mb-3">
        <div className="flex items-center gap-1.5 rounded-lg bg-gray-50 px-2.5 py-1.5">
          <span className="text-gray-500 [&>svg]:h-3.5 [&>svg]:w-3.5">{triggerIcon}</span>
          <span className="text-xs font-medium text-gray-700">{trigger}</span>
        </div>
        <ArrowRight className="h-3.5 w-3.5 text-gray-400 shrink-0" />
        <div className="flex items-center gap-1.5 rounded-lg bg-gray-50 px-2.5 py-1.5">
          <span className="text-gray-500 [&>svg]:h-3.5 [&>svg]:w-3.5">{actionIcon}</span>
          <span className="text-xs font-medium text-gray-700">{action}</span>
        </div>
      </div>

      {/* Last run */}
      {lastRun && (
        <p className="text-xs text-gray-400 text-right">Last run: {lastRun}</p>
      )}
    </div>
  );
}
