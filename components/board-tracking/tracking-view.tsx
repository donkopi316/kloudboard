"use client";

import { useState } from "react";
import { ChevronDown, Check } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import type { TimePeriod } from "@/components/dashboard/platform-analytics-chart";
import { TIME_PERIOD_CONFIG } from "@/components/dashboard/platform-analytics-chart";
import { useBoardTrackingAnalytics } from "@/hooks/use-board-tracking-analytics";
import { PipelineStats } from "./pipeline-stats";
import { StageDistribution } from "./stage-distribution";
import { ThroughputChart } from "./throughput-chart";
import { TeamPerformance } from "./team-performance";
import { BottleneckChart } from "./bottleneck-chart";
import { ActivityFeed } from "./activity-feed";

interface TrackingViewProps {
  projectId: string;
  boardId: string;
  onCardClick?: (videoId: string) => void;
}

const PERIODS: TimePeriod[] = ["7d", "14d", "30d", "3m", "6m", "12m", "all"];

export function TrackingView({ projectId, boardId, onCardClick }: TrackingViewProps) {
  const [timePeriod, setTimePeriod] = useState<TimePeriod>("30d");
  const analytics = useBoardTrackingAnalytics(projectId, boardId, timePeriod);

  if (analytics.loading) {
    return (
      <div className="space-y-6">
        {/* Loading skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm animate-pulse">
              <div className="h-4 w-20 bg-gray-100 rounded mb-3" />
              <div className="h-8 w-16 bg-gray-100 rounded" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm h-52 animate-pulse" />
          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm h-52 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Time period filter */}
      <div className="flex items-center justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs border-[#E4E7EB]">
              {TIME_PERIOD_CONFIG[timePeriod].shortLabel}
              <ChevronDown className="h-3 w-3 text-gray-400" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44 shadow-sm border-[#E4E7EB]">
            {PERIODS.map((period, index) => {
              const config = TIME_PERIOD_CONFIG[period];
              const isSelected = period === timePeriod;
              // Add separator before "all"
              const showSeparator = period === "all";
              return (
                <div key={period}>
                  {showSeparator && <DropdownMenuSeparator />}
                  <DropdownMenuItem
                    onClick={() => setTimePeriod(period)}
                    className={`flex items-center justify-between text-[13px] ${isSelected ? "bg-gray-50" : ""}`}
                  >
                    <span>{config.label}</span>
                    {isSelected && <Check className="h-3.5 w-3.5 text-gray-500" />}
                  </DropdownMenuItem>
                </div>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Stat cards */}
      <PipelineStats
        totalActive={analytics.totalActive}
        completedThisPeriod={analytics.completedThisPeriod}
        avgCompletionDays={analytics.avgCompletionDays}
        overdueCount={analytics.overdueCount}
      />

      {/* Stage distribution + Throughput */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <StageDistribution data={analytics.stageDistribution} />
        <ThroughputChart data={analytics.throughputData} />
      </div>

      {/* Team performance */}
      <TeamPerformance data={analytics.teamPerformance} />

      {/* Bottleneck + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BottleneckChart data={analytics.bottleneckData} />
        <ActivityFeed data={analytics.recentActivity} onItemClick={onCardClick} />
      </div>
    </div>
  );
}
