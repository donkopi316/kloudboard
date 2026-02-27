"use client";

import { Activity, CheckCircle, Clock, AlertTriangle } from "lucide-react";
import { StatCard, StatGrid } from "@/components/ui/stat-card";

interface PipelineStatsProps {
  totalActive: number;
  completedThisPeriod: number;
  avgCompletionDays: number;
  overdueCount: number;
}

export function PipelineStats({
  totalActive,
  completedThisPeriod,
  avgCompletionDays,
  overdueCount,
}: PipelineStatsProps) {
  return (
    <StatGrid columns={4}>
      <StatCard
        label="Active"
        value={totalActive}
        icon={Activity}
      />
      <StatCard
        label="Completed"
        value={completedThisPeriod}
        icon={CheckCircle}
      />
      <StatCard
        label="Avg Time"
        value={`${avgCompletionDays}d`}
        icon={Clock}
      />
      <StatCard
        label="Overdue"
        value={overdueCount}
        icon={AlertTriangle}
      />
    </StatGrid>
  );
}
