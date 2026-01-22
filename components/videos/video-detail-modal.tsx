"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, CheckCircle2, FileText, X, MessageSquare, Paperclip } from "lucide-react";
import { VideoWithDetails, VideoChecklistItem, VideoFinancial, KanbanStage } from "@/lib/types/video.types";
import { VideoCommentsTab } from "./video-comments-tab";
import { VideoAttachmentsTab } from "./video-attachments-tab";
import { VideoMetadataSection } from "./video-metadata-section";

interface VideoDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  videoId: string | null;
  onSuccess: () => void;
}

export function VideoDetailModal({
  open,
  onOpenChange,
  projectId,
  videoId,
  onSuccess,
}: VideoDetailModalProps) {
  const [video, setVideo] = useState<VideoWithDetails | null>(null);
  const [stages, setStages] = useState<KanbanStage[]>([]);
  const [newChecklistItem, setNewChecklistItem] = useState("");
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [description, setDescription] = useState("");
  const [newFinancial, setNewFinancial] = useState({
    type: "income" as "income" | "expense",
    category: "",
    amount: "",
    description: "",
  });
  const [editingFinancial, setEditingFinancial] = useState<VideoFinancial | null>(null);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const { toast } = useToast();

  useEffect(() => {
    if (open && videoId) {
      fetchVideo();
      fetchStages();
      fetchTeamMembers();
    }
  }, [open, videoId, projectId]);

  const fetchVideo = async () => {
    if (!videoId) return;

    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}`);
      if (response.ok) {
        const data = await response.json();
        setVideo(data.video);
        setDescription(data.video.description || "");
      }
    } catch (error) {
      console.error("Error fetching video:", error);
    }
  };

  const handleVideoUpdated = () => {
    if (onSuccess) {
      onSuccess();
    }
    fetchVideo();
  };

  const fetchStages = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/stages`);
      if (response.ok) {
        const data = await response.json();
        setStages(data.stages || []);
      }
    } catch (error) {
      console.error("Error fetching stages:", error);
    }
  };

  const fetchTeamMembers = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/team`);
      if (response.ok) {
        const data = await response.json();
        setTeamMembers(data.members || []);
      }
    } catch (error) {
      console.error("Error fetching team members:", error);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      if (response.ok) {
        handleVideoUpdated();
        toast({ title: "Status updated" });
      }
    } catch (error) {
      toast({ title: "Failed to update status", variant: "destructive" });
    }
  };

  const handleUpdateDescription = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description }),
      });

      if (response.ok) {
        handleVideoUpdated();
        setIsEditingDescription(false);
        toast({ title: "Description updated" });
      }
    } catch (error) {
      toast({ title: "Failed to update description", variant: "destructive" });
    }
  };

  const handleToggleChecklistItem = async (item: VideoChecklistItem) => {
    if (!video) return;

    try {
      const response = await fetch(
        `/api/projects/${projectId}/videos/${video.id}/stage-checklist/${item.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_completed: !item.is_completed }),
        }
      );

      if (response.ok) {
        handleVideoUpdated();
      }
    } catch (error) {
      console.error("Error toggling checklist item:", error);
    }
  };

  const handleAssignChecklistItem = async (itemId: string, userId: string | null) => {
    if (!video) return;

    try {
      const response = await fetch(
        `/api/projects/${projectId}/videos/${video.id}/stage-checklist/${itemId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assigned_to: userId }),
        }
      );

      if (response.ok) {
        handleVideoUpdated();
      }
    } catch (error) {
      console.error("Error assigning checklist item:", error);
    }
  };

  const handleAddChecklistItem = async () => {
    if (!video || !newChecklistItem.trim()) return;

    try {
      const response = await fetch(
        `/api/projects/${projectId}/videos/${video.id}/checklist`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: newChecklistItem.trim() }),
        }
      );

      if (response.ok) {
        setNewChecklistItem("");
        handleVideoUpdated();
      }
    } catch (error) {
      console.error("Error adding checklist item:", error);
    }
  };

  const handleDeleteChecklistItem = async (itemId: string) => {
    if (!video) return;

    try {
      const response = await fetch(
        `/api/projects/${projectId}/videos/${video.id}/checklist/${itemId}`,
        {
          method: "DELETE",
        }
      );

      if (response.ok) {
        handleVideoUpdated();
      }
    } catch (error) {
      console.error("Error deleting checklist item:", error);
    }
  };

  const handleAddFinancial = async () => {
    if (!video || !newFinancial.category || !newFinancial.amount) {
      toast({
        title: "Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    try {
      const response = await fetch(
        `/api/projects/${projectId}/videos/${video.id}/financials`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: newFinancial.type,
            category: newFinancial.category,
            amount: parseFloat(newFinancial.amount),
            description: newFinancial.description || undefined,
          }),
        }
      );

      if (response.ok) {
        setNewFinancial({
          type: "income",
          category: "",
          amount: "",
          description: "",
        });
        handleVideoUpdated();
        toast({
          title: "Success",
          description: "Financial record added",
        });
      }
    } catch (error) {
      console.error("Error adding financial:", error);
      toast({
        title: "Error",
        description: "Failed to add financial record",
        variant: "destructive",
      });
    }
  };

  const handleEditFinancial = (financial: VideoFinancial) => {
    setEditingFinancial(financial);
    setNewFinancial({
      type: financial.type,
      category: financial.category,
      amount: financial.amount.toString(),
      description: financial.description || "",
    });
  };

  const handleUpdateFinancial = async () => {
    if (!video || !editingFinancial || !newFinancial.category || !newFinancial.amount) {
      toast({
        title: "Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    try {
      const response = await fetch(
        `/api/projects/${projectId}/videos/${video.id}/financials/${editingFinancial.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: newFinancial.type,
            category: newFinancial.category,
            amount: parseFloat(newFinancial.amount),
            description: newFinancial.description || undefined,
          }),
        }
      );

      if (response.ok) {
        setNewFinancial({
          type: "income",
          category: "",
          amount: "",
          description: "",
        });
        setEditingFinancial(null);
        handleVideoUpdated();
        toast({
          title: "Success",
          description: "Financial record updated",
        });
      }
    } catch (error) {
      console.error("Error updating financial:", error);
      toast({
        title: "Error",
        description: "Failed to update financial record",
        variant: "destructive",
      });
    }
  };

  const handleDeleteFinancial = async (financialId: string) => {
    if (!video) return;

    try {
      const response = await fetch(
        `/api/projects/${projectId}/videos/${video.id}/financials/${financialId}`,
        {
          method: "DELETE",
        }
      );

      if (response.ok) {
        handleVideoUpdated();
        toast({
          title: "Success",
          description: "Financial record deleted",
        });
      }
    } catch (error) {
      console.error("Error deleting financial:", error);
      toast({
        title: "Error",
        description: "Failed to delete financial record",
        variant: "destructive",
      });
    }
  };

  const handleCancelEdit = () => {
    setEditingFinancial(null);
    setNewFinancial({
      type: "income",
      category: "",
      amount: "",
      description: "",
    });
  };

  const calculateFinancialSummary = () => {
    if (!video?.financials) return { income: 0, expenses: 0, net: 0 };

    const income = video.financials
      .filter((f) => f.type === "income")
      .reduce((sum, f) => sum + Number(f.amount), 0);

    const expenses = video.financials
      .filter((f) => f.type === "expense")
      .reduce((sum, f) => sum + Number(f.amount), 0);

    return { income, expenses, net: income - expenses };
  };

  const financialSummary = video ? calculateFinancialSummary() : { income: 0, expenses: 0, net: 0 };
  const currentStageItems = video?.checklist_items?.filter((i: any) => i.stage_name === video.status) || [];
  const completedItems = currentStageItems.filter((i) => i.is_completed).length;
  const totalItems = currentStageItems.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[1000px] max-h-[90vh] overflow-hidden p-0">
        { }
        <DialogHeader className="sr-only">
          <DialogTitle>{video?.title || "Loading item..."}</DialogTitle>
        </DialogHeader>

        <div className="flex h-full max-h-[90vh]">
          { }
          <div className="flex-1 overflow-y-auto">
            <div className="p-6">
              {!video ? (
                <>
                  <div className="h-4 w-24 bg-muted rounded mb-2 animate-pulse" />
                  <div className="h-5 w-1/2 bg-muted rounded mb-3 animate-pulse" />
                  <div className="h-16 w-full bg-muted rounded mb-2 animate-pulse" />
                </>
              ) : (
                <>
                  { }
                  <Select value={video.status} onValueChange={handleStatusChange}>
                    <SelectTrigger className="w-fit border-0 bg-primary/10 hover:bg-primary/20 h-8 px-3 text-sm font-medium mb-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {stages.map((stage) => (
                        <SelectItem key={stage.id} value={stage.name}>
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: stage.color }} />
                            {stage.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  { }
                  <h2 className="text-2xl font-semibold mb-4">{video.title}</h2>

                  { }
                  <VideoMetadataSection
                    projectId={projectId}
                    videoId={video.id}
                    dueDate={video.due_date}
                    onUpdate={handleVideoUpdated}
                  />

                  { }
                  <div className="mb-6">
                    <div className="flex items-center gap-2 mb-3">
                      <FileText className="h-5 w-5" />
                      <h3 className="font-semibold">Description</h3>
                    </div>
                    {isEditingDescription ? (
                      <div className="space-y-2">
                        <Textarea
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Add a more detailed description..."
                          rows={4}
                          className="resize-none"
                          autoFocus
                        />
                        <div className="flex gap-2">
                          <Button size="sm" onClick={handleUpdateDescription}>
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setIsEditingDescription(false);
                              setDescription(video.description || "");
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className="min-h-[80px] text-sm text-muted-foreground p-3 rounded-md cursor-text hover:bg-muted/30 transition-colors border-2 border-input"
                        onClick={() => setIsEditingDescription(true)}
                      >
                        {video.description || (
                          <span className="italic text-muted-foreground/60">
                            Add a more detailed description...
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  { }
                  {totalItems > 0 && (
                    <div className="mt-6">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-5 w-5" />
                          <h3 className="font-semibold">Checklist</h3>
                        </div>
                        <Button variant="ghost" size="sm" className="h-8 text-xs">
                          Delete
                        </Button>
                      </div>

                      { }
                      {totalItems > 0 && (
                        <div className="mb-3">
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                            <span>{Math.round((completedItems / totalItems) * 100)}%</span>
                          </div>
                          <div className="w-full bg-muted rounded-full h-2">
                            <div
                              className="bg-primary h-2 rounded-full transition-all"
                              style={{ width: `${(completedItems / totalItems) * 100}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        {video.checklist_items
                          ?.filter((item: any) => item.stage_name === video.status)
                          .map((item) => (
                            <div
                              key={item.id}
                              className="flex items-start gap-3 p-4 rounded-lg border bg-card hover:bg-muted/50 hover:shadow-md group transition-all cursor-move"
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData("text/plain", item.id);
                                e.currentTarget.style.opacity = "0.5";
                              }}
                              onDragEnd={(e) => {
                                e.currentTarget.style.opacity = "1";
                              }}
                            >
                              <div
                                onMouseDown={(e) => e.stopPropagation()}
                                onDragStart={(e) => e.preventDefault()}
                                draggable={false}
                              >
                                <Checkbox
                                  checked={item.is_completed}
                                  onCheckedChange={() => handleToggleChecklistItem(item)}
                                  className="mt-1 flex-shrink-0"
                                />
                              </div>
                              <div className="flex-1 min-w-0 select-none">
                                <span
                                  className={`block text-base font-medium ${item.is_completed ? "line-through text-muted-foreground" : ""
                                    }`}
                                >
                                  {item.title}
                                </span>
                                {item.description && (
                                  <p className="text-sm text-muted-foreground mt-1">
                                    {item.description}
                                  </p>
                                )}
                                <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                                  <span>Assigned to</span>
                                  <Select
                                    value={item.assigned_to || "unassigned"}
                                    onValueChange={(value) =>
                                      handleAssignChecklistItem(item.id, value === "unassigned" ? null : value)
                                    }
                                  >
                                    <SelectTrigger className="h-7 w-40 text-xs">
                                      <SelectValue placeholder="Unassigned" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="unassigned">Unassigned</SelectItem>
                                      {teamMembers.map((member) => (
                                        <SelectItem key={member.user_id} value={member.user_id}>
                                          {member.email || member.user_id}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>
                              <div
                                onMouseDown={(e) => e.stopPropagation()}
                                onDragStart={(e) => e.preventDefault()}
                                draggable={false}
                              >
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 opacity-0 group-hover:opacity-100 flex-shrink-0"
                                  onClick={() => handleDeleteChecklistItem(item.id)}
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          ))}

                        {video.checklist_items?.filter((item: any) => item.stage_name === video.status).length === 0 && (
                          <div className="text-center py-8 text-muted-foreground">
                            <p className="text-sm">No tasks for this stage yet.</p>
                            <p className="text-xs mt-1">Add a task below to get started.</p>
                          </div>
                        )}
                      </div>

                      <div className="flex gap-2 pt-2 border-t">
                        <Input
                          placeholder="Add checklist item..."
                          value={newChecklistItem}
                          onChange={(e) => setNewChecklistItem(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleAddChecklistItem();
                            }
                          }}
                        />
                        <Button onClick={handleAddChecklistItem} size="sm">
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}

                  { }
                  <div className="mt-6">
                    <div className="flex items-center gap-2 mb-3">
                      <Paperclip className="h-5 w-5" />
                      <h3 className="font-semibold">Attachments</h3>
                    </div>
                    <VideoAttachmentsTab
                      projectId={projectId}
                      videoId={videoId || ""}
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          { }
          <div className="w-96 border-l bg-muted/20 overflow-y-auto">
            <div className="p-6">
              <div className="mb-4">
                <h3 className="font-semibold flex items-center gap-2">
                  <MessageSquare className="h-5 w-5" />
                  Comments and activity
                </h3>
              </div>
              <VideoCommentsTab
                projectId={projectId}
                videoId={videoId || ""}
                onChange={handleVideoUpdated}
              />
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
