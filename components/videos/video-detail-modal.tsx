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
import { createClient } from "@/lib/supabase/client";

interface VideoDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  videoId: string | null;
  onSuccess: () => void;
  creatingFromTemplate?: { stageName: string; template: { name: string; description?: string } } | null;
  initialVideo?: Record<string, unknown> | null;
  stagesFromParent?: KanbanStage[] | null;
  teamMembersFromParent?: any[] | null;
}

export function VideoDetailModal({
  open,
  onOpenChange,
  projectId,
  videoId,
  onSuccess,
  creatingFromTemplate = null,
  initialVideo = null,
  stagesFromParent = null,
  teamMembersFromParent = null,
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
  const [showSecondaryPanels, setShowSecondaryPanels] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!open || !videoId || !video) {
      setShowSecondaryPanels(false);
      return;
    }
    setShowSecondaryPanels(true);
  }, [open, videoId, video]);

  useEffect(() => {
    if (stagesFromParent !== undefined && stagesFromParent !== null) {
      setStages(stagesFromParent);
    }
  }, [stagesFromParent]);

  useEffect(() => {
    if (teamMembersFromParent !== undefined && teamMembersFromParent !== null) {
      setTeamMembers(teamMembersFromParent);
    }
  }, [teamMembersFromParent]);

  useEffect(() => {
    if (open && videoId && !creatingFromTemplate) {
      const hasMatchingInitial =
        initialVideo && (initialVideo.id as string) === videoId;
      if (hasMatchingInitial && initialVideo) {
        const normalized = {
          ...initialVideo,
          checklist_items: (initialVideo as any).checklist_items ?? [],
          financials: (initialVideo as any).financials ?? [],
        } as unknown as VideoWithDetails;
        setVideo(normalized);
        setDescription((initialVideo.description as string) || "");
        // Refresh full video (checklist, etc.) in background without blocking
        fetchVideo();
      } else {
        setVideo(null);
        fetchVideo();
      }
      if (stagesFromParent != null) setStages(stagesFromParent);
      if (teamMembersFromParent != null) setTeamMembers(teamMembersFromParent);
      if (stagesFromParent === undefined || stagesFromParent === null) fetchStages();
      if (teamMembersFromParent === undefined || teamMembersFromParent === null) fetchTeamMembers();
    }
  }, [open, videoId, projectId, creatingFromTemplate, initialVideo?.id]);

  const fetchVideo = async () => {
    if (!videoId) return;

    try {
      const url = `/api/projects/${projectId}/videos/${videoId}?_=${Date.now()}`;
      const response = await fetch(url, {
        credentials: "include",
        cache: "no-store",
      });
      if (response.ok) {
        const data = await response.json();
        setVideo(data.video);
        setDescription(data.video.description || "");
      }
    } catch (error) {
      console.error("Error fetching video:", error);
    }
  };

  /** Full refresh: refetch video and notify parent (for checklist, financials, attachments). */
  const handleVideoUpdated = () => {
    if (onSuccess) onSuccess();
    fetchVideo();
  };

  /** Light refresh: only notify parent so board/cache updates; no full video refetch (for status, description, labels, comments). */
  const handleLightUpdate = () => {
    if (onSuccess) onSuccess();
  };

  const fetchStages = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/stages`, { credentials: "include" });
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
      const response = await fetch(`/api/projects/${projectId}/team`, { credentials: "include" });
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
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        if (data?.video) {
          setVideo((prev) =>
            prev ? { ...prev, ...data.video, checklist_items: prev.checklist_items } : (data.video as VideoWithDetails)
          );
        }
        handleLightUpdate();
        toast({ title: "Status updated" });
      }
    } catch (error) {
      toast({ title: "Failed to update status", variant: "destructive" });
    }
  };

  const handleUpdateDescription = async () => {
    try {
      const supabase = createClient();
      const { getAccessToken } = await import("@/lib/utils/token");
      let token: string | null = getAccessToken();
      if (!token) {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (session?.access_token && !error) token = session.access_token;
      }
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ description }),
        credentials: "include",
        cache: "no-store",
      });

      if (response.ok) {
        const data = await response.json();
        if (data.video) {
          setVideo(data.video);
          setDescription(data.video.description ?? "");
        }
        setIsEditingDescription(false);
        toast({ title: "Description updated" });
        handleLightUpdate();
      } else {
        const err = await response.json().catch(() => ({}));
        toast({
          title: "Failed to update description",
          description: err?.error ?? undefined,
          variant: "destructive",
        });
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
          credentials: "include",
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
          credentials: "include",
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
          credentials: "include",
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
        { method: "DELETE", credentials: "include" }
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
          credentials: "include",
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
          credentials: "include",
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
        { method: "DELETE", credentials: "include" }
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

  const isCreatingFromTemplate = !!creatingFromTemplate;
  const initialVideoMatch =
    initialVideo && videoId && (initialVideo as { id?: string }).id === videoId
      ? ({
          ...initialVideo,
          checklist_items: (initialVideo as any).checklist_items ?? [],
          financials: (initialVideo as any).financials ?? [],
        } as unknown as VideoWithDetails)
      : null;
  const displayVideo: VideoWithDetails | null = isCreatingFromTemplate && creatingFromTemplate
    ? ({
        id: "",
        project_id: projectId,
        title: creatingFromTemplate.template.name,
        description: creatingFromTemplate.template.description ?? "",
        status: creatingFromTemplate.stageName,
        checklist_items: [],
        financials: [],
        template_id: undefined,
        script_id: undefined,
        video_url: undefined,
        thumbnail_url: undefined,
        publish_date: undefined,
        custom_fields: {},
        order_index: 0,
        due_date: undefined,
        is_archived: false,
        archived_at: undefined,
        completed_at: undefined,
        cover_image_url: undefined,
        created_at: "",
        updated_at: "",
      } as VideoWithDetails)
    : (video ?? initialVideoMatch);
  const displayDescription = isCreatingFromTemplate && creatingFromTemplate
    ? (creatingFromTemplate.template.description ?? "")
    : (description || (initialVideoMatch && (initialVideoMatch as any).description) || "");

  const dialogOpen = open && (!!displayVideo || !!creatingFromTemplate);

  return (
    <Dialog open={dialogOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[1000px] max-h-[90vh] overflow-hidden p-0 bg-gradient-to-br from-white via-violet-50/30 to-fuchsia-50/20 dark:from-zinc-900 dark:via-violet-950/20 dark:to-fuchsia-950/10 border border-violet-200/60 dark:border-violet-800/40 rounded-2xl shadow-2xl shadow-violet-500/10 dark:shadow-violet-900/20" aria-describedby="video-detail-description">
        <DialogHeader className="sr-only">
          <DialogTitle>{displayVideo?.title ?? creatingFromTemplate?.template.name ?? "Loading item..."}</DialogTitle>
          <p id="video-detail-description" className="sr-only">
            View and edit video details, checklist, comments, and attachments.
          </p>
        </DialogHeader>

        <div className="flex h-full max-h-[90vh]">
          <div className="flex-1 overflow-y-auto">
            <div className="p-6">
              {!displayVideo ? (
                <>
                  <div className="h-4 w-24 bg-muted rounded mb-2 animate-pulse" />
                  <div className="h-5 w-1/2 bg-muted rounded mb-3 animate-pulse" />
                  <div className="h-16 w-full bg-muted rounded mb-2 animate-pulse" />
                </>
              ) : (
                <>
                  {isCreatingFromTemplate && (
                    <div className="flex items-center gap-2 mb-3 text-sm text-muted-foreground">
                      <span className="inline-flex h-5 w-5 items-center justify-center">
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                      </span>
                      <span>Creating item…</span>
                    </div>
                  )}
                  { }
                  <Select
                    value={displayVideo.status}
                    onValueChange={isCreatingFromTemplate ? undefined : handleStatusChange}
                    disabled={isCreatingFromTemplate}
                  >
                    <SelectTrigger className="w-fit border-0 bg-gradient-to-r from-violet-100 to-fuchsia-100 hover:from-violet-200 hover:to-fuchsia-200 dark:from-violet-900/50 dark:to-fuchsia-900/50 dark:hover:from-violet-800/50 dark:hover:to-fuchsia-800/50 h-8 px-3 text-sm font-medium text-violet-800 dark:text-violet-200 mb-3 rounded-lg shadow-sm">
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
                  <h2 className="text-2xl font-bold mb-4 bg-gradient-to-r from-violet-800 via-fuchsia-700 to-indigo-800 dark:from-violet-200 dark:via-fuchsia-200 dark:to-indigo-200 bg-clip-text text-transparent">{displayVideo.title}</h2>

                  { }
                  {videoId && (
                    <VideoMetadataSection
                      projectId={projectId}
                      videoId={videoId}
                      dueDate={displayVideo.due_date}
                      onUpdate={handleLightUpdate}
                    />
                  )}

                  { }
                  <div className="mb-6">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md">
                        <FileText className="h-4 w-4" />
                      </div>
                      <h3 className="font-semibold text-emerald-800 dark:text-emerald-200">Description</h3>
                    </div>
                    {!isCreatingFromTemplate && isEditingDescription ? (
                      <div className="space-y-2">
                        <Textarea
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Add a more detailed description..."
                          rows={4}
                          className="resize-none border border-emerald-200/80 dark:border-emerald-800/50 rounded-xl bg-white/80 dark:bg-zinc-800/80 focus-visible:ring-emerald-500 data-placeholder:text-zinc-400"
                          autoFocus
                        />
                        <div className="flex gap-2">
                          <Button size="sm" className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white border-0 shadow-md rounded-lg" onClick={handleUpdateDescription}>
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 rounded-lg"
                            onClick={() => {
                              setIsEditingDescription(false);
                              setDescription(video?.description || "");
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`min-h-[80px] text-sm p-4 rounded-xl border border-emerald-200/60 dark:border-emerald-800/40 bg-white/60 dark:bg-zinc-800/40 text-zinc-800 dark:text-zinc-200 ${!isCreatingFromTemplate ? "cursor-text hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 transition-colors" : ""}`}
                        onClick={() => !isCreatingFromTemplate && setIsEditingDescription(true)}
                      >
                        {displayDescription || (
                          <span className="text-zinc-400 dark:text-zinc-500">
                            {isCreatingFromTemplate ? "Item is being created…" : "Add a more detailed description..."}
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
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md">
                            <CheckCircle2 className="h-4 w-4" />
                          </div>
                          <h3 className="font-semibold text-amber-800 dark:text-amber-200">Checklist</h3>
                        </div>
                        <Button variant="ghost" size="sm" className="h-8 text-xs text-zinc-500 hover:text-rose-600 rounded-lg">
                          Delete
                        </Button>
                      </div>

                      { }
                      {totalItems > 0 && (
                        <div className="mb-3">
                          <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 mb-1 font-medium">
                            <span>{Math.round((completedItems / totalItems) * 100)}%</span>
                          </div>
                          <div className="w-full bg-amber-100/80 dark:bg-amber-900/30 rounded-full h-2.5">
                            <div
                              className="h-2.5 rounded-full transition-all bg-gradient-to-r from-amber-500 to-orange-500"
                              style={{ width: `${(completedItems / totalItems) * 100}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        {displayVideo.checklist_items
                          ?.filter((item: any) => item.stage_name === displayVideo.status)
                          .map((item) => (
                            <div
                              key={item.id}
                              className="flex items-start gap-3 p-4 rounded-xl border border-amber-200/60 dark:border-amber-800/40 bg-white/80 dark:bg-zinc-800/50 hover:bg-amber-50/50 dark:hover:bg-amber-950/20 group transition-all cursor-move shadow-sm"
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
                                  className="mt-1 shrink-0"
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
                                    <SelectTrigger className="h-7 w-40 text-xs border-amber-200/80 dark:border-amber-800/50 rounded-lg text-zinc-800 dark:text-zinc-200 data-placeholder:text-zinc-400 focus:ring-amber-500">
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
                                  className="h-8 w-8 opacity-0 group-hover:opacity-100 shrink-0"
                                  onClick={() => handleDeleteChecklistItem(item.id)}
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          ))}

                        {displayVideo.checklist_items?.filter((item: any) => item.stage_name === displayVideo.status).length === 0 && (
                          <div className="text-center py-8 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/40 dark:border-amber-800/30">
                            <p className="text-sm font-medium text-amber-800 dark:text-amber-200">No tasks for this stage yet.</p>
                            <p className="text-xs mt-1 text-amber-600/80 dark:text-amber-300/80">Add a task below to get started.</p>
                          </div>
                        )}
                      </div>

                      {!isCreatingFromTemplate && (
                        <div className="flex gap-2 pt-2 border-t border-amber-200/60 dark:border-amber-800/40">
                          <Input
                            placeholder="Add checklist item..."
                            value={newChecklistItem}
                            onChange={(e) => setNewChecklistItem(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                handleAddChecklistItem();
                              }
                            }}
                            className="border-amber-200/80 dark:border-amber-800/50 rounded-lg placeholder:text-zinc-400 focus-visible:ring-amber-500"
                          />
                          <Button onClick={handleAddChecklistItem} size="sm" className="bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white border-0 shadow-md rounded-lg">
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  { }
                  <div className="mt-6">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md">
                        <Paperclip className="h-4 w-4" />
                      </div>
                      <h3 className="font-semibold text-indigo-800 dark:text-indigo-200">Attachments</h3>
                    </div>
                    {videoId && showSecondaryPanels ? (
                      <VideoAttachmentsTab
                        projectId={projectId}
                        videoId={videoId}
                      />
                    ) : (
                      <div className="py-6 text-center text-sm text-muted-foreground">
                        {isCreatingFromTemplate ? "Creating item…" : "Loading…"}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="w-96 border-l border-violet-200/60 dark:border-violet-800/40 bg-gradient-to-b from-white to-violet-50/30 dark:from-zinc-900 dark:to-violet-950/20 overflow-y-auto">
            <div className="p-6">
              <div className="mb-4 pb-3 border-b border-violet-200/60 dark:border-violet-800/40">
                <h3 className="font-semibold flex items-center gap-2 text-violet-800 dark:text-violet-200">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-md">
                    <MessageSquare className="h-4 w-4" />
                  </span>
                  Comments and activity
                </h3>
              </div>
              {video && videoId ? (
                <VideoCommentsTab
                  projectId={projectId}
                  videoId={videoId}
                  onChange={handleLightUpdate}
                />
              ) : isCreatingFromTemplate ? (
                <div className="text-sm text-muted-foreground py-4">
                  Creating item… Comments will appear when ready.
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
