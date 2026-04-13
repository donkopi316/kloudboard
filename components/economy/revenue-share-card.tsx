"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Percent, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { RevenueShareRule } from "@/lib/types/revenue-share.types";
import {
  updateRevenueShareRule,
  deleteRevenueShareRule,
} from "@/lib/economy/revenue-share";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";

interface RevenueShareCardProps {
  rules: RevenueShareRule[];
  onAdd: () => void;
  onEdit: (rule: RevenueShareRule) => void;
  onRefresh: () => void;
  loading?: boolean;
}

export function RevenueShareCard({
  rules,
  onAdd,
  onEdit,
  onRefresh,
  loading,
}: RevenueShareCardProps) {
  const [deleteTarget, setDeleteTarget] = useState<RevenueShareRule | null>(null);
  const supabase = createClient();
  const { toast } = useToast();

  const handleToggle = async (rule: RevenueShareRule, enabled: boolean) => {
    try {
      await updateRevenueShareRule(supabase, rule.id, { is_enabled: enabled });
      onRefresh();
    } catch {
      toast({ title: "Error", description: "Failed to update rule", variant: "destructive" });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteRevenueShareRule(supabase, deleteTarget.id);
      toast({ title: "Rule deleted", description: `"${deleteTarget.name}" has been removed.` });
      onRefresh();
    } catch {
      toast({ title: "Error", description: "Failed to delete rule", variant: "destructive" });
    } finally {
      setDeleteTarget(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-6 animate-pulse">
        <div className="h-5 w-36 bg-gray-200 rounded mb-4" />
        <div className="flex gap-3">
          <div className="h-10 w-40 bg-gray-100 rounded-lg" />
          <div className="h-10 w-40 bg-gray-100 rounded-lg" />
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
        <div className="px-5 py-3 flex items-center justify-between border-b border-gray-100">
          <h3 className="text-sm font-semibold flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
              <Percent size={14} className="text-muted-foreground" />
            </div>
            Revenue Shares
            {rules.length > 0 && (
              <span className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                {rules.length}
              </span>
            )}
          </h3>
          <Button
            size="sm"
            className="h-7 gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs"
            onClick={onAdd}
          >
            <Plus className="h-3 w-3" />
            Add
          </Button>
        </div>

        <div className="px-5 py-3">
          {rules.length === 0 ? (
            <div className="text-center py-4">
              <p className="text-xs font-medium text-foreground mb-0.5">No revenue share rules</p>
              <p className="text-[11px] text-muted-foreground">
                Create a rule to auto-generate expenses from income
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="group flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E4E7EB] hover:bg-gray-50 transition-colors cursor-pointer"
                  onClick={() => onEdit(rule)}
                >
                  <Checkbox
                    checked={rule.is_enabled}
                    onCheckedChange={(checked) => {
                      // Prevent the click from bubbling to onEdit
                      handleToggle(rule, !!checked);
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                  <span className={`text-xs font-medium ${rule.is_enabled ? "text-gray-900" : "text-gray-400 line-through"}`}>
                    {rule.name}
                  </span>
                  <span className="text-[10px] font-semibold text-primary bg-primary/10 px-1.5 py-0.5 rounded-full">
                    {rule.percentage}%
                  </span>
                  <button
                    className="opacity-0 group-hover:opacity-100 transition-opacity h-5 w-5 flex items-center justify-center rounded hover:bg-red-50"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(rule);
                    }}
                  >
                    <Trash2 className="h-3 w-3 text-gray-400 hover:text-red-500" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent onClose={() => setDeleteTarget(null)}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete rule</AlertDialogTitle>
            <AlertDialogDescription>
              Delete &ldquo;{deleteTarget?.name}&rdquo;? Existing auto-generated expenses will remain.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
