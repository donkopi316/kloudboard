"use client";

import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import type { TeamMemberPerformance } from "@/hooks/use-board-tracking-analytics";

interface TeamPerformanceProps {
  data: TeamMemberPerformance[];
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function TeamPerformance({ data }: TeamPerformanceProps) {
  if (data.length === 0) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">
          Team Performance
        </h3>
        <div className="flex items-center justify-center h-32 text-sm text-gray-400">
          No team assignments yet
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
      <h3 className="text-sm font-semibold text-gray-900 mb-4">
        Team Performance
      </h3>
      <div>
        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-2 text-[11px] font-medium text-gray-400 uppercase tracking-wide border-b border-gray-100">
          <span className="flex-1 min-w-0">Member</span>
          <span className="w-16 text-center">Assigned</span>
          <span className="w-20 text-center">Completed</span>
          <span className="w-16 text-center">Avg Time</span>
          <span className="w-16 text-center">Overdue</span>
        </div>

        {/* Rows */}
        {data.map((member) => (
          <div
            key={member.userId}
            className="flex items-center gap-4 py-3 px-5 border-b border-gray-100 last:border-b-0 hover:bg-gray-50/50 transition-colors"
          >
            {/* Member */}
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <Avatar className="h-7 w-7">
                {member.avatarUrl && (
                  <AvatarImage src={member.avatarUrl} alt={member.name} />
                )}
                <AvatarFallback className="text-[10px] bg-gray-100 text-gray-600">
                  {getInitials(member.name)}
                </AvatarFallback>
              </Avatar>
              <span className="text-[13px] font-medium text-gray-900 truncate">
                {member.name}
              </span>
            </div>

            {/* Assigned */}
            <span className="w-16 text-center text-xs text-gray-600 tabular-nums">
              {member.assigned}
            </span>

            {/* Completed */}
            <span className="w-20 text-center text-xs text-gray-600 tabular-nums">
              {member.completed}
            </span>

            {/* Avg Time */}
            <span className="w-16 text-center text-xs text-gray-600 tabular-nums">
              {member.avgDays > 0 ? `${member.avgDays}d` : "\u2014"}
            </span>

            {/* Overdue */}
            <div className="w-16 flex justify-center">
              {member.overdue > 0 ? (
                <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-medium rounded-full bg-red-50 text-red-600 tabular-nums">
                  {member.overdue}
                </span>
              ) : (
                <span className="text-xs text-gray-300">&mdash;</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
