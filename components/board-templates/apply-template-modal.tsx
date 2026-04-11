"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { Loader2 } from "lucide-react";
import { BoardIcon } from "@/components/icons/board-icon";
import { TemplatePreview } from "@/components/board-templates/template-preview";
import type { BoardTemplate } from "@/lib/types/board-template.types";

interface Project {
  id: string;
  name: string;
}

interface ApplyTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: BoardTemplate;
  projects: Project[];
  currentProjectId?: string;
  onSuccess: (boardId: string, projectId: string) => void;
}

export function ApplyTemplateModal({
  open,
  onOpenChange,
  template,
  projects,
  currentProjectId,
  onSuccess,
}: ApplyTemplateModalProps) {
  const [projectId, setProjectId] = useState(
    currentProjectId || (projects.length === 1 ? projects[0].id : "")
  );
  const [boardName, setBoardName] = useState(template.name);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !boardName.trim()) return;

    setLoading(true);
    try {
      const res = await apiFetch(
        `/api/board-templates/${template.slug || template.id}/use`,
        {
          method: "POST",
          body: JSON.stringify({
            project_id: projectId,
            board_name: boardName.trim(),
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        toast({ title: "Board created from template" });
        onOpenChange(false);
        onSuccess(data.board.id, data.board.project_id);
      } else if (res.status === 403) {
        toast({
          title: "Permission denied",
          description: "You don't have permission to import templates in this project. Ask the project owner to grant you access.",
          variant: "destructive",
        });
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: err.error || "Failed to create board from template",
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
        if (!o) {
          setBoardName(template.name);
          setProjectId(
            currentProjectId || (projects.length === 1 ? projects[0].id : "")
          );
        }
        onOpenChange(o);
      }}
    >
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Use Template</DialogTitle>
        <DialogDescription className="sr-only">
          Create a new board from this template
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <BoardIcon size={16} className="text-gray-500" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-gray-900">
              Use template
            </h2>
            <p className="text-xs text-gray-500 truncate">{template.name}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-5 py-4 space-y-4">
            {projects.length > 1 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">
                  Project
                </label>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue placeholder="Select project" />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500">
                Board name
              </label>
              <Input
                value={boardName}
                onChange={(e) => setBoardName(e.target.value)}
                placeholder="Board name"
                className="h-9 text-sm"
                autoFocus
              />
            </div>

            <Separator />

            {/* Preview */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-gray-500">Preview</p>
              <TemplatePreview
                stages={template.stages}
                cards={template.cards}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={loading || !boardName.trim() || !projectId}
                className="bg-gray-900 text-white hover:bg-gray-800"
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Board
              </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
