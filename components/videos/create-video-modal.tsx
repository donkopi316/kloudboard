"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Calendar, Tag, Users } from "lucide-react";
import { VideoTemplate } from "@/lib/types/video.types";

interface CreateVideoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  /** Called after create. Receives the created video so the board can show it immediately. */
  onSuccess: (video?: { id: string; title: string; status: string; [k: string]: unknown }) => void;
  /** First kanban stage name. When provided, new videos are created in this stage. */
  firstStageName?: string;
}

export function CreateVideoModal({
  open,
  onOpenChange,
  projectId,
  onSuccess,
  firstStageName,
}: CreateVideoModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [templateId, setTemplateId] = useState<string>("");
  const [dueDate, setDueDate] = useState("");
  const [templates, setTemplates] = useState<VideoTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      fetchTemplates();
    }
  }, [open, projectId]);

  const fetchTemplates = async () => {
    setLoadingTemplates(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/templates`);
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
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(`/api/projects/${projectId}/videos`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          template_id: templateId || undefined,
          due_date: dueDate ? new Date(`${dueDate}T23:59:59`).toISOString() : undefined,
          ...(firstStageName ? { status: firstStageName } : {}),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error("API error:", errorData);
        throw new Error(errorData.error || "Failed to create video");
      }

      const data = await response.json();
      const created = data.video as { id: string; title: string; status: string; [k: string]: unknown } | undefined;

      toast({
        title: "Success",
        description: "Video created successfully",
      });

      setTitle("");
      setDescription("");
      setTemplateId("");
      setDueDate("");
      onOpenChange(false);
      onSuccess(created);
    } catch (error) {
      console.error("Error creating video:", error);
      toast({
        title: "Error",
        description: "Failed to create item",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] bg-[#ffffff] !rounded-[5px]">
        <DialogHeader>
          <DialogTitle>Create New Item</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="title">Title *</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="New Item Title"
              disabled={loading}
              className="rounded-[5px] border-[#e2e5e9] shadow-none"
            />
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of the item..."
              rows={3}
              disabled={loading}
              className="rounded-[5px] border-[#e2e5e9] shadow-none"
            />
          </div>

          <div>
            <Label htmlFor="template">Template (Optional)</Label>
            <Select
              value={templateId || "none"}
              onValueChange={(value) => setTemplateId(value === "none" ? "" : value)}
              disabled={loading || loadingTemplates}
            >
              <SelectTrigger className="rounded-[5px] border-[#e2e5e9] shadow-none">
                <SelectValue placeholder="Start from scratch or choose a template" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No template (blank)</SelectItem>
                {templates.map((template) => (
                  <SelectItem key={template.id} value={template.id}>
                    {template.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {loadingTemplates && (
              <p className="text-xs text-muted-foreground mt-1">
                Loading templates...
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="dueDate" className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Due Date (Optional)
            </Label>
            <Input
              id="dueDate"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              disabled={loading}
              className="rounded-[5px] border-[#e2e5e9] shadow-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
              className="h-[34px] !rounded-[5px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="h-[34px] !rounded-[5px] bg-[#2463eb] hover:bg-[#3B82F6] active:bg-[#1D4ED8] text-white"
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Video
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
