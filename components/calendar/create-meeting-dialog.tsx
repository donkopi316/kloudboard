"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Video, Calendar, Clock, Users } from "lucide-react";
import { format } from "date-fns";

interface TeamMember {
  user_id: string;
  email: string;
  full_name?: string;
}

interface CreateMeetingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedDate?: Date;
  onSuccess: () => void;
}

export function CreateMeetingDialog({
  open,
  onOpenChange,
  selectedDate,
  onSuccess,
}: CreateMeetingDialogProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState("60");
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      fetchTeamMembers();
      if (selectedDate) {
        setDate(format(selectedDate, "yyyy-MM-dd"));
      }
      const now = new Date();
      const nextHour = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1, 0);
      setTime(format(nextHour, "HH:mm"));
    }
  }, [open, selectedDate]);

  const fetchTeamMembers = async () => {
    setLoading(true);
    try {
      const projectsRes = await fetch("/api/projects", { credentials: "include" });
      if (!projectsRes.ok) return;
      
      const { projects } = await projectsRes.json();
      
      const allMembers = new Map<string, TeamMember>();
      
      for (const project of projects) {
        const teamRes = await apiFetch(`/api/projects/${project.id}/team`);
        if (teamRes.ok) {
          const { members } = await teamRes.json();
          members.forEach((member: TeamMember) => {
            if (!allMembers.has(member.user_id)) {
              allMembers.set(member.user_id, member);
            }
          });
        }
      }
      
      setTeamMembers(Array.from(allMembers.values()));
    } catch (error) {
      console.error("Error fetching team members:", error);
    } finally {
      setLoading(false);
    }
  };

  const toggleMember = (userId: string) => {
    const newSelected = new Set(selectedMembers);
    if (newSelected.has(userId)) {
      newSelected.delete(userId);
    } else {
      newSelected.add(userId);
    }
    setSelectedMembers(newSelected);
  };

  const handleCreateMeeting = async () => {
    if (!title.trim() || !date || !time) {
      toast({
        title: "Missing information",
        description: "Please fill in title, date, and time",
        variant: "destructive",
      });
      return;
    }

    if (selectedMembers.size === 0) {
      toast({
        title: "No attendees",
        description: "Please select at least one team member to invite",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      const attendees = Array.from(selectedMembers)
        .map((userId) => teamMembers.find((m) => m.user_id === userId))
        .filter((m): m is TeamMember => m !== undefined);

      const response = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          date,
          time,
          duration: parseInt(duration),
          attendees: attendees.map((a) => ({
            email: a.email,
            name: a.full_name || a.email,
          })),
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const addedToGoogle = data.googleEventCreated === true;
        toast({
          title: "Meeting created!",
          description: addedToGoogle
            ? `Google Meet link created and invitations sent to ${attendees.length} attendee(s)`
            : "Meeting saved. Connect Google Calendar in settings to sync with calendar.google.com and send invites.",
        });
        resetForm();
        onSuccess();
        onOpenChange(false);
      } else {
        const error = await response.json();
        toast({
          title: "Failed to create meeting",
          description: error.error || "Please try again",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create meeting. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setDate("");
    setTime("");
    setDuration("60");
    setSelectedMembers(new Set());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Video className="h-5 w-5 text-primary" />
            Create Google Meet
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {}
          <div className="space-y-2">
            <Label htmlFor="title">Meeting Title *</Label>
            <Input
              id="title"
              placeholder="e.g., Weekly Team Sync"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          {}
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              placeholder="Meeting agenda or notes..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>

          {}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="date" className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                Date *
              </Label>
              <Input
                id="date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="time" className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Time *
              </Label>
              <Input
                id="time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
          </div>

          {}
          <div className="space-y-2">
            <Label htmlFor="duration">Duration (minutes)</Label>
            <Input
              id="duration"
              type="number"
              min="15"
              step="15"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </div>

          {}
          <div className="space-y-2">
            <Label className="flex items-center gap-1">
              <Users className="h-3 w-3" />
              Invite Team Members * ({selectedMembers.size} selected)
            </Label>
            <div className="border rounded-lg p-3 max-h-[200px] overflow-y-auto space-y-2">
              {loading ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : teamMembers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No team members found
                </p>
              ) : (
                teamMembers.map((member) => (
                  <div
                    key={member.user_id}
                    className="flex items-center space-x-3 p-2 rounded hover:bg-muted cursor-pointer"
                    onClick={() => toggleMember(member.user_id)}
                  >
                    <Checkbox
                      checked={selectedMembers.has(member.user_id)}
                      onCheckedChange={() => toggleMember(member.user_id)}
                    />
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="text-xs">
                        {(member.full_name || member.email)[0].toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {member.full_name || member.email}
                      </p>
                      {member.full_name && (
                        <p className="text-xs text-muted-foreground truncate">
                          {member.email}
                        </p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {}
          <div className="bg-blue-50 dark:bg-blue-950 p-3 rounded-lg">
            <p className="text-xs text-blue-900 dark:text-blue-100">
              <strong>Note:</strong> A Google Meet link will be created and calendar invitations
              will be sent to all selected attendees via email.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateMeeting} disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Video className="h-4 w-4 mr-2" />
                Create Meeting
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
