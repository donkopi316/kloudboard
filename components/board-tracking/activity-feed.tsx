"use client";

import { CheckCircle, ExternalLink, PlusCircle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { ActivityItem } from "@/hooks/use-board-tracking-analytics";

interface ActivityFeedProps {
  data: ActivityItem[];
  onItemClick?: (videoId: string) => void;
}

export function ActivityFeed({ data, onItemClick }: ActivityFeedProps) {
  if (data.length === 0) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">
          Recent Activity
        </h3>
        <div className="flex items-center justify-center h-32 text-sm text-gray-400">
          No recent activity
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
      <h3 className="text-sm font-semibold text-gray-900 mb-4">
        Recent Activity
      </h3>
      <div className="max-h-[320px] overflow-y-auto -mx-1 px-1 space-y-0.5">
        {data.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onItemClick?.(item.videoId)}
            title={`Open "${item.title}" in board`}
            className="group/activity flex items-start gap-3 py-2.5 px-2 rounded-lg hover:bg-blue-50/60 transition-colors w-full text-left cursor-pointer"
          >
            {item.type === "completed" ? (
              <div className="mt-0.5 h-6 w-6 rounded-full bg-green-50 flex items-center justify-center shrink-0">
                <CheckCircle className="h-3.5 w-3.5 text-green-600" />
              </div>
            ) : (
              <div className="mt-0.5 h-6 w-6 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                <PlusCircle className="h-3.5 w-3.5 text-blue-600" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-[13px] text-gray-900 truncate group-hover/activity:text-blue-600 group-hover/activity:underline transition-colors">
                {item.title}
              </p>
              <p className="text-[11px] text-gray-400 mt-0.5">
                {item.type === "completed" ? "Completed" : "Created"}{" "}
                {formatDistanceToNow(new Date(item.date), { addSuffix: true })}
              </p>
            </div>
            <ExternalLink className="h-3.5 w-3.5 text-gray-300 group-hover/activity:text-blue-500 mt-1 shrink-0 opacity-0 group-hover/activity:opacity-100 transition-all" />
          </button>
        ))}
      </div>
    </div>
  );
}
