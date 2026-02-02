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

interface CreateVideoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onSuccess: () => void;
}

export function CreateVideoModal({
  open,
  onOpenChange,
  projectId,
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
        description: "Please enter a video title",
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

      toast({
        title: "Success",
        description: "Video created successfully",
      });

      setTitle("");
      setDescription("");
      setTemplateId("");
      setDueDate(undefined);
      onOpenChange(false);
      onSuccess();
    } catch (error) {
      console.error("Error creating video:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to create item";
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
      <DialogContent className="sm:max-w-[500px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle className="text-lg font-semibold flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Plus className="h-4 w-4 text-primary" />
            </div>
            New Item
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          {/* Title & Description */}
          <div className="px-6 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title" className="text-sm font-medium text-foreground">
                Title
              </Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter item title..."
                disabled={loading}
                className="h-10"
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description" className="text-sm font-medium text-foreground">
                Description <span className="text-muted-foreground font-normal">(optional)</span>
              </Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add a description..."
                rows={3}
                disabled={loading}
                className="resize-none"
              />
            </div>
          </div>

          {/* Optional fields */}
          <div className="px-6 py-4 grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">Template</Label>
              <Select
                value={templateId || "none"}
                onValueChange={(value) => setTemplateId(value === "none" ? "" : value)}
                disabled={loading || loadingTemplates}
              >
                <SelectTrigger className="h-10 hover:bg-gray-100 transition-colors">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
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

            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">Due Date</Label>
              <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={loading}
                    className={cn(
                      "h-10 w-full justify-start text-sm font-normal hover:bg-gray-100 transition-colors",
                      !dueDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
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

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 px-6 py-4 bg-gray-50/50">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading || !title.trim()}
              className="bg-gray-900 hover:bg-black text-white"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Creating...
                </>
              ) : (
                "Create Item"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
