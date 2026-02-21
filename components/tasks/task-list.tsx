"use client";

import { useState, KeyboardEvent } from "react";
import { Task } from "@/lib/types/task.types";
import { TaskItem } from "./task-item";
import { Plus, ListTodo, ChevronDown, Calendar as CalendarIcon, UserPlus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AvatarImage } from "@/components/ui/avatar-image";
import { format } from "date-fns";

export interface TaskListMember {
  id: string;
  user_id: string;
  full_name: string | null;
  email?: string | null;
  avatar_url: string | null;
}

export function memberDisplayName(m: TaskListMember): string {
  return m.full_name || (m.email ? m.email.split("@")[0] : null) || "Unknown";
}

interface AddTaskInputProps {
  onAdd: (title: string, deadline?: string, assignedTo?: { id: string; name: string; avatar?: string | null }) => void;
  members: TaskListMember[];
  currentUserId: string;
}

function AddTaskInput({ onAdd, members, currentUserId }: AddTaskInputProps) {
  const [inputValue, setInputValue] = useState("");
  const [deadline, setDeadline] = useState<Date | undefined>(undefined);
  const [assignee, setAssignee] = useState<TaskListMember | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);

  const handleSubmit = () => {
    if (!inputValue.trim()) return;
    onAdd(
      inputValue.trim(),
      deadline ? format(deadline, "yyyy-MM-dd") : undefined,
      assignee ? { id: assignee.user_id, name: memberDisplayName(assignee), avatar: assignee.avatar_url } : undefined,
    );
    setInputValue("");
    setDeadline(undefined);
    setAssignee(null);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") handleSubmit();
  };

  // Sort members: current user ("Me") first, then alphabetically
  const sortedMembers = [...members].sort((a, b) => {
    if (a.user_id === currentUserId) return -1;
    if (b.user_id === currentUserId) return 1;
    return memberDisplayName(a).localeCompare(memberDisplayName(b));
  });

  return (
    <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[#E4E7EB] bg-white shadow-sm transition-all focus-within:ring-2 focus-within:ring-gray-900/5 focus-within:border-gray-300">
      <Plus className="h-4 w-4 text-gray-400 shrink-0" />
      <input
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Add a task..."
        className="flex-1 text-sm bg-transparent outline-none placeholder:text-gray-400"
      />

      <div className="flex items-center gap-1 shrink-0">
        {/* Deadline badge */}
        {deadline && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 text-xs text-gray-600">
            {format(deadline, "MMM d")}
            <button
              type="button"
              onClick={() => setDeadline(undefined)}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}

        {/* Assignee badge */}
        {assignee && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-gray-100">
            <AvatarImage
              src={assignee.avatar_url}
              alt={memberDisplayName(assignee)}
              fallbackText={assignee.full_name || assignee.email?.split("@")[0] || undefined}
              size="xs"
              className="h-4 w-4 text-[8px]"
            />
            <button
              type="button"
              onClick={() => setAssignee(null)}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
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
                deadline ? "text-gray-600 bg-gray-100" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100",
              )}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="end" sideOffset={8}>
            <Calendar
              mode="single"
              selected={deadline}
              onSelect={(day) => {
                setDeadline(day);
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
                assignee ? "text-gray-600 bg-gray-100" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100",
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
                const isSelected = assignee?.user_id === member.user_id;
                return (
                  <button
                    key={member.user_id}
                    type="button"
                    onClick={() => {
                      setAssignee(isSelected ? null : member);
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
                    {isMe && (
                      <span className="ml-auto text-[10px] text-gray-400">you</span>
                    )}
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}

interface TaskListProps {
  activeTasks: Task[];
  completedTasks: Task[];
  onAdd: (title: string, deadline?: string, assignedTo?: { id: string; name: string; avatar?: string | null }) => void;
  onToggle: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onEdit?: (taskId: string, updates: { title?: string; deadline?: string | null; assigned_to?: string | null; assigned_to_name?: string | null; assigned_to_avatar?: string | null }) => void;
  members?: TaskListMember[];
  currentUserId?: string;
}

export function TaskList({ activeTasks, completedTasks, onAdd, onToggle, onDelete, onEdit, members = [], currentUserId = "" }: TaskListProps) {
  const [showCompleted, setShowCompleted] = useState(false);

  if (activeTasks.length === 0 && completedTasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="h-14 w-14 bg-gray-100 rounded-xl flex items-center justify-center mb-5">
          <ListTodo className="h-7 w-7 text-gray-400" />
        </div>
        <h2 className="text-lg font-semibold text-gray-900 mb-2">No tasks yet</h2>
        <p className="text-sm text-gray-500 mb-6">Add your first task below to get started.</p>
        <div className="w-full max-w-sm">
          <AddTaskInput onAdd={onAdd} members={members} currentUserId={currentUserId} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AddTaskInput onAdd={onAdd} members={members} currentUserId={currentUserId} />

      {/* Active tasks */}
      <div className="space-y-0.5">
        {activeTasks.map((task) => (
          <TaskItem key={task.id} task={task} onToggle={onToggle} onDelete={onDelete} onEdit={onEdit} members={members} currentUserId={currentUserId} />
        ))}
      </div>

      {/* Completed tasks */}
      {completedTasks.length > 0 && (
        <div>
          <button
            onClick={() => setShowCompleted(!showCompleted)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs text-gray-500 hover:text-gray-700 transition-colors"
          >
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", !showCompleted && "-rotate-90")} />
            Completed ({completedTasks.length})
          </button>
          {showCompleted && (
            <div className="space-y-0.5 opacity-60">
              {completedTasks.map((task) => (
                <TaskItem key={task.id} task={task} onToggle={onToggle} onDelete={onDelete} onEdit={onEdit} members={members} currentUserId={currentUserId} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
