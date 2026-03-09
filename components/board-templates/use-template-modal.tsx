"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useBoardTemplates } from "@/hooks/use-board-templates";
import { LayoutTemplate, Loader2 } from "lucide-react";

interface UseTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  boardId: string;
  boardName: string;
}

export function UseTemplateModal({
  open,
  onOpenChange,
  boardId,
  boardName,
}: UseTemplateModalProps) {
  const [name, setName] = useState(boardName);
  const [loading, setLoading] = useState(false);
  const { useTemplate } = useBoardTemplates();
  const { toast } = useToast();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const projectId = localStorage.getItem("selectedProjectId");
    if (!projectId) {
      toast({
        title: "Error",
        description: "No project selected",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const result = await useTemplate(boardId, projectId, name.trim());
      if (result) {
        toast({ title: "Board created from template" });
        onOpenChange(false);
        // Select the new board so the board page shows it when we navigate
        localStorage.setItem(`selectedBoardId_${projectId}`, result.id);
        router.push(`/dashboard/board?board=${encodeURIComponent(result.id)}`);
      } else {
        toast({
          title: "Error",
          description: "Failed to create board from template",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to create board from template",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setName(boardName);
        onOpenChange(o);
      }}
    >
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Use Template</DialogTitle>
        <DialogDescription className="sr-only">
          Create a new board from this template
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <LayoutTemplate className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Use template</h2>
            <p className="text-sm text-gray-500">{boardName}</p>
          </div>
        </div>

        {/* Form Content */}
        <form onSubmit={handleSubmit}>
          <div className="px-5 py-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500">
                Board name
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter board name"
                className="h-9 text-sm"
                autoFocus
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center gap-4">
            <div className="flex items-center gap-4 text-xs text-gray-500">
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">Tab</kbd>
                <span>Navigate</span>
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">&crarr;</kbd>
                <span>Submit</span>
              </span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={loading || !name.trim()} className="bg-gray-900 text-white hover:bg-gray-800">
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Board
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
