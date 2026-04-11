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
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { Copy, Loader2 } from "lucide-react";
import type { Board } from "@/lib/types/video.types";

interface DuplicateBoardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  board: Board;
  onSuccess: (newBoardId: string) => void;
}

export function DuplicateBoardModal({
  open,
  onOpenChange,
  projectId,
  board,
  onSuccess,
}: DuplicateBoardModalProps) {
  const [name, setName] = useState(`${board.name} (Copy)`);
  const [includeColumns, setIncludeColumns] = useState(true);
  const [includeCards, setIncludeCards] = useState(true);
  const [includeLabels, setIncludeLabels] = useState(true);
  const [includeChecklists, setIncludeChecklists] = useState(true);
  const [includeCompletedCards, setIncludeCompletedCards] = useState(false);
  const [includeMembers, setIncludeMembers] = useState(false);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setLoading(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/boards/${board.id}/duplicate`,
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            include_columns: includeColumns,
            include_cards: includeCards,
            include_labels: includeLabels,
            include_checklists: includeChecklists,
            include_completed_cards: includeCompletedCards,
            include_members: includeMembers,
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        toast({ title: "Board duplicated" });
        onOpenChange(false);
        onSuccess(data.board.id);
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: err.error || "Failed to duplicate board",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to duplicate board",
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
        if (!o) setName(`${board.name} (Copy)`);
        onOpenChange(o);
      }}
    >
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Duplicate Board</DialogTitle>
        <DialogDescription className="sr-only">
          Create a copy of this board
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <Copy className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-gray-900">
              Duplicate board
            </h2>
            <p className="text-xs text-gray-500 truncate">{board.name}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-5 py-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500">
                Board name
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Board name"
                className="h-9 text-sm"
                autoFocus
              />
            </div>

            <div className="space-y-3">
              <label className="text-xs font-medium text-gray-500">
                Include in copy
              </label>
              <div className="space-y-2.5">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <Checkbox
                    checked={includeColumns}
                    onCheckedChange={(checked) => {
                      const val = checked === true;
                      setIncludeColumns(val);
                      if (!val) {
                        setIncludeCards(false);
                        setIncludeChecklists(false);
                        setIncludeCompletedCards(false);
                      }
                    }}
                  />
                  <div>
                    <span className="text-sm text-gray-700">Columns</span>
                    <p className="text-xs text-gray-400">Stage names, colors, and order</p>
                  </div>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <Checkbox
                    checked={includeCards}
                    onCheckedChange={(checked) => {
                      const val = checked === true;
                      setIncludeCards(val);
                      if (!val) {
                        setIncludeChecklists(false);
                        setIncludeCompletedCards(false);
                      }
                    }}
                    disabled={!includeColumns}
                  />
                  <div>
                    <span className={`text-sm ${includeColumns ? "text-gray-700" : "text-gray-400"}`}>Cards</span>
                    <p className="text-xs text-gray-400">Video cards with titles and descriptions</p>
                  </div>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <Checkbox
                    checked={includeLabels}
                    onCheckedChange={(checked) =>
                      setIncludeLabels(checked === true)
                    }
                  />
                  <div>
                    <span className="text-sm text-gray-700">Labels</span>
                    <p className="text-xs text-gray-400">Label names and colors</p>
                  </div>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <Checkbox
                    checked={includeChecklists}
                    onCheckedChange={(checked) =>
                      setIncludeChecklists(checked === true)
                    }
                    disabled={!includeCards}
                  />
                  <div>
                    <span className={`text-sm ${includeCards ? "text-gray-700" : "text-gray-400"}`}>Checklists</span>
                    <p className="text-xs text-gray-400">Checklist items on each card</p>
                  </div>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <Checkbox
                    checked={includeCompletedCards}
                    onCheckedChange={(checked) =>
                      setIncludeCompletedCards(checked === true)
                    }
                    disabled={!includeCards}
                  />
                  <div>
                    <span className={`text-sm ${includeCards ? "text-gray-700" : "text-gray-400"}`}>Completed cards</span>
                    <p className="text-xs text-gray-400">Cards marked as done or archived</p>
                  </div>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <Checkbox
                    checked={includeMembers}
                    onCheckedChange={(checked) =>
                      setIncludeMembers(checked === true)
                    }
                  />
                  <div>
                    <span className="text-sm text-gray-700">Members</span>
                    <p className="text-xs text-gray-400">Card assignments and collaborators</p>
                  </div>
                </label>
              </div>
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
                disabled={loading || !name.trim()}
                className="bg-gray-900 text-white hover:bg-gray-800"
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Duplicate
              </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
