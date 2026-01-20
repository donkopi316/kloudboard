"use client";

import { Progress } from "@/components/ui/progress";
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
  const formatGb = (bytes: number) => {
    const gb = bytes / (1024 * 1024 * 1024);
    return gb >= 1 ? `${gb.toFixed(0)} GB` : `${(gb * 1024).toFixed(0)} MB`;
  };

  const formatTb = (bytes: number) => {
    const tb = bytes / (1024 * 1024 * 1024 * 1024);
    return `${tb.toFixed(0)} TB`;
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="flex items-center gap-2 px-2 py-1 -mx-2 -my-1 rounded-md hover:bg-gray-100 active:bg-gray-200 transition-colors cursor-pointer group">
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0 shadow-lg" align="start">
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
            <Progress 
              value={Math.min(100, quota.percentUsed)} 
              className={cn(
                "h-1.5 bg-gray-200",
                warningLevel === 'blocked' && "[&>div]:bg-red-500",
                warningLevel === 'critical' && "[&>div]:bg-amber-500",
                warningLevel === 'warning' && "[&>div]:bg-yellow-500",
                warningLevel === 'ok' && "[&>div]:bg-blue-500"
              )}
            />
          </div>
        </div>

        <div className="px-6 py-4 space-y-3">
          <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
            Storage Breakdown
          </h4>
          
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-700">1 Owner</span>
              <span className="text-gray-500 text-sm">
                1 × 10 GB = 10 GB
              </span>
            </div>

            {teamCounts && teamCounts.admins > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-700">{teamCounts.admins} Team member{teamCounts.admins > 1 ? 's' : ''}</span>
                <span className="text-gray-500 text-sm">
                  {teamCounts.admins} × 10 GB = {formatGb(teamCounts.admins * 10 * 1024 * 1024 * 1024)}
                </span>
              </div>
            )}

            {teamCounts && teamCounts.freelancers > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-700">{teamCounts.freelancers} Freelancer{teamCounts.freelancers > 1 ? 's' : ''}</span>
                <span className="text-gray-500 text-sm">
                  {teamCounts.freelancers} × 4 GB = {formatGb(teamCounts.freelancers * 4 * 1024 * 1024 * 1024)}
                </span>
              </div>
            )}

            {quota.extraPacks > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-700">Extra storage</span>
                <span className="text-gray-500 text-sm">
                  {formatTb(quota.breakdown.fromExtraPacks)}
                </span>
              </div>
            )}

            <div className="border-t border-gray-200 pt-2.5 mt-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-gray-700">Total Storage</span>
                <span className="font-medium text-gray-900">{formatBytes(quota.limit)}</span>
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
            className="w-full bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Storage
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
