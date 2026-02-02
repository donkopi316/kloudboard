"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Plus, Trash2, GripVertical } from "lucide-react";
import { KanbanStage } from "@/lib/types/video.types";

interface CreateTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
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
  template,
  onSuccess,
}: CreateTemplateModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [checklistItems, setChecklistItems] = useState<ChecklistItemForm[]>([]);
  const [stages, setStages] = useState<KanbanStage[]>([]);
  const [currentStage, setCurrentStage] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      fetchStages();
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
  }, [open, template]);

  useEffect(() => {
    if (stages.length > 0 && !currentStage) {
      setCurrentStage(stages[0].name);
    }
  }, [stages, currentStage]);

  const fetchStages = async () => {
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

      const response = await apiFetch(`/api/projects/${projectId}/stages`, {
        credentials: "include",
        headers,
      });

      if (response.ok) {
        const data = await response.json();
        setStages(data.stages || []);
      } else {
        console.error("Error fetching stages:", response.status, response.statusText);
      }
    } catch (error) {
      console.error("Error fetching stages:", error);
    }
  };

  const addChecklistItem = () => {
    setChecklistItems([
      ...checklistItems,
      {
        title: "",
        description: "",
        stage_name: currentStage || stages[0]?.name || "",
        is_required: false,
      },
    ]);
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

      const method = template ? "PUT" : "POST";

      const headers: HeadersInit = {
        "Content-Type": "application/json",
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      console.log('[Create Template Modal] Submitting:', {
        url,
        method,
        projectId,
        hasToken: !!token,
        templateName: name.trim(),
        checklistItemsCount: checklistItems.filter((item) => item.title.trim()).length
      });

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

      console.log('[Create Template Modal] Response:', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok,
        url: response.url
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[Create Template Modal] Error response:', {
          status: response.status,
          statusText: response.statusText,
          errorText
        });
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
      <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto bg-white !rounded-[5px]">
        <DialogHeader>
          <DialogTitle className="text-[#1F2937] text-xl font-bold">
            {template ? "Edit Template" : "Create Template"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name" className="text-[#1F2937] font-semibold">
              Template Name <span className="text-red-500">*</span>
            </Label>
            <Input
              id="name"
              placeholder="e.g., YouTube Tutorial, Product Review"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
              className="rounded-[5px] border-[#e2e5e9] placeholder:text-[#9CA3AF] placeholder:italic shadow-none"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description" className="text-[#1F2937] font-semibold">Description</Label>
            <Textarea
              id="description"
              placeholder="Describe what this template is for..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={loading}
              rows={2}
              className="border-[#CBD5E1] placeholder:text-[#9CA3AF] placeholder:italic shadow-none"
            />
          </div>

          <div className="space-y-3 pt-4 border-t border-[#E5E7EB]">
            <Label className="text-base font-semibold text-[#1F2937]">Checklist Items by Stage</Label>

            <div className="flex gap-2 overflow-x-auto pb-2">
              {stages.map((stage) => (
                <Button
                  key={stage.id}
                  type="button"
                  variant={currentStage === stage.name ? "default" : "outline"}
                  size="sm"
                  onClick={() => setCurrentStage(stage.name)}
                  disabled={loading}
                  className="shrink-0 !rounded-[5px]"
                >
                  <div
                    className="w-2 h-2 rounded-full mr-2"
                    style={{ backgroundColor: stage.color }}
                  />
                  {stage.name}
                  <span className="ml-2 text-xs opacity-70">
                    ({checklistItems.filter(item => item.stage_name === stage.name).length})
                  </span>
                </Button>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <p className="text-sm text-[#374151]">
                Add tasks for <strong className="font-semibold text-[#1F2937]">{currentStage}</strong> stage
              </p>
              <Button
                type="button"
                onClick={addChecklistItem}
                size="sm"
                variant="outline"
                disabled={loading}
                className="bg-white border-[#e2e5e9] text-[#1E293B] rounded-[5px] hover:bg-gray-50 hover:border-[#94A3B8]"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Item
              </Button>
            </div>

            <div className="space-y-3 max-h-[300px] overflow-y-auto">
              {checklistItems
                .map((item, index) => ({ item, originalIndex: index }))
                .filter(({ item }) => item.stage_name === currentStage)
                .map(({ item, originalIndex }) => (
                  <div key={originalIndex} className="p-3 border border-[#e2e5e9] rounded-[5px] space-y-2 bg-white">
                    <div className="flex items-start gap-2">
                      <GripVertical className="h-5 w-5 text-[#6B7280] mt-2 cursor-move" />
                      <div className="flex-1 space-y-2">
                        <Input
                          placeholder="Task title *"
                          value={item.title}
                          onChange={(e) => updateChecklistItem(originalIndex, "title", e.target.value)}
                          disabled={loading}
                          className="rounded-[5px] border-[#e2e5e9] placeholder:text-[#9CA3AF] shadow-none"
                        />
                        <Input
                          placeholder="Description (optional)"
                          value={item.description}
                          onChange={(e) => updateChecklistItem(originalIndex, "description", e.target.value)}
                          disabled={loading}
                          className="rounded-[5px] border-[#e2e5e9] placeholder:text-[#9CA3AF] shadow-none"
                        />
                        <div className="flex gap-2">
                          <label className="flex items-center gap-2 text-sm text-[#374151]">
                            <input
                              type="checkbox"
                              checked={item.is_required}
                              onChange={(e) =>
                                updateChecklistItem(originalIndex, "is_required", e.target.checked)
                              }
                              disabled={loading}
                              className="rounded-[5px] border-[#e2e5e9]"
                            />
                            Required
                          </label>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeChecklistItem(originalIndex)}
                        disabled={loading}
                        className="mt-2 hover:bg-red-50 !rounded-[5px]"
                      >
                        <Trash2 className="h-4 w-4 text-[#EF4444]" />
                      </Button>
                    </div>
                  </div>
                ))}

              {checklistItems.filter(item => item.stage_name === currentStage).length === 0 && (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  No checklist items for this stage yet. Click "Add Item" to create tasks.
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-[#E5E7EB]">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
              className="h-[36px] px-4 bg-white border-[#e2e5e9] text-[#1E293B] font-medium !rounded-[5px] hover:bg-gray-50 hover:border-[#94A3B8]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="h-[36px] px-4 bg-[#2463eb] text-white hover:bg-[#3B82F6] active:bg-[#1D4ED8] active:scale-[0.98] disabled:bg-[#E5E7EB] disabled:text-[#6B7280] !rounded-[5px]"
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {template ? "Update Template" : "Create Template"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
