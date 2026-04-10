"use client";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { StorageQuota, TeamCounts, formatBytes } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";

interface StorageDetailsPopoverProps {
  quota: StorageQuota;
  teamCounts: TeamCounts | null;
  warningLevel: 'ok' | 'warning' | 'critical' | 'blocked';
  onUpgrade: () => void;
  children: React.ReactNode;
}

export function StorageDetailsPopover({
  quota,
  warningLevel,
  onUpgrade,
  children,
}: StorageDetailsPopoverProps) {
  const usedNum = Number(quota.used);
  const limitNum = Number(quota.limit);
  const usedPercent =
    limitNum > 0 && Number.isFinite(usedNum) && Number.isFinite(limitNum)
      ? Math.min(100, Math.max(0, (usedNum / limitNum) * 100))
      : 0;

  const overviewFillClass =
    warningLevel === "blocked"
      ? "bg-red-500"
      : warningLevel === "critical"
        ? "bg-amber-500"
        : warningLevel === "warning"
          ? "bg-yellow-500"
          : "bg-gray-400";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="flex items-center gap-2 px-2 py-1 -mx-2 -my-1 rounded-md hover:bg-gray-100 active:bg-gray-200 transition-colors cursor-pointer group">
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-72 p-0 shadow-xl rounded-xl border border-[#E4E7EB] overflow-hidden bg-white"
        align="end"
        side="bottom"
        sideOffset={8}
        collisionPadding={16}
      >
        {/* Usage bar */}
        <div className="px-5 pt-4 pb-3.5">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-500">{formatBytes(quota.used)} used</span>
            <span className={cn(
              "font-medium tabular-nums",
              warningLevel === 'blocked' && "text-red-600",
              warningLevel === 'critical' && "text-amber-600",
              warningLevel === 'warning' && "text-yellow-600",
              warningLevel === 'ok' && "text-gray-900"
            )}>
              {formatBytes(quota.limit)}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-300 ease-out",
                overviewFillClass
              )}
              style={{ width: `${usedPercent}%` }}
            />
          </div>
          <p className="text-[11px] text-gray-400 mt-2">
            {formatBytes(quota.limit)} total
            {quota.extraPacks > 0 && ` (includes ${quota.extraPacks} TB extra)`}
          </p>
        </div>

        {/* Add storage */}
        <div className="px-5 pb-4 pt-1">
          <Button
            onClick={onUpgrade}
            size="sm"
            className="w-full bg-gray-900 text-white hover:bg-gray-800"
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            Add Storage — $10/TB/mo
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
