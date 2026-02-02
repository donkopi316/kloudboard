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
import { VideoTemplate, TemplateChecklistItem, KanbanStage } from "@/lib/types/video.types";

interface TemplateManagerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  template?: VideoTemplate & { checklist_items?: TemplateChecklistItem[] };
  onSuccess: () => void;
}

interface ChecklistItemForm {
  title: string;
  description: string;
  stage_name: string;
  is_required: boolean;
}

export function TemplateManagerModal({
  open,
  onOpenChange,
  projectId,
  template,
  onSuccess,
}: TemplateManagerModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [estimatedDays, setEstimatedDays] = useState("");
  const [checklistItems, setChecklistItems] = useState<ChecklistItemForm[]>([]);
  const [stages, setStages] = useState<KanbanStage[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      fetchStages();
      if (template) {
        setName(template.name);
        setDescription(template.description || "");
        setEstimatedDays(template.estimated_duration_days?.toString() || "");
        setChecklistItems(
          template.checklist_items?.map((item) => ({
            title: item.title,
            description: item.description || "",
            stage_name: item.stage_name,
            is_required: item.is_required,
          })) || []
        );
      } else {
        resetForm();
      }
    }
  }, [open, template]);

  const fetchStages = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/stages`);
      if (response.ok) {
        const data = await response.json();
        setStages(data.stages || []);
      }
    } catch (error) {
      console.error("Error fetching stages:", error);
    }
  };

  const resetForm = () => {
    setName("");
    setDescription("");
    setEstimatedDays("");
    setChecklistItems([]);
  };

  const addChecklistItem = () => {
    setChecklistItems([
      ...checklistItems,
      {
        title: "",
        description: "",
        stage_name: stages[0]?.name || "",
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

  const handleSubmit = async () => {
    if (!name.trim()) {
      toast({
        title: "Error",
        description: "Template name is required",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/templates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          estimated_duration_days: estimatedDays ? parseInt(estimatedDays) : undefined,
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
        throw new Error("Failed to create template");
      }

      toast({
        title: "Success",
        description: "Template created successfully",
      });

      onSuccess();
      onOpenChange(false);
      resetForm();
    } catch (error) {
      console.error("Error creating template:", error);
      toast({
        title: "Error",
        description: "Failed to create template",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{template ? "Edit Template" : "Create Template"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Template Name *</Label>
            <Input
              id="name"
              placeholder="e.g., YouTube Tutorial, Product Review"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              placeholder="Describe this template..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="estimated_days">Estimated Duration (days)</Label>
            <Input
              id="estimated_days"
              type="number"
              placeholder="e.g., 7"
              value={estimatedDays}
              onChange={(e) => setEstimatedDays(e.target.value)}
            />
          </div>

          <div className="space-y-3 pt-4 border-t">
            <div className="flex items-center justify-between">
              <Label className="text-base">Checklist Items</Label>
              <Button onClick={addChecklistItem} size="sm" variant="outline">
                <Plus className="h-4 w-4 mr-2" />
                Add Item
              </Button>
            </div>

            <div className="space-y-3 max-h-[300px] overflow-y-auto">
              {checklistItems.map((item, index) => (
                <div key={index} className="p-3 border rounded-lg space-y-2 bg-muted/20">
                  <div className="flex items-start gap-2">
                    <GripVertical className="h-5 w-5 text-muted-foreground mt-2" />
                    <div className="flex-1 space-y-2">
                      <Input
                        placeholder="Task title *"
                        value={item.title}
                        onChange={(e) => updateChecklistItem(index, "title", e.target.value)}
                      />
                      <Input
                        placeholder="Description (optional)"
                        value={item.description}
                        onChange={(e) => updateChecklistItem(index, "description", e.target.value)}
                      />
                      <div className="flex gap-2">
                        <Select
                          value={item.stage_name}
                          onValueChange={(value) => updateChecklistItem(index, "stage_name", value)}
                        >
                          <SelectTrigger className="flex-1">
                            <SelectValue placeholder="Select stage" />
                          </SelectTrigger>
                          <SelectContent>
                            {stages.map((stage) => (
                              <SelectItem key={stage.id} value={stage.name}>
                                <div className="flex items-center gap-2">
                                  <div
                                    className="w-3 h-3 rounded-full"
                                    style={{ backgroundColor: stage.color }}
                                  />
                                  {stage.name}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={item.is_required}
                            onChange={(e) =>
                              updateChecklistItem(index, "is_required", e.target.checked)
                            }
                            className="rounded"
                          />
                          Required
                        </label>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeChecklistItem(index)}
                      className="mt-2"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}

              {checklistItems.length === 0 && (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  No checklist items yet. Click "Add Item" to create one.
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {template ? "Update Template" : "Create Template"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
