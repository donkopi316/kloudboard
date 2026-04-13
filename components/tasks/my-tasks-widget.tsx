"use client";

import { useState, useRef, useEffect, KeyboardEvent } from "react";
import Link from "next/link";
import { Task } from "@/lib/types/task.types";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  Check,
  Plus,
  ArrowRight,
  ListTodo,
  Calendar as CalendarIcon,
  UserPlus,
  X,
  Pencil,
  Trash2,
} from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AvatarImage } from "@/components/ui/avatar-image";
import { format } from "date-fns";
import type { TaskListMember } from "./task-list";
import { memberDisplayName } from "./task-list";

interface MyTasksWidgetProps {
  tasks: Task[];
  onAdd: (title: string, deadline?: string, assignedTo?: { id: string; name: string; avatar?: string | null }) => void;
  onToggle: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
  onEdit?: (taskId: string, updates: { title?: string; deadline?: string | null; assigned_to?: string | null; assigned_to_name?: string | null; assigned_to_avatar?: string | null }) => void;
  members?: TaskListMember[];
  currentUserId?: string;
}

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

export function MyTasksWidget({ tasks, onAdd, onToggle, onDelete, onEdit, members = [], currentUserId = "" }: MyTasksWidgetProps) {
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const [deadline, setDeadline] = useState<Date | undefined>(undefined);
  const [assignee, setAssignee] = useState<TaskListMember | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editDeadline, setEditDeadline] = useState<Date | undefined>(undefined);
  const [editAssignee, setEditAssignee] = useState<TaskListMember | null>(null);
  const [editCalendarOpen, setEditCalendarOpen] = useState(false);
  const [editAssigneeOpen, setEditAssigneeOpen] = useState(false);

  const calendarOpenRef = useRef(calendarOpen);
  const assigneeOpenRef = useRef(assigneeOpen);
  useEffect(() => {
    calendarOpenRef.current = calendarOpen;
    assigneeOpenRef.current = assigneeOpen;
  }, [calendarOpen, assigneeOpen]);

  const activeTasks = tasks.filter((t) => !t.completed);
  const display = activeTasks.slice(0, 5);

  const sortedMembers = [...members].sort((a, b) => {
    if (a.user_id === currentUserId) return -1;
    if (b.user_id === currentUserId) return 1;
    return memberDisplayName(a).localeCompare(memberDisplayName(b));
  });

  const handleSubmit = () => {
    if (!value.trim()) return;
    onAdd(
      value.trim(),
      deadline ? format(deadline, "yyyy-MM-dd") : undefined,
      assignee ? { id: assignee.user_id, name: memberDisplayName(assignee), avatar: assignee.avatar_url } : undefined,
    );
    setValue("");
    setDeadline(undefined);
    setAssignee(null);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") handleSubmit();
    if (e.key === "Escape") {
      setValue("");
      setDeadline(undefined);
      setAssignee(null);
      setAdding(false);
    }
  };

  const handleCancel = () => {
    setValue("");
    setDeadline(undefined);
    setAssignee(null);
    setAdding(false);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditValue("");
    setEditDeadline(undefined);
    setEditAssignee(null);
    setEditCalendarOpen(false);
    setEditAssigneeOpen(false);
  };

  const handleStartEdit = (task: Task) => {
    setEditingId(task.id);
    setEditValue(task.title);
    setEditDeadline(task.deadline ? new Date(task.deadline + "T00:00:00") : undefined);
    setEditAssignee(task.assigned_to ? members.find((m) => m.user_id === task.assigned_to) || null : null);
    setEditCalendarOpen(false);
    setEditAssigneeOpen(false);
  };

  const handleSaveEdit = () => {
    if (!editValue.trim() || !onEdit) {
      handleCancelEdit();
      return;
    }
    if (editingId) {
      onEdit(editingId, {
        title: editValue.trim(),
        deadline: editDeadline ? format(editDeadline, "yyyy-MM-dd") : null,
        assigned_to: editAssignee?.user_id || null,
        assigned_to_name: editAssignee ? memberDisplayName(editAssignee) : null,
        assigned_to_avatar: editAssignee?.avatar_url || null,
      });
    }
    handleCancelEdit();
  };

  const handleEditKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") handleSaveEdit();
    if (e.key === "Escape") handleCancelEdit();
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden h-full flex flex-col">
      <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <ListTodo className="h-4 w-4 text-gray-500" />
          <h3 className="text-sm font-semibold text-gray-900">My Tasks</h3>
        </div>
        <Link
          href="/tasks"
          className="text-xs text-gray-500 hover:text-gray-700 flex items-center gap-1 transition-colors"
        >
          View all
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto min-h-0 px-3 py-2">
        {display.length === 0 && !adding ? (
          <div className="flex flex-col items-center justify-center h-full py-8 px-4">
            <p className="text-sm text-gray-400">No tasks yet</p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {display.map((task) => {
              const isOverdue = task.deadline && new Date(task.deadline + "T00:00:00") < new Date(new Date().toDateString());
              const assigneeMember = task.assigned_to ? members.find((m) => m.user_id === task.assigned_to) : null;
              const assigneeName = task.assigned_to
                ? task.assigned_to === currentUserId
                  ? "Me"
                  : task.assigned_to_name || (assigneeMember ? memberDisplayName(assigneeMember) : null)
                : null;
              const assigneeAvatar = task.assigned_to
                ? task.assigned_to_avatar || assigneeMember?.avatar_url || null
                : null;
              const isEditing = editingId === task.id;

              return (
                <div
                  key={task.id}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors group"
                >
                  <button
                    onClick={() => {
                      if (!task.completed) {
                        toast({ title: "Task completed", description: task.title });
                      }
                      onToggle(task.id);
                    }}
                    className="shrink-0 h-4 w-4 rounded-full border-2 border-gray-300 hover:border-gray-400 flex items-center justify-center transition-colors"
                  >
                    <Check className="h-2.5 w-2.5 text-transparent group-hover:text-gray-300" />
                  </button>
                  {isEditing ? (
                    <div className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1 rounded-lg border border-[#E4E7EB] bg-white shadow-sm transition-all focus-within:ring-2 focus-within:ring-gray-900/5 focus-within:border-gray-300">
                      <input
                        autoFocus
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={handleEditKeyDown}
                        className="flex-1 text-sm text-gray-800 bg-transparent outline-none min-w-0"
                      />
                      <div className="flex items-center gap-0.5 shrink-0">
                        {editDeadline && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-gray-100 text-[10px] text-gray-600">
                            {format(editDeadline, "MMM d")}
                            <button
                              type="button"
                              onClick={() => setEditDeadline(undefined)}
                              className="text-gray-400 hover:text-gray-600 transition-colors"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </span>
                        )}
                        {editAssignee && (
                          <span className="inline-flex items-center gap-1 px-1 py-0.5 rounded-md bg-gray-100">
                            <AvatarImage
                              src={editAssignee.avatar_url}
                              alt={memberDisplayName(editAssignee)}
                              fallbackText={editAssignee.full_name || editAssignee.email?.split("@")[0] || undefined}
                              size="xs"
                              className="h-4 w-4 text-[8px]"
                            />
                            <button
                              type="button"
                              onClick={() => setEditAssignee(null)}
                              className="text-gray-400 hover:text-gray-600 transition-colors"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </span>
                        )}
                        <Popover open={editCalendarOpen} onOpenChange={setEditCalendarOpen}>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              className={cn(
                                "h-6 w-6 rounded-md flex items-center justify-center transition-colors",
                                editDeadline ? "text-gray-600 bg-gray-100" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100",
                              )}
                            >
                              <CalendarIcon className="h-3 w-3" />
                            </button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="end" sideOffset={8}>
                            <Calendar
                              mode="single"
                              selected={editDeadline}
                              onSelect={(day) => {
                                setEditDeadline(day);
                                setEditCalendarOpen(false);
                              }}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                        <Popover open={editAssigneeOpen} onOpenChange={setEditAssigneeOpen}>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              className={cn(
                                "h-6 w-6 rounded-md flex items-center justify-center transition-colors",
                                editAssignee ? "text-gray-600 bg-gray-100" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100",
                              )}
                            >
                              <UserPlus className="h-3 w-3" />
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
                                      setEditAssigneeOpen(false);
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
                        <button
                          type="button"
                          onClick={handleSaveEdit}
                          className="h-6 w-6 rounded-md flex items-center justify-center text-green-600 hover:bg-green-50 transition-colors"
                          title="Save"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="h-6 w-6 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                          title="Cancel"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span className="flex-1 text-sm text-gray-800 truncate">{task.title}</span>
                  )}
                  {!isEditing && (
                    <div className="shrink-0 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      {onEdit && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleStartEdit(task); }}
                          className="h-5 w-5 rounded flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onDelete(task.id); }}
                          className="h-5 w-5 rounded flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}
                  {!isEditing && task.deadline && (
                    <span className={cn(
                      "shrink-0 flex items-center gap-1 text-[10px]",
                      isOverdue ? "text-red-500" : "text-gray-400",
                    )}>
                      <CalendarIcon className="h-3 w-3" />
                      {formatDeadline(task.deadline)}
                    </span>
                  )}
                  {!isEditing && task.assigned_to && assigneeName && (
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
                </div>
              );
            })}
          </div>
        )}

        {activeTasks.length > 5 && (
          <Link
            href="/tasks"
            className="block text-center text-xs text-gray-400 hover:text-gray-600 py-2 transition-colors"
          >
            +{activeTasks.length - 5} more
          </Link>
        )}
      </div>

      <div className="px-3 py-2.5 border-t border-gray-100 shrink-0">
        {adding ? (
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[#E4E7EB] bg-white shadow-sm transition-all focus-within:ring-2 focus-within:ring-gray-900/5 focus-within:border-gray-300">
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={() => {
                // Delay so portaled popover can open; use refs — closure would still see
                // calendarOpen/assigneeOpen as false right after blur.
                setTimeout(() => {
                  if (
                    !value.trim() &&
                    !calendarOpenRef.current &&
                    !assigneeOpenRef.current
                  ) {
                    handleCancel();
                  }
                }, 200);
              }}
              placeholder="Task name, then Enter"
              className="flex-1 text-sm bg-transparent outline-none placeholder:text-gray-400 min-w-0"
            />

            <div className="flex items-center gap-0.5 shrink-0">
              {/* Deadline badge */}
              {deadline && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-gray-100 text-[10px] text-gray-600">
                  {format(deadline, "MMM d")}
                  <button
                    type="button"
                    onClick={() => setDeadline(undefined)}
                    className="text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              )}

              {/* Assignee badge */}
              {assignee && (
                <span className="inline-flex items-center gap-1 px-1 py-0.5 rounded-md bg-gray-100">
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
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              )}

              {/* Calendar popover */}
              <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    className={cn(
                      "h-6 w-6 rounded-md flex items-center justify-center transition-colors",
                      deadline ? "text-gray-600 bg-gray-100" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100",
                    )}
                  >
                    <CalendarIcon className="h-3 w-3" />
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
                    onMouseDown={(e) => e.preventDefault()}
                    className={cn(
                      "h-6 w-6 rounded-md flex items-center justify-center transition-colors",
                      assignee ? "text-gray-600 bg-gray-100" : "text-gray-400 hover:text-gray-600 hover:bg-gray-100",
                    )}
                  >
                    <UserPlus className="h-3 w-3" />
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
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-700 transition-colors px-1"
          >
            <Plus className="h-3.5 w-3.5" />
            Add task
          </button>
        )}
      </div>
    </div>
  );
}
