"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Calendar } from "@/components/ui/calendar";
import {
  Sparkles,
  CalendarIcon,
  ChevronsUpDown,
  Check,
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  full_name?: string | null;
  avatar_url?: string | null;
}

export interface CreatedTaskData {
  taskId: string;
  title: string;
  description?: string;
  deadline?: string;
  assigneeId?: string;
  assigneeName?: string;
  assigneeAvatar?: string | null;
}

interface TaskCreatedConfirmationProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: CreatedTaskData | null;
  teamMembers: TeamMember[];
  onUpdate: (
    taskId: string,
    updates: {
      title?: string;
      deadline?: string | null;
      assigned_to?: string | null;
      assigned_to_name?: string | null;
      assigned_to_avatar?: string | null;
    }
  ) => void;
}

export function TaskCreatedConfirmation({
  open,
  onOpenChange,
  task,
  teamMembers,
  onUpdate,
}: TaskCreatedConfirmationProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || "");
      setDeadline(task.deadline || "");
      setAssigneeId(task.assigneeId || "");
      setDirty(false);
    }
  }, [task]);

  const handleSave = () => {
    if (!task) return;
    const assignee = teamMembers.find((m) => m.user_id === assigneeId);
    onUpdate(task.taskId, {
      title: title || task.title,
      deadline: deadline || null,
      assigned_to: assigneeId || null,
      assigned_to_name: assignee
        ? assignee.full_name || assignee.email?.split("@")[0] || null
        : null,
      assigned_to_avatar: assignee?.avatar_url || null,
    });
    onOpenChange(false);
  };

  const handleClose = () => {
    if (dirty && task) {
      handleSave();
    } else {
      onOpenChange(false);
    }
  };

  if (!task) return null;

  const assignee = teamMembers.find((m) => m.user_id === assigneeId);
  const assigneeName =
    assignee?.full_name || assignee?.email?.split("@")[0] || task.assigneeName;

  const getInitials = (name?: string) => {
    if (!name) return "?";
    const parts = name.split(" ");
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.substring(0, 2).toUpperCase();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && dirty && task) handleSave(); else onOpenChange(v); }}>
      <DialogContent className="p-0 gap-0 max-w-[420px] overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Task Created</DialogTitle>
        <DialogDescription className="sr-only">
          AI-generated task confirmation
        </DialogDescription>

        {/* Header */}
        <div className="px-6 pt-6 pb-4">
          <div className="flex items-center gap-2 mb-1">
            <h2 className="text-base font-semibold text-gray-900">
              Task Created
            </h2>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-gray-400 bg-gray-100 rounded-full px-2 py-0.5">
              <Sparkles className="h-2.5 w-2.5" />
              AI
            </span>
          </div>
          <p className="text-xs text-gray-400">
            Review and edit the details below
          </p>
        </div>

        {/* Editable fields */}
        <div className="px-6 pb-5 space-y-4">
          {/* Title */}
          <div>
            <label className="text-[11px] font-medium text-gray-500 uppercase tracking-wider">
              Title
            </label>
            <Input
              value={title}
              onChange={(e) => { setTitle(e.target.value); setDirty(true); }}
              className="mt-1.5 h-10 text-sm border-[#E4E7EB] font-medium"
              placeholder="Task title"
            />
          </div>

          {/* Description */}
          <div>
            <label className="text-[11px] font-medium text-gray-500 uppercase tracking-wider">
              Description
            </label>
            <Textarea
              value={description}
              onChange={(e) => { setDescription(e.target.value); setDirty(true); }}
              rows={2}
              className="mt-1.5 text-sm border-[#E4E7EB] resize-none"
              placeholder="No description"
            />
          </div>

          {/* Assignee + Deadline */}
          <div className="grid grid-cols-2 gap-3">
            {/* Assignee */}
            <div>
              <label className="text-[11px] font-medium text-gray-500 uppercase tracking-wider">
                Assignee
              </label>
              <Popover open={assigneeOpen} onOpenChange={setAssigneeOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    className={cn(
                      "w-full justify-between font-normal h-10 mt-1.5 border-[#E4E7EB] text-sm",
                      !assigneeId && "text-gray-400"
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      {assigneeName ? (
                        <>
                          <span className="h-5 w-5 rounded-full bg-gray-200 flex items-center justify-center text-[9px] font-medium text-gray-600 shrink-0">
                            {getInitials(assigneeName)}
                          </span>
                          <span className="truncate">{assigneeName}</span>
                        </>
                      ) : (
                        "None"
                      )}
                    </span>
                    <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[220px] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search members..." />
                    <CommandList>
                      <CommandEmpty>No members found.</CommandEmpty>
                      <CommandGroup>
                        {teamMembers.map((member) => {
                          const name =
                            member.full_name ||
                            member.email?.split("@")[0] ||
                            "User";
                          const selected = assigneeId === member.user_id;
                          return (
                            <CommandItem
                              key={member.user_id}
                              value={
                                member.full_name ||
                                member.email ||
                                member.user_id
                              }
                              onSelect={() => {
                                setAssigneeId(
                                  selected ? "" : member.user_id
                                );
                                setAssigneeOpen(false);
                                setDirty(true);
                              }}
                              className="flex items-center gap-2 py-1.5"
                            >
                              <span
                                className={cn(
                                  "h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-medium shrink-0",
                                  selected
                                    ? "bg-gray-900 text-white"
                                    : "bg-gray-100 text-gray-600"
                                )}
                              >
                                {getInitials(name)}
                              </span>
                              <span className="text-sm truncate flex-1">
                                {name}
                              </span>
                              {selected && (
                                <Check className="h-3.5 w-3.5 text-gray-900 shrink-0" />
                              )}
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Deadline */}
            <div>
              <label className="text-[11px] font-medium text-gray-500 uppercase tracking-wider">
                Deadline
              </label>
              <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal h-10 mt-1.5 border-[#E4E7EB] text-sm",
                      !deadline && "text-gray-400"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-3.5 w-3.5 text-gray-400" />
                    {deadline
                      ? format(new Date(deadline), "MMM d, yyyy")
                      : "None"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={deadline ? new Date(deadline) : undefined}
                    onSelect={(date) => {
                      setDeadline(date ? format(date, "yyyy-MM-dd") : "");
                      setCalendarOpen(false);
                      setDirty(true);
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
          <Button
            type="button"
            size="sm"
            className="bg-gray-900 text-white hover:bg-gray-800"
            onClick={handleClose}
          >
            {dirty ? "Save & Close" : "Done"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
