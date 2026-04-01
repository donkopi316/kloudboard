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
  teamCounts,
  warningLevel,
  onUpgrade,
  children,
}: StorageDetailsPopoverProps) {
  const { breakdown } = quota;

  /** Per-seat line that always matches API breakdown + limit (no hardcoded plan sizes). */
  const perSeatLine = (count: number, totalBytes: number) => {
    if (totalBytes <= 0) return null;
    const n = Math.max(1, count);
    const per = totalBytes / n;
    return `${n} × ${formatBytes(per)} = ${formatBytes(totalBytes)}`;
  };

  const owners = teamCounts?.owners ?? 0;
  const members = teamCounts?.members ?? 0;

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
        className="w-[min(24rem,calc(100vw-1.5rem))] p-0 shadow-lg rounded-xl border border-gray-200 overflow-hidden"
        align="end"
        side="bottom"
        sideOffset={8}
        collisionPadding={16}
      >
        <div className="px-6 pt-5 pb-4 border-b border-gray-200">
          <h3 className="font-semibold text-base mb-4">Storage Overview</h3>

          <div className="space-y-2.5">
            <div className="flex justify-between text-sm mb-1.5">
              <span className="text-gray-600">
                {formatBytes(quota.used)} used
              </span>
              <span className={cn(
                "font-medium",
                warningLevel === 'blocked' && "text-red-600",
                warningLevel === 'critical' && "text-amber-600",
                warningLevel === 'warning' && "text-yellow-600",
                warningLevel === 'ok' && "text-gray-700"
              )}>
                {formatBytes(quota.remaining)} left
              </span>
            </div>
            <div
              className="min-w-0 w-full"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(usedPercent)}
              aria-label="Storage used"
            >
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
                <div
                  className={cn(
                    "h-full rounded-full transition-[width] duration-300 ease-out",
                    overviewFillClass
                  )}
                  style={{ width: `${usedPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 space-y-3">
          <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
            Storage Breakdown
          </h4>

          <div className="space-y-2.5">
            {breakdown.fromOwner > 0 && (
              <div className="flex items-center justify-between text-sm gap-3">
                <span className="text-gray-700 shrink-0">
                  {owners <= 0
                    ? "Owner storage"
                    : owners === 1
                      ? "1 Owner"
                      : `${owners} Owners`}
                </span>
                <span className="text-gray-500 text-sm text-right tabular-nums">
                  {owners > 0
                    ? perSeatLine(owners, breakdown.fromOwner)
                    : formatBytes(breakdown.fromOwner)}
                </span>
              </div>
            )}

            {breakdown.fromMembers > 0 && (
              <div className="flex items-center justify-between text-sm gap-3">
                <span className="text-gray-700 shrink-0">
                  {members <= 0
                    ? "Team storage"
                    : members === 1
                      ? "1 Team member"
                      : `${members} Team members`}
                </span>
                <span className="text-gray-500 text-sm text-right tabular-nums">
                  {members > 0
                    ? perSeatLine(members, breakdown.fromMembers)
                    : formatBytes(breakdown.fromMembers)}
                </span>
              </div>
            )}

            {quota.extraPacks > 0 && breakdown.fromExtraPacks > 0 && (
              <div className="flex items-center justify-between text-sm gap-3">
                <span className="text-gray-700">Extra storage</span>
                <span className="text-gray-500 text-sm text-right tabular-nums">
                  {quota.extraPacks} × {formatBytes(breakdown.fromExtraPacks / quota.extraPacks)} ={" "}
                  {formatBytes(breakdown.fromExtraPacks)}
                </span>
              </div>
            )}

            <div className="border-t border-gray-200 pt-2.5 mt-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-gray-700">Total Storage</span>
                <span className="font-medium text-gray-900 tabular-nums">
                  {formatBytes(quota.limit)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {quota.extraPacks > 0 && (
          <div className="px-6 pb-4">
            <div className="flex items-center justify-between text-sm bg-gray-50 rounded-lg px-3.5 py-2.5">
              <span className="text-gray-600">Current storage cost</span>
              <span className="font-semibold text-gray-900">${quota.extraPacks * 10}/mo</span>
            </div>
          </div>
        )}

        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50/50">
          <div className="mb-3">
            <p className="text-sm font-medium text-gray-900">Need more space?</p>
            <p className="text-xs text-gray-600 mt-1">
              Add 1 TB of storage for just $10/month
            </p>
          </div>
          <Button
            onClick={onUpgrade}
            size="sm"
            variant="dark"
            className="w-full"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Storage
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
