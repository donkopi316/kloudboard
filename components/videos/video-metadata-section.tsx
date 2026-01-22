"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AvatarImage } from "@/components/ui/avatar-image";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { Tag, User, Calendar, Plus, X, CheckCircle2 } from "lucide-react";
import { VideoLabel, VideoAssignee } from "@/lib/types/video.types";

interface VideoMetadataSectionProps {
  projectId: string;
  videoId: string;
  dueDate?: string;
  onUpdate: () => void;
}

export function VideoMetadataSection({
  projectId,
  videoId,
  dueDate,
  onUpdate,
}: VideoMetadataSectionProps) {
  const [labels, setLabels] = useState<VideoLabel[] | null>(null);
  const [assignedLabels, setAssignedLabels] = useState<any[] | null>(null);
  const [assignees, setAssignees] = useState<VideoAssignee[] | null>(null);
  const [teamMembers, setTeamMembers] = useState<any[] | null>(null);
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState("#6366f1");
  const [checklistTitle, setChecklistTitle] = useState("Checklist");
  const [isChecklistPopoverOpen, setIsChecklistPopoverOpen] = useState(false);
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
      const response = await fetch(`/api/projects/${projectId}/labels`);
      if (response.ok) {
        const data = await response.json();
        setLabels(data);
      } else {
        setLabels([]);
      }
    } catch (error) {
      console.log("Labels feature not available - migration not applied");
      setLabels([]);
    }
  };

  const fetchAssignedLabels = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}/labels`);
      if (response.ok) {
        const data = await response.json();
        setAssignedLabels(data);
      } else {
        setAssignedLabels([]);
      }
    } catch (error) {
      console.log("Labels feature not available - migration not applied");
      setAssignedLabels([]);
    }
  };

  const fetchAssignees = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}/assignees`);
      if (response.ok) {
        const data = await response.json();
        setAssignees(data);
      } else {
        setAssignees([]);
      }
    } catch (error) {
      console.log("Assignees feature not available - migration not applied");
      setAssignees([]);
    }
  };

  const fetchTeamMembers = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/team`);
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
    if (!newLabelName.trim()) return;

    try {
      const response = await fetch(`/api/projects/${projectId}/labels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newLabelName, color: newLabelColor }),
      });

      if (response.ok) {
        setNewLabelName("");
        fetchLabels();
        toast({ title: "Label created" });
      } else {
        toast({
          title: "Feature not available",
          description: "Labels feature requires database migration. Run: supabase db push",
          variant: "destructive"
        });
      }
    } catch (error) {
      toast({
        title: "Feature not available",
        description: "Labels feature requires database migration. Run: supabase db push",
        variant: "destructive"
      });
    }
  };

  const handleAddLabel = async (labelId: string) => {
    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}/labels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label_id: labelId }),
      });

      if (response.ok) {
        fetchAssignedLabels();
        onUpdate();
      } else {
        toast({
          title: "Feature not available",
          description: "Labels feature requires database migration.",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.log("Labels feature not available");
    }
  };

  const handleRemoveLabel = async (labelId: string) => {
    try {
      const response = await fetch(
        `/api/projects/${projectId}/videos/${videoId}/labels?labelId=${labelId}`,
        { method: "DELETE" }
      );

      if (response.ok) {
        fetchAssignedLabels();
        onUpdate();
      }
    } catch (error) {
      console.log("Labels feature not available");
    }
  };

  const handleAddAssignee = async (userId: string) => {
    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}/assignees`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId }),
      });

      if (response.ok) {
        fetchAssignees();
        onUpdate();
      } else {
        toast({
          title: "Feature not available",
          description: "Assignees feature requires database migration.",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.log("Assignees feature not available");
    }
  };

  const handleRemoveAssignee = async (userId: string) => {
    try {
      const response = await fetch(
        `/api/projects/${projectId}/videos/${videoId}/assignees?userId=${userId}`,
        { method: "DELETE" }
      );

      if (response.ok) {
        fetchAssignees();
        onUpdate();
      }
    } catch (error) {
      console.log("Assignees feature not available");
    }
  };

  const handleUpdateDueDate = async (newDate: string) => {
    const newDateTime = newDate ? new Date(newDate).getTime() : null;
    const currentDateTime = dueDate ? new Date(dueDate).getTime() : null;
    if (newDateTime === currentDateTime) return;

    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ due_date: newDate || null }),
      });

      if (response.ok) {
        onUpdate();
        toast({ title: newDate ? "Due date updated" : "Due date removed" });
      } else {
        toast({ title: "Failed to update due date", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Failed to update due date", variant: "destructive" });
    }
  };

  const handleCreateChecklist = async () => {
    if (!checklistTitle.trim()) {
      toast({ title: "Please enter a checklist title", variant: "destructive" });
      return;
    }

    try {
      const response = await fetch(`/api/projects/${projectId}/videos/${videoId}/checklist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: checklistTitle,
          stage_name: "default",
          is_header: true,
        }),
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
            <Button variant="outline" size="sm" className="h-8">
              <Tag className="h-3 w-3 mr-1" />
              Labels
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-3">
            <div className="space-y-2">
              <p className="text-sm font-medium">Labels</p>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {labels.map((label) => {
                  const isAssigned = assignedLabels.some((al) => al.label_id === label.id);
                  return (
                    <div
                      key={label.id}
                      className="flex items-center justify-between p-2 rounded hover:bg-muted cursor-pointer"
                      onClick={() => isAssigned ? handleRemoveLabel(label.id) : handleAddLabel(label.id)}
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className="w-8 h-4 rounded"
                          style={{ backgroundColor: label.color }}
                        />
                        <span className="text-sm">{label.name}</span>
                      </div>
                      {isAssigned && <X className="h-3 w-3" />}
                    </div>
                  );
                })}
              </div>
              <div className="pt-2 border-t space-y-2">
                <Input
                  placeholder="New label name"
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  className="h-8"
                />
                <div className="flex gap-1 flex-wrap">
                  {labelColors.map((color) => (
                    <button
                      key={color}
                      className={`w-6 h-6 rounded ${newLabelColor === color ? 'ring-2 ring-offset-2 ring-primary' : ''}`}
                      style={{ backgroundColor: color }}
                      onClick={() => setNewLabelColor(color)}
                    />
                  ))}
                </div>
                <Button size="sm" onClick={handleCreateLabel} className="w-full h-7">
                  <Plus className="h-3 w-3 mr-1" />
                  Create
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>

        { }
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-8">
              <Calendar className="h-3 w-3 mr-1" />
              Dates
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <div className="sm:flex">
              { }
              <div>
                <div className="px-3 py-2 text-sm font-medium border-b">
                  Day
                </div>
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
                  initialFocus
                />
              </div>

              <div className="flex flex-col">
                <div className="px-3 py-2 text-sm font-medium border-b">
                  Time
                </div>
                <div className="flex flex-row divide-x">
                  { }
                  <ScrollArea className="h-[300px]">
                    <div className="flex flex-col p-2 gap-1 min-w-[80px]">
                      {Array.from({ length: 24 }, (_, i) => i)
                        .reverse()
                        .map((hour) => {
                          const currentHour = dueDate ? new Date(dueDate).getHours() : -1;
                          return (
                            <Button
                              key={hour}
                              size="sm"
                              variant={currentHour === hour ? "default" : "ghost"}
                              className="w-full shrink-0"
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
                    <ScrollBar orientation="vertical" />
                  </ScrollArea>

                  { }
                  <ScrollArea className="h-[300px]">
                    <div className="flex flex-col p-2 gap-1 min-w-[80px]">
                      {Array.from({ length: 12 }, (_, i) => i * 5).map((minute) => {
                        const currentMinute = dueDate ? new Date(dueDate).getMinutes() : -1;
                        return (
                          <Button
                            key={minute}
                            size="sm"
                            variant={currentMinute === minute ? "default" : "ghost"}
                            className="w-full shrink-0"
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
                    <ScrollBar orientation="vertical" />
                  </ScrollArea>
                </div>
              </div>
            </div>
            { }
            <div className="flex gap-2 p-3 border-t">
              <Button
                size="sm"
                variant="ghost"
                className="flex-1"
                onClick={() => handleUpdateDueDate("")}
              >
                Clear
              </Button>
              <Button
                size="sm"
                className="flex-1"
                onClick={() => handleUpdateDueDate(new Date().toISOString())}
              >
                Now
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        { }
        <Popover open={isChecklistPopoverOpen} onOpenChange={setIsChecklistPopoverOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-8">
              <CheckCircle2 className="h-3 w-3 mr-1" />
              Checklist
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-4">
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
                className="w-full h-9"
              >
                Add
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        { }
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-8">
              <User className="h-3 w-3 mr-1" />
              Members
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-3">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Members</h3>
              <div className="space-y-1 max-h-64 overflow-y-auto">
                {teamMembers.map((member) => {
                  const isAssigned = assignees.some((a) => a.user_id === member.user_id);
                  return (
                    <div
                      key={member.user_id}
                      className="flex items-center justify-between p-2 rounded-md hover:bg-accent cursor-pointer transition-colors"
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
      {assignees && assignees.length > 0 && (
        <div className="mb-4">
          <h4 className="text-sm font-semibold mb-2">Members</h4>
          <div className="flex flex-wrap gap-2">
            {assignees.map((assignee) => {
              const teamMember = teamMembers.find(m => m.user_id === assignee.user_id);
              const displayName = teamMember?.full_name || teamMember?.email || "Unknown";
              const initial = displayName[0]?.toUpperCase() || "U";

              console.log("Assignee:", assignee, "Team Member:", teamMember, "Display Name:", displayName);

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
      {assignedLabels && assignedLabels.length > 0 && (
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
