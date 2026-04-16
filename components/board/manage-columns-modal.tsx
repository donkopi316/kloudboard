"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ColumnColorPicker } from "./column-color-picker";
import { KanbanStage } from "@/lib/types/video.types";
import { Plus, Trash2, GripVertical, Pencil } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";

interface ManageColumnsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  boardId?: string;
  onSuccess: () => void;
}

export function ManageColumnsModal({
  open,
  onOpenChange,
  projectId,
  boardId,
  onSuccess,
}: ManageColumnsModalProps) {
  const supabase = createClient();
  const [stages, setStages] = useState<KanbanStage[]>([]);
  const [editingStage, setEditingStage] = useState<string | null>(null);
  const [newStageName, setNewStageName] = useState("");
  const [newStageColor, setNewStageColor] = useState("#6366f1");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      fetchStages();
    }
  }, [open, projectId]);

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const accessToken = session?.access_token;
    if (!accessToken) return {};

    return { Authorization: `Bearer ${accessToken}` };
  };

  const fetchStages = async () => {
    try {
      const authHeaders = await getAuthHeaders();
      const stagesUrl = boardId
        ? `/api/projects/${projectId}/stages?board_id=${encodeURIComponent(boardId)}`
        : `/api/projects/${projectId}/stages`;
      const res = await apiFetch(stagesUrl, {
        credentials: "include",
        cache: "no-store",
        headers: authHeaders,
      });
      const data = await res.json();
      if (res.ok) {
        setStages(data.stages || []);
      }
    } catch (error) {
      console.error("Error fetching stages:", error);
    }
  };

  const handleAddStage = async () => {
    if (!newStageName.trim()) {
      toast({
        title: "Error",
        description: "Column name is required",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await apiFetch(`/api/projects/${projectId}/stages`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          name: newStageName.trim(),
          color: newStageColor,
          ...(boardId ? { board_id: boardId } : {}),
        }),
      });

      if (res.ok) {
        toast({
          title: "Success",
          description: "Column added successfully",
        });
        setNewStageName("");
        setNewStageColor("#6366f1");
        fetchStages();
        onSuccess();
      } else {
        const error = await res.json();
        toast({
          title: "Error",
          description: error.error || "Failed to add column",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to add column",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStage = async (stageId: string, updates: Partial<KanbanStage>) => {
    setLoading(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await apiFetch(`/api/projects/${projectId}/stages/${stageId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify(updates),
      });

      if (res.ok) {
        toast({
          title: "Success",
          description: "Column updated successfully",
        });
        fetchStages();
        setEditingStage(null);
        onSuccess();
      } else {
        const error = await res.json();
        toast({
          title: "Error",
          description: error.error || "Failed to update column",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update column",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStage = async (stageId: string) => {
    if (!confirm("Are you sure you want to delete this column? This action cannot be undone.")) {
      return;
    }

    setLoading(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await apiFetch(`/api/projects/${projectId}/stages/${stageId}`, {
        method: "DELETE",
        credentials: "include",
        headers: authHeaders,
      });

      if (res.ok) {
        toast({
          title: "Success",
          description: "Column deleted successfully",
        });
        fetchStages();
        onSuccess();
      } else {
        const error = await res.json();
        toast({
          title: "Error",
          description: error.error || "Failed to delete column",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete column",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto bg-white rounded-2xl">
        <DialogHeader>
          <DialogTitle>Manage Board Columns</DialogTitle>
          <DialogDescription>
            Add, edit, or remove columns from your kanban board
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="space-y-3">
            <Label className="text-base font-semibold text-gray-900">Existing Columns</Label>
            <div className="border-b border-gray-200"></div>
            <div className="space-y-2">
              {stages.map((stage) => (
                <div
                  key={stage.id}
                  className="flex items-center gap-3 p-3 border border-[#e2e5e9] rounded-[5px] bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <div className="cursor-move text-gray-400">
                    <GripVertical className="h-5 w-5" />
                  </div>


                  <div
                    className="w-8 h-8 rounded-[5px] shrink-0"
                    style={{ backgroundColor: stage.color }}
                  />

                  {editingStage === stage.id ? (
                    <>
                      <Input
                        value={stage.name}
                        onChange={(e) => {
                          setStages(stages.map(s =>
                            s.id === stage.id ? { ...s, name: e.target.value } : s
                          ));
                        }}
                        className="flex-1 rounded-[5px]"
                      />
                      <Button
                        size="sm"
                        onClick={() => handleUpdateStage(stage.id, { name: stage.name, color: stage.color })}
                        disabled={loading}
                        className="!rounded-[5px]"
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingStage(null);
                          fetchStages();
                        }}
                        className="!rounded-[5px]"
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 font-medium">{stage.name}</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingStage(stage.id)}
                        className="!rounded-[5px]"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDeleteStage(stage.id)}
                        disabled={loading}
                        className="!rounded-[5px]"
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-gray-200">
            <Label className="text-base font-semibold text-gray-900">Add New Column</Label>


            <div className="space-y-3">
              <div>
                <Label htmlFor="newColumnName" className="text-base font-semibold text-gray-900">Column Name</Label>
                <Input
                  id="newColumnName"
                  placeholder="e.g., Ideation, Review, Published"
                  value={newStageName}
                  onChange={(e) => setNewStageName(e.target.value)}
                  className="mt-1 border-gray-300 rounded-[5px] placeholder:text-gray-400 placeholder:not-italic"
                />
              </div>

              <ColumnColorPicker
                label="Column Color"
                value={newStageColor}
                onChange={setNewStageColor}
              />

              <button
                onClick={handleAddStage}
                disabled={loading || !newStageName.trim()}
                type="button"
                className="w-full inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[5px] bg-[#2463EB] text-white text-base font-semibold px-5 py-2.5 border-0 shadow-sm hover:bg-[#3B82F6] hover:shadow-md active:bg-[#1D4ED8] active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Add Column
              </button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="!rounded-[5px] bg-white text-gray-600 hover:bg-gray-50 border-0 font-normal"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
