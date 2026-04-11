"use client";

import { useState, useRef, useEffect, KeyboardEvent } from "react";
import { Task } from "@/lib/types/task.types";
import { cn } from "@/lib/utils";
import { Check, Trash2, Calendar as CalendarIcon, Pencil, X, UserPlus } from "lucide-react";
import { AvatarImage } from "@/components/ui/avatar-image";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import type { TaskListMember } from "./task-list";
import { memberDisplayName } from "./task-list";

function formatDeadline(date: string) {
  const d = new Date(date + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff < -1) return `${Math.abs(diff)}d overdue`;
  if (diff <= 7) return `In ${diff}d`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

interface TaskItemProps {
  task: Task;
  onToggle: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onEdit?: (taskId: string, updates: { title?: string; deadline?: string | null; assigned_to?: string | null; assigned_to_name?: string | null; assigned_to_avatar?: string | null }) => void;
  members?: TaskListMember[];
  currentUserId?: string;
}

export function TaskItem({ task, onToggle, onDelete, onEdit, members = [], currentUserId = "" }: TaskItemProps) {
  const { toast } = useToast();
  const isOverdue = task.deadline && !task.completed && new Date(task.deadline + "T00:00:00") < new Date(new Date().toDateString());
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editDeadline, setEditDeadline] = useState<Date | undefined>(task.deadline ? new Date(task.deadline + "T00:00:00") : undefined);
  const [editAssignee, setEditAssignee] = useState<TaskListMember | null>(
    task.assigned_to ? members.find((m) => m.user_id === task.assigned_to) || null : null,
  );
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Resolve assignee display info (for view mode)
  const assigneeMember = task.assigned_to ? members.find((m) => m.user_id === task.assigned_to) : null;
  const assigneeName = task.assigned_to
    ? task.assigned_to === currentUserId
      ? "Me"
      : task.assigned_to_name || (assigneeMember ? memberDisplayName(assigneeMember) : null)
    : null;
  const assigneeAvatar = task.assigned_to
    ? task.assigned_to_avatar || members.find((m) => m.user_id === task.assigned_to)?.avatar_url || null
    : null;

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const startEditing = () => {
    setEditTitle(task.title);
    setEditDeadline(task.deadline ? new Date(task.deadline + "T00:00:00") : undefined);
    setEditAssignee(task.assigned_to ? members.find((m) => m.user_id === task.assigned_to) || null : null);
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setCalendarOpen(false);
    setAssigneeOpen(false);
  };

  const saveEdit = () => {
    if (!editTitle.trim() || !onEdit) {
      cancelEditing();
      return;
    }
    onEdit(task.id, {
      title: editTitle.trim(),
      deadline: editDeadline ? format(editDeadline, "yyyy-MM-dd") : null,
      assigned_to: editAssignee?.user_id || null,
      assigned_to_name: editAssignee ? memberDisplayName(editAssignee) : null,
      assigned_to_avatar: editAssignee?.avatar_url || null,
    });
    setEditing(false);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") saveEdit();
    if (e.key === "Escape") cancelEditing();
  };

  // Sort members: current user first
  const sortedMembers = [...members].sort((a, b) => {
    if (a.user_id === currentUserId) return -1;
    if (b.user_id === currentUserId) return 1;
    return memberDisplayName(a).localeCompare(memberDisplayName(b));
  });

  if (editing) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E4E7EB] bg-white shadow-sm transition-all focus-within:ring-2 focus-within:ring-gray-900/5 focus-within:border-gray-300">
        <input
          ref={inputRef}
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          onKeyDown={handleKeyDown}
          className="flex-1 text-sm bg-transparent outline-none placeholder:text-gray-400"
        />

        <div className="flex items-center gap-1 shrink-0">
          {/* Deadline badge */}
          {editDeadline && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 text-xs text-gray-600">
              {format(editDeadline, "MMM d")}
              <button type="button" onClick={() => setEditDeadline(undefined)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {/* Assignee badge */}
          {editAssignee && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-gray-100">
              <AvatarImage
                src={editAssignee.avatar_url}
                alt={memberDisplayName(editAssignee)}
                fallbackText={editAssignee.full_name || editAssignee.email?.split("@")[0] || undefined}
                size="xs"
                className="h-4 w-4 text-[8px]"
              />
              <button type="button" onClick={() => setEditAssignee(null)} className="text-gray-400 hover:text-gray-600 transition-colors">
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {/* Calendar popover */}
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  "h-7 w-7 rounded-md flex items-center justify-center transition-colors",
                  editDeadline ? "text-gray-600 bg-gray-100" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100",
                )}
              >
                <CalendarIcon className="h-3.5 w-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end" sideOffset={8}>
              <Calendar
                mode="single"
                selected={editDeadline}
                onSelect={(day) => {
                  setEditDeadline(day);
                  setCalendarOpen(false);
                }}
                initialFocus
              />
            </PopoverContent>
          </Popover>

          {/* Assignee popover */}
          <Popover open={assigneeOpen} onOpenChange={setAssigneeOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  "h-7 w-7 rounded-md flex items-center justify-center transition-colors",
                  editAssignee ? "text-gray-600 bg-gray-100" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100",
                )}
              >
                <UserPlus className="h-3.5 w-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-56 p-1" align="end" sideOffset={8}>
              <div className="space-y-0.5">
                {sortedMembers.length === 0 && (
                  <p className="text-xs text-gray-400 px-2 py-3 text-center">No team members</p>
                )}
                {sortedMembers.map((member) => {
                  const isMe = member.user_id === currentUserId;
                  const isSelected = editAssignee?.user_id === member.user_id;
                  return (
                    <button
                      key={member.user_id}
                      type="button"
                      onClick={() => {
                        setEditAssignee(isSelected ? null : member);
                        setAssigneeOpen(false);
                      }}
                      className={cn(
                        "w-full flex items-center gap-2.5 px-2 py-1.5 rounded-md text-sm transition-colors text-left",
                        isSelected ? "bg-gray-100 text-gray-900" : "text-gray-700 hover:bg-gray-50",
                      )}
                    >
                      <AvatarImage
                        src={member.avatar_url}
                        alt={memberDisplayName(member)}
                        fallbackText={member.full_name || member.email?.split("@")[0] || undefined}
                        size="xs"
                        className="h-5 w-5 text-[9px]"
                      />
                      <span className="truncate">{isMe ? "Me" : memberDisplayName(member)}</span>
                      {isMe && <span className="ml-auto text-[10px] text-gray-400">you</span>}
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>

          {/* Save */}
          <button
            type="button"
            onClick={saveEdit}
            className="h-7 w-7 rounded-md flex items-center justify-center text-green-600 hover:bg-green-50 transition-colors"
          >
            <Check className="h-3.5 w-3.5" />
          </button>

          {/* Cancel */}
          <button
            type="button"
            onClick={cancelEditing}
            className="h-7 w-7 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors hover:bg-gray-50">
      <button
        onClick={() => {
          if (!task.completed) {
            toast({ title: "Task completed", description: task.title });
          }
          onToggle(task.id);
        }}
        className={cn(
          "shrink-0 h-[18px] w-[18px] rounded-full border-2 flex items-center justify-center transition-colors",
          task.completed
            ? "bg-green-500 border-green-500 text-white"
            : "border-gray-300 hover:border-gray-400",
        )}
      >
        {task.completed && <Check className="h-3 w-3" />}
      </button>

      <span
        className={cn(
          "flex-1 text-sm",
          task.completed ? "line-through text-gray-400" : "text-gray-900",
        )}
      >
        {task.title}
      </span>

      {task.deadline && (
        <span className={cn(
          "shrink-0 flex items-center gap-1 text-xs",
          task.completed ? "text-gray-400" : isOverdue ? "text-red-500" : "text-gray-400",
        )}>
          <CalendarIcon className="h-3 w-3" />
          {formatDeadline(task.deadline)}
        </span>
      )}

      {task.assigned_to && assigneeName && (
        <div className="shrink-0" title={assigneeName}>
          <AvatarImage
            src={assigneeAvatar}
            alt={assigneeName}
            fallbackText={assigneeName}
            size="xs"
            className="h-5 w-5 text-[9px]"
          />
        </div>
      )}

      {onEdit && (
        <button
          onClick={startEditing}
          className="shrink-0 p-1 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600 opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}

      <button
        onClick={() => onDelete(task.id)}
        className="shrink-0 p-1 rounded hover:bg-red-100 text-gray-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
