"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { HardDrive, Trash2, Plus } from "lucide-react";
import { formatBytes, StorageQuota } from "@/lib/storage";

interface StorageBlockedModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quota: StorageQuota;
  onAddStorage?: () => void;
  onManageFiles?: () => void;
}

export function StorageBlockedModal({
  open,
  onOpenChange,
  quota,
  onAddStorage,
  onManageFiles,
}: StorageBlockedModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
            <HardDrive className="h-8 w-8 text-red-600" />
          </div>
          <DialogTitle className="text-center text-xl">
            You're out of storage
          </DialogTitle>
          <DialogDescription className="text-center">
            Free up space or add 1TB for $10/mo.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="text-muted-foreground">Storage used</span>
            <span className="font-medium">
              {formatBytes(quota.used)} / {formatBytes(quota.limit)}
            </span>
          </div>
          <Progress value={100} className="h-3 [&>div]:bg-red-500" />
          
          <div className="mt-4 p-3 bg-muted/50 rounded-lg text-sm">
            <p className="font-medium mb-1">Your storage breakdown:</p>
            <ul className="space-y-1 text-muted-foreground">
              {quota.breakdown.fromOwner > 0 && (
                <li>• Owner: {formatBytes(quota.breakdown.fromOwner)}</li>
              )}
              {quota.breakdown.fromAdmins > 0 && (
                <li>• Admins: {formatBytes(quota.breakdown.fromAdmins)}</li>
              )}
              {quota.breakdown.fromFreelancers > 0 && (
                <li>• Freelancers: {formatBytes(quota.breakdown.fromFreelancers)}</li>
              )}
              {quota.breakdown.fromExtraPacks > 0 && (
                <li>• Extra packs: {formatBytes(quota.breakdown.fromExtraPacks)}</li>
              )}
            </ul>
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-col">
          {onAddStorage && (
            <Button onClick={onAddStorage} className="w-full">
              <Plus className="h-4 w-4 mr-2" />
              Add 1TB for $10/mo
            </Button>
          )}
          {onManageFiles && (
            <Button variant="outline" onClick={onManageFiles} className="w-full">
              <Trash2 className="h-4 w-4 mr-2" />
              Free up space
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
