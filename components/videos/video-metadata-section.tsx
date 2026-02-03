"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AvatarImage } from "@/components/ui/avatar-image";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { useToast } from "@/hooks/use-toast";
import { Tag, User, Calendar, Plus, X, CheckCircle2, Loader2 } from "lucide-react";
import { VideoLabel, VideoAssignee } from "@/lib/types/video.types";
import { createClient } from "@/lib/supabase/client";

interface VideoMetadataSectionProps {
  projectId: string;
  videoId: string;
  dueDate?: string;
  /** Current video status (e.g. "todo") so new checklist items appear in the current stage. */
  currentStatus?: string;
  onUpdate: () => void;
}

export function VideoMetadataSection({
  projectId,
  videoId,
  dueDate,
  currentStatus,
  onUpdate,
}: VideoMetadataSectionProps) {
  const [labels, setLabels] = useState<VideoLabel[] | null>(null);
  const [assignedLabels, setAssignedLabels] = useState<any[] | null>(null);
  const [assignees, setAssignees] = useState<VideoAssignee[] | null>(null);
  const [teamMembers, setTeamMembers] = useState<any[] | null>(null);
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState("#6366f1");
  const [isCreatingLabel, setIsCreatingLabel] = useState(false);
  const [pendingLabelId, setPendingLabelId] = useState<string | null>(null);
  const [checklistTitle, setChecklistTitle] = useState("Checklist");
  const [isChecklistPopoverOpen, setIsChecklistPopoverOpen] = useState(false);
  const [isCreatingChecklist, setIsCreatingChecklist] = useState(false);
  const [isUpdatingDueDate, setIsUpdatingDueDate] = useState(false);
  const { toast } = useToast();

  const isLoading = labels === null || assignedLabels === null || assignees === null || teamMembers === null;

  useEffect(() => {
    fetchAllData();
  }, [projectId, videoId]);

  const fetchAllData = async () => {
    setLabels(null);
    setAssignedLabels(null);
    setAssignees(null);
    setTeamMembers(null);

    await Promise.all([
      fetchLabels(),
      fetchAssignedLabels(),
      fetchAssignees(),
      fetchTeamMembers(),
    ]);
  };

  const fetchLabels = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/labels`, { credentials: "include" });
      if (response.ok) {
        const data = await response.json();
        setLabels(data);
      } else {
        setLabels([]);
      }
    } catch (error) {
      setLabels([]);
    }
  };

  const fetchAssignedLabels = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/labels`, { credentials: "include" });
      if (response.ok) {
        const data = await response.json();
        setAssignedLabels(Array.isArray(data?.labels) ? data.labels : []);
      } else {
        setAssignedLabels([]);
      }
    } catch (error) {
      setAssignedLabels([]);
    }
  };

  const fetchAssignees = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/assignees`, { credentials: "include" });
      if (response.ok) {
        const data = await response.json();
        setAssignees(Array.isArray(data?.assignees) ? data.assignees : []);
      } else {
        setAssignees([]);
      }
    } catch (error) {
      setAssignees([]);
    }
  };

  const fetchTeamMembers = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/team`, { credentials: "include" });
      if (response.ok) {
        const data = await response.json();
        setTeamMembers(data.members || []);
      } else {
        setTeamMembers([]);
      }
    } catch (error) {
      setTeamMembers([]);
    }
  };

  const handleCreateLabel = async () => {
    const name = newLabelName.trim();
    if (!name) {
      toast({
        title: "Enter a label name",
        description: "Type a name in the field above, then click Create.",
        variant: "destructive",
      });
      return;
    }

    setIsCreatingLabel(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/labels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, color: newLabelColor }),
        credentials: "include",
      });

      if (response.ok) {
        setNewLabelName("");
        await fetchLabels();
        toast({ title: "Label created" });
      } else {
        const text = await response.text();
        let description = "Run supabase-migrations/apply-labels.sql in Supabase SQL Editor. See APPLY_LABELS_MIGRATION.md.";
        try {
          const json = JSON.parse(text);
          if (json.error) description = json.error;
        } catch {
          if (text) description = text;
        }
        toast({
          title: "Could not create label",
          description,
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Could not create label",
        description: error instanceof Error ? error.message : "Network or server error.",
        variant: "destructive",
      });
    } finally {
      setIsCreatingLabel(false);
    }
  };

  const handleAddLabel = async (labelId: string) => {
    if (pendingLabelId) return;
    setPendingLabelId(labelId);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/labels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ labelId }),
        credentials: "include",
      });

      if (response.ok) {
        await fetchAssignedLabels();
        onUpdate();
      } else {
        const data = await response.json().catch(() => ({}));
        toast({
          title: "Feature not available",
          description: (data?.error as string) || "Run supabase-migrations/apply-labels.sql in Supabase SQL Editor. See APPLY_LABELS_MIGRATION.md.",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.log("Labels feature not available");
    } finally {
      setPendingLabelId(null);
    }
  };

  const handleRemoveLabel = async (labelId: string) => {
    if (pendingLabelId) return;
    setPendingLabelId(labelId);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/labels?labelId=${labelId}`,
        { method: "DELETE", credentials: "include" }
      );

      if (response.ok) {
        await fetchAssignedLabels();
        onUpdate();
      }
    } catch (error) {
      console.log("Labels feature not available");
    } finally {
      setPendingLabelId(null);
    }
  };

  const handleAddAssignee = async (userId: string) => {
    try {
      const headers: HeadersInit = { "Content-Type": "application/json" };
      const supabase = createClient();
      if (supabase) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
      }
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/assignees`, {
        method: "POST",
        headers,
        body: JSON.stringify({ userId }),
        credentials: "include",
      });

      // Handle 503 (expected when table is missing) without logging as error
      if (response.status === 503) {
        const data = await response.json().catch(() => ({}));
        const errorMsg = typeof data.error === "string" ? data.error : "";
        toast({
          title: "Feature not available",
          description: errorMsg || "Assignees feature requires database migration. Run supabase-migrations/apply-assignees.sql in Supabase SQL Editor.",
          variant: "destructive"
        });
        return;
      }

      const data = await response.json().catch(() => ({}));
      const details = typeof data.details === "string" ? data.details : "";
      const errorMsg = typeof data.error === "string" ? data.error : "";
      const isTableMissing =
        data.migrationRequired ||
        /video_assignees.*(does not exist|not found|was not found)|relation.*video_assignees|database migration/i.test(details + " " + errorMsg);
      if (isTableMissing) {
        toast({
          title: "Feature not available",
          description: "Assignees feature requires database migration. Run supabase-migrations/apply-assignees.sql in Supabase SQL Editor.",
          variant: "destructive"
        });
        return;
      }
      if (response.status === 409) {
        toast({
          title: "Already assigned",
          description: data.error ?? "User is already assigned to this item.",
          variant: "destructive"
        });
        return;
      }
      if (response.ok) {
        fetchAssignees();
        onUpdate();
      } else {
        const errorMsg = data.error || "Error";
        const detailsMsg = data.details || data.hint || "Could not add member.";
        const fullMsg = `${errorMsg}: ${detailsMsg}`;

        console.error("Failed to add assignee:", {
          status: response.status,
          statusText: response.statusText,
          error: data.error,
          details: data.details,
          code: data.code,
          hint: data.hint,
          fullData: data
        });

        toast({
          title: errorMsg,
          description: fullMsg.length > 200 ? detailsMsg : fullMsg,
          variant: "destructive"
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Could not add member. Try again.",
        variant: "destructive"
      });
    }
  };

  const handleRemoveAssignee = async (userId: string) => {
    try {
      const headers: HeadersInit = {};
      const supabase = createClient();
      if (supabase) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
      }
      const response = await fetch(
        `/api/projects/${projectId}/videos/${videoId}/assignees?userId=${userId}`,
        { method: "DELETE", headers, credentials: "include" }
      );

      if (response.status === 204) {
        fetchAssignees();
        onUpdate();
        return;
      }

      // Handle 503 (expected when table is missing) without logging as error
      if (response.status === 503) {
        const data = await response.json().catch(() => ({}));
        const errorMsg = typeof data.error === "string" ? data.error : "";
        toast({
          title: "Feature not available",
          description: errorMsg || "Assignees feature requires database migration. Run supabase-migrations/apply-assignees.sql in Supabase SQL Editor.",
          variant: "destructive"
        });
        return;
      }

      const data = await response.json().catch(() => ({}));
      const details = typeof data.details === "string" ? data.details : "";
      const errorMsg = typeof data.error === "string" ? data.error : "";
      const isTableMissing =
        data.migrationRequired ||
        /video_assignees.*(does not exist|not found|was not found)|relation.*video_assignees|database migration/i.test(details + " " + errorMsg);
      if (isTableMissing) {
        toast({
          title: "Feature not available",
          description: "Assignees feature requires database migration. Run supabase-migrations/apply-assignees.sql in Supabase SQL Editor.",
          variant: "destructive"
        });
        return;
      }
      if (response.ok) {
        fetchAssignees();
        onUpdate();
      } else {
        const msg = data.details ?? data.error ?? "Could not remove member.";
        toast({
          title: data.error ?? "Error",
          description: typeof msg === "string" ? msg : "Could not remove member.",
          variant: "destructive"
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Could not remove member. Try again.",
        variant: "destructive"
      });
    }
  };

  const handleUpdateDueDate = async (newDate: string) => {
    const newDateTime = newDate ? new Date(newDate).getTime() : null;
    const currentDateTime = dueDate ? new Date(dueDate).getTime() : null;
    if (newDateTime === currentDateTime) return;

    setIsUpdatingDueDate(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ due_date: newDate || null }),
        credentials: "include",
      });

      if (response.ok) {
        onUpdate();
        toast({ title: newDate ? "Due date updated" : "Due date removed" });
      } else {
        toast({ title: "Failed to update due date", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Failed to update due date", variant: "destructive" });
    } finally {
      setIsUpdatingDueDate(false);
    }
  };

  const handleCreateChecklist = async () => {
    if (!checklistTitle.trim()) {
      toast({ title: "Please enter a checklist title", variant: "destructive" });
      return;
    }

    setIsCreatingChecklist(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/checklist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: checklistTitle,
          stage_name: currentStatus || "default",
          is_header: true,
        }),
        credentials: "include",
      });

      if (response.ok) {
        setChecklistTitle("Checklist");
        setIsChecklistPopoverOpen(false);
        onUpdate();
        toast({ title: "Checklist created" });
      } else {
        toast({ title: "Failed to create checklist", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Failed to create checklist", variant: "destructive" });
    } finally {
      setIsCreatingChecklist(false);
    }
  };

  const labelColors = [
    "#ef4444", "#f97316", "#f59e0b", "#84cc16", "#10b981",
    "#06b6d4", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899",
  ];

  if (isLoading) {
    return (
      <div className="mb-4 space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="h-8 w-20 rounded-md bg-gray-300 animate-pulse" />
          <div className="h-8 w-20 rounded-md bg-gray-300 animate-pulse" />
          <div className="h-8 w-24 rounded-md bg-gray-300 animate-pulse" />
          <div className="h-8 w-24 rounded-md bg-gray-300 animate-pulse" />
        </div>

        <div className="flex gap-2">
          <div className="h-7 w-32 rounded-full bg-gray-200 animate-pulse" />
          <div className="h-7 w-24 rounded-full bg-gray-200 animate-pulse" />
        </div>

        <div className="flex gap-2">
          <div className="h-6 w-16 rounded-md bg-gray-200 animate-pulse" />
          <div className="h-6 w-20 rounded-md bg-gray-200 animate-pulse" />
          <div className="h-6 w-14 rounded-md bg-gray-200 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <>
      { }
      <div className="flex items-center gap-2 flex-wrap mb-4">
        { }
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-8 border-violet-200/80 bg-gradient-to-r from-violet-50 to-fuchsia-50 text-violet-700 hover:from-violet-100 hover:to-fuchsia-100 hover:border-violet-300 dark:border-violet-900/50 dark:from-violet-950/40 dark:to-fuchsia-950/40 dark:text-violet-200 dark:hover:from-violet-900/50 dark:hover:to-fuchsia-900/50"
            >
              <Tag className="h-3.5 w-3.5 mr-1.5" />
              Labels
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-0 rounded-2xl border border-violet-100 shadow-xl shadow-violet-500/10 overflow-hidden bg-white dark:border-violet-900/50 dark:bg-zinc-900 dark:shadow-violet-500/5" align="start">
            <div className="bg-gradient-to-br from-violet-50 to-fuchsia-50 dark:from-violet-950/40 dark:to-fuchsia-950/30 px-4 py-3 border-b border-violet-100/80 dark:border-violet-800/50">
              <p className="text-sm font-semibold text-violet-800 dark:text-violet-200 flex items-center gap-2">
                <span className="size-2 rounded-full bg-violet-500" />
                Labels
              </p>
            </div>
            <div className="p-3 space-y-3">
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {labels.map((label) => {
                  const isAssigned = (Array.isArray(assignedLabels) ? assignedLabels : []).some((al: { id?: string; label_id?: string }) => (al.id ?? al.label_id) === label.id);
                  const isPending = pendingLabelId === label.id;
                  return (
                    <div
                      key={label.id}
                      className="flex items-center justify-between p-2.5 rounded-xl hover:bg-violet-100/80 dark:hover:bg-violet-900/30 transition-colors border border-transparent hover:border-violet-200/60 dark:hover:border-violet-700/40"
                      style={{ pointerEvents: isPending ? "none" : undefined, opacity: isPending ? 0.7 : 1 }}
                      onClick={() => !isPending && (isAssigned ? handleRemoveLabel(label.id) : handleAddLabel(label.id))}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-8 h-4 rounded-lg shadow-sm ring-1 ring-black/5"
                          style={{ backgroundColor: label.color }}
                        />
                        <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{label.name}</span>
                        {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-500" />}
                      </div>
                      {isAssigned && !isPending && <X className="h-3.5 w-3.5 text-violet-500 dark:text-violet-400 cursor-pointer" />}
                    </div>
                  );
                })}
              </div>
              <div className="pt-3 border-t border-violet-100 dark:border-violet-800/50 space-y-3">
                <Input
                  placeholder="New label name"
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  className="h-9 rounded-lg border-violet-200/80 bg-white dark:bg-zinc-800 dark:border-violet-700/50 focus-visible:ring-violet-500 focus-visible:border-violet-400 placeholder:text-zinc-400"
                />
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">Color</p>
                <div className="flex gap-2 flex-wrap">
                  {labelColors.map((color) => {
                    const isSelected = newLabelColor === color;
                    return (
                      <button
                        key={color}
                        type="button"
                        className={`w-7 h-7 rounded-lg transition-all duration-200 hover:scale-110 hover:shadow-md ${isSelected ? "ring-2 ring-offset-2 ring-violet-500 dark:ring-offset-zinc-900 shadow-lg scale-105" : "ring-1 ring-black/10 dark:ring-white/10 hover:ring-2 hover:ring-violet-300 dark:hover:ring-violet-600"}`}
                        style={{ backgroundColor: color }}
                        onClick={() => setNewLabelColor(color)}
                        aria-label={`Select color ${color}`}
                      />
                    );
                  })}
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={isCreatingLabel}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleCreateLabel();
                  }}
                  className="w-full h-9 bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-600 hover:to-fuchsia-600 text-white border-0 shadow-md hover:shadow-lg rounded-lg transition-all font-medium disabled:opacity-70"
                >
                  {isCreatingLabel ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      Creating…
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5 mr-1.5" />
                      Create
                    </>
                  )}
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>

        { }
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-8 border-indigo-200/80 bg-gradient-to-r from-indigo-50 to-violet-50 text-indigo-700 hover:from-indigo-100 hover:to-violet-100 hover:border-indigo-300 hover:text-indigo-800 dark:border-indigo-900/50 dark:from-indigo-950/40 dark:to-violet-950/40 dark:text-indigo-200 dark:hover:from-indigo-900/50 dark:hover:to-violet-900/50"
            >
              <Calendar className="h-3.5 w-3.5 mr-1.5" />
              Dates
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0 rounded-2xl border border-indigo-100 shadow-xl shadow-indigo-500/10 overflow-hidden bg-white dark:border-indigo-900/50 dark:bg-zinc-900 dark:shadow-indigo-500/5" align="start">
            <div className="relative">
              {isUpdatingDueDate && (
                <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-white/80 dark:bg-zinc-900/80 backdrop-blur-[2px]">
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="h-8 w-8 animate-spin text-indigo-600 dark:text-indigo-400" />
                    <span className="text-xs font-medium text-indigo-700 dark:text-indigo-300">Updating…</span>
                  </div>
                </div>
              )}
              <div className={`sm:flex ${isUpdatingDueDate ? "pointer-events-none select-none" : ""}`}>
                <div className="border-b sm:border-b-0 sm:border-r border-indigo-100 dark:border-indigo-800/50 bg-gradient-to-b from-indigo-50/80 to-transparent dark:from-indigo-950/30 dark:to-transparent">
                  <div className="px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 border-b border-indigo-100/80 dark:border-indigo-800/50 flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-indigo-500" />
                    Day
                  </div>
                  <div className="p-2">
                    <CalendarComponent
                      mode="single"
                      selected={dueDate ? new Date(dueDate) : undefined}
                      onSelect={(date) => {
                        if (date) {
                          const existingDate = dueDate ? new Date(dueDate) : new Date();
                          date.setHours(existingDate.getHours());
                          date.setMinutes(existingDate.getMinutes());
                          handleUpdateDueDate(date.toISOString());
                        }
                      }}
                      disabled={(date) => date < new Date("1900-01-01")}
                      showOutsideDays={false}
                      weekStartsOn={0}
                      initialFocus
                      className="rounded-lg border-0"
                      formatters={{
                        formatWeekdayName: (date) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][date.getDay()],
                      }}
                      classNames={{
                        caption_label: "text-sm font-semibold text-indigo-800 dark:text-indigo-200",
                        button_previous: "text-indigo-600 hover:bg-indigo-100 hover:text-indigo-800 dark:text-indigo-400 dark:hover:bg-indigo-900/50",
                        button_next: "text-indigo-600 hover:bg-indigo-100 hover:text-indigo-800 dark:text-indigo-400 dark:hover:bg-indigo-900/50",
                        weekday: "text-indigo-600/80 dark:text-indigo-400/80 font-medium text-[0.7rem] w-8 min-w-[2rem]",
                        day: "h-8 w-8 min-w-[2rem] rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/50 focus:bg-indigo-100 dark:focus:bg-indigo-900/50 rounded-lg",
                        selected:
                          "[&>button]:!bg-indigo-600 [&>button]:!text-white [&>button]:hover:!bg-indigo-700 [&>button]:hover:!text-white [&>button]:font-semibold [&>button]:rounded-lg [&>button]:shadow-md [&>button]:ring-2 [&>button]:ring-indigo-300 [&>button]:dark:ring-indigo-500",
                        today: "[&>button]:ring-2 [&>button]:ring-indigo-300 [&>button]:dark:ring-indigo-600 [&>button]:rounded-lg [&>button]:font-semibold [&>button]:bg-transparent [&>button]:text-indigo-900 [&>button]:dark:text-indigo-100",
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-col min-w-[140px] bg-gradient-to-b from-amber-50/60 to-transparent dark:from-amber-950/20 dark:to-transparent">
                  <div className="px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 border-b border-amber-100/80 dark:border-amber-800/50 flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-amber-500" />
                    Time
                  </div>
                  <div className="flex flex-row">
                    <div
                      className="time-picker-scrollbar h-[260px] min-w-[56px] overflow-y-auto overflow-x-hidden py-2 pr-1"
                      style={{ scrollbarGutter: "stable" }}
                    >
                      <div className="flex flex-col gap-0.5 items-center">
                        {Array.from({ length: 24 }, (_, i) => i)
                          .reverse()
                          .map((hour) => {
                            const currentHour = dueDate ? new Date(dueDate).getHours() : -1;
                            const isSelected = currentHour === hour;
                            return (
                              <Button
                                key={hour}
                                size="sm"
                                variant="ghost"
                                className={`w-12 h-8 text-sm font-mono transition-all ${isSelected ? "bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-md hover:from-amber-500 hover:to-orange-500 hover:text-white rounded-lg font-semibold" : "text-zinc-600 hover:bg-amber-100/80 hover:text-amber-900 dark:text-zinc-400 dark:hover:bg-amber-900/40 dark:hover:text-amber-200 rounded-lg"}`}
                                onClick={() => {
                                  const date = dueDate ? new Date(dueDate) : new Date();
                                  date.setHours(hour);
                                  handleUpdateDueDate(date.toISOString());
                                }}
                              >
                                {hour.toString().padStart(2, "0")}
                              </Button>
                            );
                          })}
                      </div>
                    </div>
                    <div className="w-px bg-amber-200/80 dark:bg-amber-700/30" />
                    <div
                      className="time-picker-scrollbar h-[260px] min-w-[56px] overflow-y-auto overflow-x-hidden py-2 pr-1"
                      style={{ scrollbarGutter: "stable" }}
                    >
                      <div className="flex flex-col gap-0.5 items-center">
                        {Array.from({ length: 12 }, (_, i) => i * 5).map((minute) => {
                          const currentMinute = dueDate ? new Date(dueDate).getMinutes() : -1;
                          const isSelected = currentMinute === minute;
                          return (
                            <Button
                              key={minute}
                              size="sm"
                              variant="ghost"
                              className={`w-12 h-8 text-sm font-mono transition-all ${isSelected ? "bg-gradient-to-br from-teal-500 to-emerald-500 text-white shadow-md hover:from-teal-500 hover:to-emerald-500 hover:text-white rounded-lg font-semibold" : "text-zinc-600 hover:bg-teal-100/80 hover:text-teal-900 dark:text-zinc-400 dark:hover:bg-teal-900/40 dark:hover:text-teal-200 rounded-lg"}`}
                              onClick={() => {
                                const date = dueDate ? new Date(dueDate) : new Date();
                                date.setMinutes(minute);
                                handleUpdateDueDate(date.toISOString());
                              }}
                            >
                              {minute.toString().padStart(2, "0")}
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className={`flex gap-2 p-3 border-t border-indigo-100 dark:border-indigo-800/50 bg-gradient-to-r from-indigo-50/60 to-violet-50/60 dark:from-indigo-950/30 dark:to-violet-950/30 ${isUpdatingDueDate ? "pointer-events-none" : ""}`}>
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1 text-zinc-600 hover:text-rose-600 hover:bg-rose-50 dark:text-zinc-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/30 rounded-lg transition-colors"
                  onClick={() => handleUpdateDueDate("")}
                >
                  Clear
                </Button>
                <Button
                  size="sm"
                  className="flex-1 bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-600 hover:to-violet-700 text-white border-0 shadow-md hover:shadow-lg rounded-lg transition-all font-medium"
                  onClick={() => handleUpdateDueDate(new Date().toISOString())}
                >
                  Now
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>

        { }
        <Popover open={isChecklistPopoverOpen} onOpenChange={setIsChecklistPopoverOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 border-amber-200/80 bg-gradient-to-r from-amber-50 to-orange-50 text-amber-800 hover:from-amber-100 hover:to-orange-100 hover:border-amber-300 dark:border-amber-800/50 dark:from-amber-950/40 dark:to-orange-950/40 dark:text-amber-200 dark:hover:from-amber-900/50 dark:hover:to-orange-900/50 rounded-lg shadow-sm">
              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
              Checklist
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-4 rounded-2xl border border-amber-200/80 dark:border-amber-800/50 shadow-xl shadow-amber-500/10 dark:shadow-amber-900/10 bg-white dark:bg-zinc-900">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Add checklist</h3>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 hover:bg-muted"
                  onClick={() => setIsChecklistPopoverOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="space-y-2">
                <Label htmlFor="checklist-title" className="text-xs font-semibold text-foreground">
                  Title
                </Label>
                <Input
                  id="checklist-title"
                  placeholder="Checklist"
                  value={checklistTitle}
                  onChange={(e) => setChecklistTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleCreateChecklist();
                    }
                  }}
                  className="h-9 bg-background"
                />
              </div>

              <Button
                size="sm"
                onClick={handleCreateChecklist}
                disabled={isCreatingChecklist}
                className="w-full h-9 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white border-0 shadow-md rounded-lg font-medium disabled:opacity-90"
              >
                {isCreatingChecklist ? (
                  <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                ) : (
                  "Add"
                )}
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        { }
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 border-sky-200/80 bg-gradient-to-r from-sky-50 to-blue-50 text-sky-800 hover:from-sky-100 hover:to-blue-100 hover:border-sky-300 dark:border-sky-800/50 dark:from-sky-950/40 dark:to-blue-950/40 dark:text-sky-200 dark:hover:from-sky-900/50 dark:hover:to-blue-900/50 rounded-lg shadow-sm">
              <User className="h-3.5 w-3.5 mr-1.5" />
              Members
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-3 rounded-2xl border border-sky-200/80 dark:border-sky-800/50 shadow-xl shadow-sky-500/10 dark:shadow-sky-900/10 bg-white dark:bg-zinc-900">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-sky-800 dark:text-sky-200 flex items-center gap-2">
                <span className="size-2 rounded-full bg-sky-500" />
                Members
              </h3>
              <div className="space-y-1 max-h-64 overflow-y-auto">
                {(Array.isArray(teamMembers) ? teamMembers : []).map((member) => {
                  const isAssigned = (Array.isArray(assignees) ? assignees : []).some((a) => a.user_id === member.user_id);
                  return (
                    <div
                      key={member.id ?? member.user_id}
                      className="flex items-center justify-between p-2.5 rounded-xl hover:bg-sky-100/80 dark:hover:bg-sky-900/30 cursor-pointer transition-colors border border-transparent hover:border-sky-200/60 dark:hover:border-sky-700/40"
                      onClick={() =>
                        isAssigned
                          ? handleRemoveAssignee(member.user_id)
                          : handleAddAssignee(member.user_id)
                      }
                    >
                      <div className="flex items-center gap-2">
                        <Avatar className="h-7 w-7 border border-border">
                          <AvatarFallback className="text-xs bg-primary text-primary-foreground">
                            {(member.full_name || member.email || "?")[0].toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm font-medium text-foreground">
                          {member.full_name || member.email || "Unknown"}
                        </span>
                      </div>
                      {isAssigned && (
                        <div className="h-4 w-4 rounded-sm bg-primary flex items-center justify-center">
                          <X className="h-3 w-3 text-primary-foreground" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      { }
      {Array.isArray(assignees) && assignees.length > 0 && (
        <div className="mb-4">
          <h4 className="text-sm font-semibold mb-2">Members</h4>
          <div className="flex flex-wrap gap-2">
            {assignees.map((assignee) => {
              const teamMember = (Array.isArray(teamMembers) ? teamMembers : []).find(m => m.user_id === assignee.user_id);
              const displayName = teamMember?.full_name || teamMember?.email || "Unknown";
              const initial = displayName[0]?.toUpperCase() || "U";

              return (
                <div
                  key={assignee.id}
                  className="flex items-center gap-2 px-2 py-1 rounded bg-muted hover:bg-muted/70 group transition-colors"
                >
                  <AvatarImage
                    src={teamMember?.avatar_url}
                    alt={displayName}
                    fallbackText={displayName}
                    size="xs"
                  />
                  <span className="text-sm">
                    {displayName}
                  </span>
                  <button
                    onClick={() => handleRemoveAssignee(assignee.user_id)}
                    className="opacity-0 group-hover:opacity-100 ml-1"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      { }
      {Array.isArray(assignedLabels) && assignedLabels.length > 0 && (
        <div className="mb-4">
          <h4 className="text-sm font-semibold mb-2">Labels</h4>
          <div className="flex flex-wrap gap-2">
            {assignedLabels.map((al) => (
              <div
                key={al.id}
                className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium group"
                style={{
                  backgroundColor: `${al.label?.color}20`,
                  color: al.label?.color,
                }}
              >
                {al.label?.name}
                <button
                  onClick={() => handleRemoveLabel(al.label_id)}
                  className="opacity-0 group-hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
