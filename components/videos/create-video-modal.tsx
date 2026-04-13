"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Calendar as CalendarIcon, FileText, Plus } from "lucide-react";
import { VideoTemplate } from "@/lib/types/video.types";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { KANBAN_QUERY_KEY, type KanbanData, type KanbanVideo } from "@/hooks/use-kanban-data";

interface CreateVideoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  boardId?: string;
  initialStatus?: string;
  onSuccess: () => void;
}

export function CreateVideoModal({
  open,
  onOpenChange,
  projectId,
  boardId,
  initialStatus,
  onSuccess,
}: CreateVideoModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [templateId, setTemplateId] = useState<string>("");
  const [dueDate, setDueDate] = useState<Date | undefined>(undefined);
  const [templates, setTemplates] = useState<VideoTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (open) {
      fetchTemplates();
    }
  }, [open, projectId]);

  const fetchTemplates = async () => {
    setLoadingTemplates(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/templates`);
      if (response.ok) {
        const data = await response.json();
        setTemplates(data.templates || []);
      }
    } catch (error) {
      console.error("Error fetching templates:", error);
    } finally {
      setLoadingTemplates(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      toast({
        title: "Error",
        description: "Please enter a title",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);

    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          template_id: templateId || undefined,
          due_date: dueDate ? new Date(dueDate.setHours(23, 59, 59)).toISOString() : undefined,
          status: initialStatus || undefined,
          board_id: boardId || undefined,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: "Unknown error" }));
        console.error("API error:", errorData);

        // Provide user-friendly error messages
        let errorMessage = errorData.error || "Failed to create video";
        if (errorMessage.includes("row-level security") || errorMessage.includes("RLS") || errorMessage.includes("Permission denied")) {
          errorMessage = "Permission error. Please contact your administrator to configure the database service key.";
        } else if (errorMessage.includes("SUPABASE_SERVICE_ROLE_KEY") || errorMessage.includes("Service unavailable")) {
          errorMessage = "Service configuration error. Please contact your administrator.";
        }

        throw new Error(errorMessage);
      }

      const responseData = await response.json().catch(() => ({}));

      // Close modal immediately for snappy UX
      setTitle("");
      setDescription("");
      setTemplateId("");
      setDueDate(undefined);
      onOpenChange(false);

      toast({
        title: "Success",
        description: "Card created successfully",
      });

      // Optimistically add the new card to the React Query cache
      const newVideo = responseData.video;
      if (newVideo?.id) {
        const queryKey = boardId
          ? [KANBAN_QUERY_KEY, projectId, boardId]
          : [KANBAN_QUERY_KEY, projectId];
        queryClient.setQueriesData<KanbanData>(
          { queryKey },
          (old) => {
            if (!old) return old;
            const optimisticCard: KanbanVideo = {
              id: newVideo.id,
              title: newVideo.title || title.trim(),
              description: newVideo.description || description.trim() || undefined,
              status: newVideo.status || initialStatus || old.stages[0]?.name || "",
              kanban_stage_id: newVideo.kanban_stage_id || null,
              checklist_stats: { total: 0, completed: 0 },
              financial_summary: { income: 0, expenses: 0, net: 0 },
              order_index: newVideo.order_index ?? 0,
              due_date: newVideo.due_date || undefined,
              assignees: [],
              labels: [],
              comment_count: 0,
            };
            return {
              ...old,
              videos: [...old.videos, optimisticCard],
            };
          },
        );
      }

      // Background sync to get full server state
      onSuccess();
    } catch (error) {
      console.error("Error creating video:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to create card";
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">New Card</DialogTitle>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <Plus className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">New Card</h2>
            <p className="text-sm text-gray-500">Add a new card to the board</p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-5 py-4 space-y-4">
            {/* Title */}
            <div className="space-y-1.5">
              <Label htmlFor="title" className="text-xs text-muted-foreground">
                Title
              </Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter card title..."
                disabled={loading}
                className="h-10 rounded-lg border-[#E4E7EB] bg-white px-3.5 text-sm shadow-sm placeholder:text-[#9CA3AF]"
                autoFocus
              />
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Label htmlFor="description" className="text-xs text-muted-foreground">
                Description <span className="font-normal">(optional)</span>
              </Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add a description..."
                rows={2}
                disabled={loading}
                className="resize-none rounded-lg border-[#E4E7EB] bg-white px-3.5 py-2 text-sm shadow-sm placeholder:text-[#9CA3AF]"
              />
            </div>

            {/* Template & Due Date */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Template</Label>
                <Select
                  value={templateId || "none"}
                  onValueChange={(value) => setTemplateId(value === "none" ? "" : value)}
                  disabled={loading || loadingTemplates}
                >
                  <SelectTrigger className="h-10 rounded-lg border-[#E4E7EB] bg-white shadow-sm text-sm hover:bg-gray-50 transition-colors">
                    <div className="flex items-center gap-2">
                      <FileText className="h-3.5 w-3.5 text-gray-400" />
                      <SelectValue placeholder="Select template" />
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No template</SelectItem>
                    {templates.map((template) => (
                      <SelectItem key={template.id} value={template.id}>
                        {template.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Due Date</Label>
                <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={loading}
                      className={cn(
                        "h-10 w-full justify-start text-sm font-normal rounded-lg border-[#E4E7EB] bg-white shadow-sm hover:bg-gray-50 transition-colors",
                        !dueDate && "text-[#9CA3AF]"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                      {dueDate ? format(dueDate, "MMM d, yyyy") : "Select date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={dueDate}
                      onSelect={(date) => {
                        setDueDate(date);
                        setCalendarOpen(false);
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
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
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={loading || !title.trim()}
                className="bg-gray-900 hover:bg-gray-800 text-white shadow-sm"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Creating...
                  </>
                ) : (
                  "Create Card"
                )}
              </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
