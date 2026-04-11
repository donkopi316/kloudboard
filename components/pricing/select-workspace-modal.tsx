"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Building2, Check, Loader2 } from "lucide-react";
import type { Project } from "@/hooks/use-projects";

interface SelectWorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  workspaces: Project[];
  loading?: boolean;
  onConfirm: (workspaceId: string) => void;
}

function getInitials(name?: string): string {
  if (!name) return "?";
  return name
    .split(" ")
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function SelectWorkspaceModal({
  open,
  onClose,
  workspaces,
  loading = false,
  onConfirm,
}: SelectWorkspaceModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (open && workspaces.length > 0 && !selectedId) {
      setSelectedId(workspaces[0].id);
    }
    if (!open) {
      setSelectedId(null);
    }
  }, [open, workspaces, selectedId]);

  const handleConfirm = () => {
    if (!selectedId) return;
    onConfirm(selectedId);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Choose a workspace to upgrade</DialogTitle>
        <DialogDescription className="sr-only">
          Select which workspace should be upgraded to Pro.
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <Building2 className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">
              Which workspace?
            </h2>
            <p className="text-sm text-gray-500">
              Pro is billed per workspace. Pick one to upgrade.
            </p>
          </div>
        </div>

        {/* Content */}
        <div className="px-5 py-4 max-h-[340px] overflow-y-auto">
          {workspaces.length === 0 ? (
            <p className="text-sm text-gray-500 py-6 text-center">
              You don&apos;t own any workspaces eligible for upgrade.
            </p>
          ) : (
            <div className="space-y-1.5">
              {workspaces.map((ws) => {
                const isSelected = ws.id === selectedId;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => setSelectedId(ws.id)}
                    className={
                      "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition-colors " +
                      (isSelected
                        ? "border-gray-900 bg-gray-50"
                        : "border-[#E4E7EB] hover:border-gray-300 bg-white")
                    }
                  >
                    <Avatar className="h-8 w-8 rounded-lg shrink-0">
                      {ws.logo_url ? (
                        <AvatarImage
                          src={ws.logo_url}
                          alt={ws.name ?? ""}
                          className="object-contain"
                        />
                      ) : (
                        <AvatarImage
                          src="/icon-512x512.png"
                          alt={ws.name ?? ""}
                          className="object-contain"
                        />
                      )}
                      <AvatarFallback className="rounded-lg bg-gray-100 text-gray-500 text-xs font-semibold">
                        {getInitials(ws.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {ws.name ?? "Untitled workspace"}
                      </p>
                      <p className="text-xs text-gray-500">Owner</p>
                    </div>
                    <div
                      className={
                        "h-5 w-5 rounded-full border flex items-center justify-center shrink-0 " +
                        (isSelected
                          ? "border-gray-900 bg-gray-900"
                          : "border-gray-300 bg-white")
                      }
                    >
                      {isSelected && <Check className="h-3 w-3 text-white" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            className="bg-gray-900 text-white hover:bg-gray-800"
            disabled={!selectedId || loading || workspaces.length === 0}
            onClick={handleConfirm}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Continue to checkout
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
