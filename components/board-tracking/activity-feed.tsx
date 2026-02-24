"use client";

import { CheckCircle, PlusCircle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { ActivityItem } from "@/hooks/use-board-tracking-analytics";

interface ActivityFeedProps {
  data: ActivityItem[];
}

export function ActivityFeed({ data }: ActivityFeedProps) {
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
          <div
            key={item.id}
            className="flex items-start gap-3 py-2.5 px-2 rounded-lg hover:bg-gray-50/50 transition-colors"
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
              <p className="text-[13px] text-gray-900 truncate">{item.title}</p>
              <p className="text-[11px] text-gray-400 mt-0.5">
                {item.type === "completed" ? "Completed" : "Created"}{" "}
                {formatDistanceToNow(new Date(item.date), { addSuffix: true })}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
