"use client";

import { AlertTriangle, HardDrive, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { formatBytes, StorageQuota } from "@/lib/storage";
import { cn } from "@/lib/utils";

interface StorageLimitBannerProps {
  quota: StorageQuota;
  warningLevel: 'ok' | 'warning' | 'critical' | 'blocked';
  onAddStorage?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export function StorageLimitBanner({
  quota,
  warningLevel,
  onAddStorage,
  onDismiss,
  className,
}: StorageLimitBannerProps) {
  if (warningLevel === 'ok') return null;

  const isBlocked = warningLevel === 'blocked';
  const isCritical = warningLevel === 'critical';

  return (
    <div
      className={cn(
        "relative flex items-center gap-4 px-4 py-3 rounded-lg border",
        isBlocked && "bg-red-50 border-red-200 text-red-900",
        isCritical && "bg-amber-50 border-amber-200 text-amber-900",
        warningLevel === 'warning' && "bg-yellow-50 border-yellow-200 text-yellow-900",
        className
      )}
    >
      <div className={cn(
        "flex-shrink-0 p-2 rounded-full",
        isBlocked && "bg-red-100",
        isCritical && "bg-amber-100",
        warningLevel === 'warning' && "bg-yellow-100"
      )}>
        {isBlocked ? (
          <AlertTriangle className="h-5 w-5 text-red-600" />
        ) : (
          <HardDrive className="h-5 w-5 text-amber-600" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm">
          {isBlocked 
            ? "You're out of storage" 
            : isCritical 
              ? "Storage almost full" 
              : "Storage running low"}
        </p>
        <p className="text-sm opacity-80">
          {isBlocked 
            ? "Free up space or add 1TB for $10/mo." 
            : `${formatBytes(quota.remaining)} remaining of ${formatBytes(quota.limit)}`}
        </p>
        
        <div className="mt-2 flex items-center gap-3">
          <Progress 
            value={Math.min(100, quota.percentUsed)} 
            className={cn(
              "h-2 flex-1",
              isBlocked && "[&>div]:bg-red-500",
              isCritical && "[&>div]:bg-amber-500",
              warningLevel === 'warning' && "[&>div]:bg-yellow-500"
            )}
          />
          <span className="text-xs font-medium whitespace-nowrap">
            {quota.percentUsed.toFixed(0)}%
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {onAddStorage && (
          <Button
            size="sm"
            variant={isBlocked ? "default" : "outline"}
            onClick={onAddStorage}
            className={cn(
              isBlocked && "bg-red-600 hover:bg-red-700"
            )}
          >
            Add Storage
          </Button>
        )}
        {onDismiss && !isBlocked && (
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={onDismiss}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
