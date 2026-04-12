"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Plus, X, ChevronDown, CheckSquare } from "lucide-react";
import { KanbanStage, Board } from "@/lib/types/video.types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface CreateTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  boards?: Board[];
  defaultBoardId?: string;
  template?: any;
  onSuccess: () => void;
}

interface ChecklistItemForm {
  title: string;
  description: string;
  stage_name: string;
  is_required: boolean;
}

export function CreateTemplateModal({
  open,
  onOpenChange,
  projectId,
  boards = [],
  defaultBoardId,
  template,
  onSuccess,
}: CreateTemplateModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedBoardId, setSelectedBoardId] = useState(defaultBoardId || "");
  const [checklistItems, setChecklistItems] = useState<ChecklistItemForm[]>([]);
  const [stages, setStages] = useState<KanbanStage[]>([]);
  const [expandedStages, setExpandedStages] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [loadingStages, setLoadingStages] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      setSelectedBoardId(defaultBoardId || (boards.length > 0 ? boards[0].id : ""));
      if (template) {
        setName(template.name || "");
        setDescription(template.description || "");
        setChecklistItems(
          template.checklist_items?.map((item: any) => ({
            title: item.title,
            description: item.description || "",
            stage_name: item.stage_name,
            is_required: item.is_required,
          })) || []
        );
      } else {
        setName("");
        setDescription("");
        setChecklistItems([]);
      }
    }
  }, [open, template, defaultBoardId, boards]);

  // Re-fetch stages when selected board changes
  useEffect(() => {
    if (open) {
      fetchStages();
      setExpandedStages(new Set());
    }
  }, [selectedBoardId]);

  useEffect(() => {
    if (stages.length > 0 && expandedStages.size === 0) {
      // Auto-expand stages that have items, or the first stage
      const stagesWithItems = new Set(
        checklistItems.map((item) => item.stage_name)
      );
      setExpandedStages(
        stagesWithItems.size > 0 ? stagesWithItems : new Set([stages[0].name])
      );
    }
  }, [stages]);

  const fetchStages = async () => {
    setLoadingStages(true);
    try {
      const { createClient } = await import("@/lib/supabase/client");
      const { getAccessToken } = await import("@/lib/utils/token");
      const supabase = createClient();
      let token: string | null = getAccessToken();

      if (!token) {
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (session?.access_token && !error) {
            token = session.access_token;
          }
        } catch (error) {
          console.warn('[Template Modal] Failed to get session for stages:', error);
        }
      }

      const headers: HeadersInit = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const stagesUrl = selectedBoardId
        ? `/api/projects/${projectId}/stages?board_id=${encodeURIComponent(selectedBoardId)}`
        : `/api/projects/${projectId}/stages`;
      const response = await apiFetch(stagesUrl, {
        credentials: "include",
        headers,
      });

      if (response.ok) {
        const data = await response.json();
        const rawStages: KanbanStage[] = data.stages || [];
        // Deduplicate stages by name to avoid showing duplicated columns
        const seen = new Set<string>();
        const uniqueStages = rawStages.filter((stage) => {
          if (!stage?.name) return false;
          if (seen.has(stage.name)) return false;
          seen.add(stage.name);
          return true;
        });
        setStages(uniqueStages);
      } else {
        console.error("Error fetching stages:", response.status, response.statusText);
      }
    } catch (error) {
      console.error("Error fetching stages:", error);
    } finally {
      setLoadingStages(false);
    }
  };

  const addChecklistItem = (stageName: string) => {
    setChecklistItems([
      ...checklistItems,
      {
        title: "",
        description: "",
        stage_name: stageName,
        is_required: false,
      },
    ]);
    setExpandedStages((prev) => new Set([...prev, stageName]));
  };

  const toggleStage = (stageName: string) => {
    setExpandedStages((prev) => {
      const next = new Set(prev);
      if (next.has(stageName)) {
        next.delete(stageName);
      } else {
        next.add(stageName);
      }
      return next;
    });
  };

  const updateChecklistItem = (index: number, field: keyof ChecklistItemForm, value: any) => {
    const updated = [...checklistItems];
    updated[index] = { ...updated[index], [field]: value };
    setChecklistItems(updated);
  };

  const removeChecklistItem = (index: number) => {
    setChecklistItems(checklistItems.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast({
        title: "Error",
        description: "Please enter a template name",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);

    try {
      const { createClient } = await import("@/lib/supabase/client");
      const { getAccessToken } = await import("@/lib/utils/token");
      const supabase = createClient();
      let token: string | null = getAccessToken();

      if (!token) {
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (session?.access_token && !error) {
            token = session.access_token;
          }
        } catch (error) {
          console.warn('[Template Modal] Failed to get session:', error);
        }
      }

      const url = template
        ? `/api/projects/${projectId}/templates/${template.id}`
        : `/api/projects/${projectId}/templates`;

      // Use PATCH for updates to match the API route implementation
      const method = template ? "PATCH" : "POST";

      const headers: HeadersInit = {
        "Content-Type": "application/json",
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(url, {
        method,
        credentials: "include",
        headers,
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          checklist_items: checklistItems
            .filter((item) => item.title.trim())
            .map((item) => ({
              title: item.title.trim(),
              description: item.description.trim() || undefined,
              stage_name: item.stage_name,
              is_required: item.is_required,
            })),
        }),
      });

      if (!response.ok) {
        throw new Error(`Failed to ${template ? "update" : "create"} template: ${response.status} ${response.statusText}`);
      }

      toast({
        title: "Success",
        description: `Template ${template ? "updated" : "created"} successfully`,
      });

      setName("");
      setDescription("");
      setChecklistItems([]);
      onOpenChange(false);
      onSuccess();
    } catch (error) {
      console.error(`Error ${template ? "updating" : "creating"} template:`, error);
      toast({
        title: "Error",
        description: `Failed to ${template ? "update" : "create"} template`,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-hidden flex flex-col p-0 gap-0">
        <div className="p-6 pb-0">
          <DialogHeader>
            <DialogTitle>
              {template ? "Edit Template" : "Create Template"}
            </DialogTitle>
            <DialogDescription>
              {template
                ? "Update your template details and checklist items."
                : "Set up a reusable template with tasks for each stage."}
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            {/* Board selector */}
            {boards.length > 1 && (
              <div className="space-y-2">
                <Label>Board</Label>
                <Select value={selectedBoardId} onValueChange={(v) => { setSelectedBoardId(v); setChecklistItems([]); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a board" />
                  </SelectTrigger>
                  <SelectContent>
                    {boards.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Name */}
            <div className="space-y-2">
              <Label htmlFor="template-name">Name</Label>
              <Input
                id="template-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., YouTube Tutorial"
                disabled={loading}
                autoFocus
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="template-description">Description</Label>
              <Textarea
                id="template-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what this template is for..."
                disabled={loading}
                className="resize-none"
              />
            </div>

            <Separator />

            {/* Checklist items by column */}
            <div className="space-y-3">
              <div>
                <Label>Checklist Items</Label>
                <p className="text-sm text-muted-foreground mt-1">
                  Add tasks to each column of your board.
                </p>
              </div>

              {loadingStages ? (
                <div className="rounded-lg border border-[#E4E7EB] overflow-hidden divide-y divide-[#E4E7EB]">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="flex items-center gap-2.5 px-3.5 py-2.5">
                      <div className="h-4 w-24 rounded bg-gray-200/60 animate-pulse" />
                      <div className="flex-1" />
                      <div className="h-3.5 w-3.5 rounded bg-gray-200/60 animate-pulse" />
                    </div>
                  ))}
                </div>
              ) : stages.length > 0 ? (
                <div className="rounded-lg border border-[#E4E7EB] overflow-hidden divide-y divide-[#E4E7EB]">
                  {stages.map((stage) => {
                    const stageItems = checklistItems
                      .map((item, index) => ({ item, originalIndex: index }))
                      .filter(({ item }) => item.stage_name === stage.name);
                    const isExpanded = expandedStages.has(stage.name);

                    return (
                      <div key={stage.id}>
                        {/* Stage header */}
                        <button
                          type="button"
                          onClick={() => toggleStage(stage.name)}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 hover:bg-gray-50 transition-colors"
                        >
                          <span className="text-sm font-medium text-gray-900 flex-1 text-left truncate">
                            {stage.name}
                          </span>
                          {stageItems.length > 0 && (
                            <span className="text-xs text-gray-400 tabular-nums">
                              {stageItems.length}
                            </span>
                          )}
                          <ChevronDown
                            className={`h-3.5 w-3.5 text-gray-400 transition-transform ${
                              isExpanded ? "" : "-rotate-90"
                            }`}
                          />
                        </button>

                        {/* Expanded content */}
                        {isExpanded && (
                          <div className="px-3.5 pb-3 space-y-1.5">
                            {stageItems.length === 0 ? (
                              <p className="text-xs text-gray-400 py-2 text-center">
                                No tasks for this stage yet.
                              </p>
                            ) : (
                              stageItems.map(({ item, originalIndex }) => (
                                <div key={originalIndex} className="flex items-center gap-2 group/item">
                                  <CheckSquare className="h-3.5 w-3.5 text-gray-300 shrink-0" />
                                  <Input
                                    placeholder="Task name"
                                    value={item.title}
                                    onChange={(e) =>
                                      updateChecklistItem(originalIndex, "title", e.target.value)
                                    }
                                    disabled={loading}
                                    className="h-8 text-sm border-transparent bg-transparent hover:bg-white hover:border-[#E4E7EB] focus:bg-white focus:border-[#E4E7EB] shadow-none px-2"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeChecklistItem(originalIndex)}
                                    disabled={loading}
                                    className="p-1 rounded text-gray-300 hover:text-red-500 opacity-0 group-hover/item:opacity-100 transition-all shrink-0"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))
                            )}
                            <button
                              type="button"
                              onClick={() => addChecklistItem(stage.name)}
                              disabled={loading}
                              className="flex items-center gap-2 text-xs text-gray-400 hover:text-gray-600 py-1 pl-[22px] transition-colors"
                            >
                              <Plus className="h-3 w-3" />
                              Add task
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>

          <div className="border-t border-[#E4E7EB] px-6 py-4 shrink-0">
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="dark"
                disabled={loading || !name.trim()}
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {template ? "Save Changes" : "Create Template"}
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
