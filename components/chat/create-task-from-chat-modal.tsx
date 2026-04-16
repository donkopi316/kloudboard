"use client";

import { useState, useMemo } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { Calendar } from "@/components/ui/calendar";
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
import { ChannelMessageWithUser } from "@/lib/types/chat.types";
import { ListTodo, Sparkles, Loader2, CalendarIcon, ChevronsUpDown, Check } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";

const formSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  deadline: z.string().optional(),
  assigned_to: z.string().optional(),
});

type FormData = z.infer<typeof formSchema>;

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  full_name?: string | null;
  avatar_url?: string | null;
}

interface CreateTaskFromChatModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  message: ChannelMessageWithUser;
  contextMessages: ChannelMessageWithUser[];
  teamMembers: TeamMember[];
  projectId: string;
  onTaskCreated: (title: string, deadline?: string, assignedTo?: { id: string; name: string; avatar?: string | null }) => void;
}

export function CreateTaskFromChatModal({
  open,
  onOpenChange,
  message,
  contextMessages,
  teamMembers,
  projectId,
  onTaskCreated,
}: CreateTaskFromChatModalProps) {
  const [aiLoading, setAiLoading] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      description: "",
      deadline: "",
      assigned_to: "",
    },
  });

  const surroundingMessages = useMemo(() => {
    const idx = contextMessages.findIndex((m) => m.id === message.id);
    if (idx === -1) return [message];
    const start = Math.max(0, idx - 5);
    const end = Math.min(contextMessages.length, idx + 6);
    return contextMessages.slice(start, end);
  }, [contextMessages, message]);

  const messageTimestamp = format(new Date(message.created_at), "h:mm a");

  const handleAiGenerate = async () => {
    setAiLoading(true);
    try {
      const response = await fetch(`/api/parse-chat-task`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message.content,
          context: surroundingMessages.map((m) => ({
            content: m.content,
            user_name: m.user_name,
            created_at: m.created_at,
          })),
          team_members: teamMembers.map((m) => ({
            id: m.user_id,
            name: m.full_name || m.email?.split("@")[0],
          })),
        }),
      });

      if (!response.ok) throw new Error("AI endpoint unavailable");

      const data = await response.json();

      if (data.title) form.setValue("title", data.title);
      if (data.description) form.setValue("description", data.description);
      if (data.deadline) form.setValue("deadline", data.deadline);
      if (data.assigned_to) form.setValue("assigned_to", data.assigned_to);
    } catch {
      toast({
        title: "AI unavailable",
        description: "Fill in the task details manually",
      });
    } finally {
      setAiLoading(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    setIsSubmitting(true);
    const assignee = teamMembers.find((m) => m.user_id === data.assigned_to);

    let googleSyncError: string | null = null;
    try {
      const res = await apiFetch(`/api/projects/${projectId}/tasks/from-chat`, {
        method: "POST",
        body: JSON.stringify({
          title: data.title,
          description: data.description,
          deadline: data.deadline || undefined,
          assignedToUserId: data.assigned_to || undefined,
          contextMessages: surroundingMessages.map((m) => ({
            content: m.content,
            user_name: m.user_name,
            created_at: m.created_at,
          })),
          sourceMessageId: message.id,
        }),
      });

      if (res.ok) {
        const payload = await res.json().catch(() => ({}));
        if (payload.googleError) {
          googleSyncError = payload.googleError as string;
        }

        onTaskCreated(
          data.title,
          data.deadline || undefined,
          assignee
            ? {
              id: assignee.user_id,
              name: assignee.full_name || assignee.email?.split("@")[0] || "User",
              avatar: assignee.avatar_url,
            }
            : undefined,
        );

        if (googleSyncError) {
          toast({
            title: "Task created (partial sync)",
            description: `"${data.title}" was created in kloudboard, but Google Tasks sync failed: ${googleSyncError}`,
            variant: "destructive",
          });
        } else {
          toast({
            title: "Task created",
            description: `"${data.title}" has been added to your tasks and Google Tasks`,
          });
        }

        form.reset();
        onOpenChange(false);
      } else {
        const errorData = await res.json().catch(() => ({}));
        toast({
          title: "Failed to create task",
          description: errorData.error || "Please try again",
          variant: "destructive",
        });
      }
    } catch (err) {
      console.error("[CreateTaskFromChatModal] tasks/from-chat error", err);
      googleSyncError = "Failed to sync task to Google Tasks";
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Create Task</DialogTitle>
        <DialogDescription className="sr-only">Create a task from a chat message</DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <ListTodo className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Create Task</h2>
            <p className="text-sm text-gray-500">Generate from chat message</p>
          </div>
        </div>

        <form onSubmit={form.handleSubmit(onSubmit)}>
          <div className="px-5 py-4 space-y-4">
            {/* Message preview */}
            <div className="rounded-lg bg-gray-50 border border-[#E4E7EB] p-3">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-medium text-gray-700">{message.user_name || "Unknown"}</span>
                <span className="text-[10px] text-gray-400">{messageTimestamp}</span>
              </div>
              <p className="text-sm text-gray-600 line-clamp-3">{message.content}</p>
            </div>

            {/* AI Generate button */}
            <Button
              type="button"
              size="sm"
              className="w-full gap-2 text-sm bg-gray-900 text-white hover:bg-gray-800"
              onClick={handleAiGenerate}
              disabled={aiLoading}
            >
              {aiLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {aiLoading ? "Generating..." : "AI Generate Task"}
            </Button>

            {/* Title */}
            <Controller
              name="title"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                    Title
                  </FieldLabel>
                  <Input
                    {...field}
                    id={field.name}
                    placeholder="Task title"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            {/* Description */}
            <Controller
              name="description"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                    Description
                  </FieldLabel>
                  <Textarea
                    {...field}
                    id={field.name}
                    placeholder="Optional description"
                    rows={3}
                    className="resize-none"
                  />
                </Field>
              )}
            />

            {/* Deadline + Assignee in 2-col grid */}
            <div className="grid grid-cols-2 gap-3">
              {/* Deadline */}
              <Controller
                name="deadline"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel className="text-xs text-muted-foreground">
                      Deadline
                    </FieldLabel>
                    <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal h-10 border-[#E4E7EB] text-sm",
                            !field.value && "text-gray-400",
                            field.value && "text-gray-900",
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4 text-gray-400" />
                          {field.value
                            ? format(new Date(field.value), "MMM d, yyyy")
                            : "Pick a date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value ? new Date(field.value) : undefined}
                          onSelect={(date) => {
                            field.onChange(date ? format(date, "yyyy-MM-dd") : "");
                            setCalendarOpen(false);
                          }}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </Field>
                )}
              />

              {/* Assignee */}
              <Controller
                name="assigned_to"
                control={form.control}
                render={({ field }) => {
                  const selectedMember = teamMembers.find((m) => m.user_id === field.value);
                  const getInitials = (name?: string) => {
                    if (!name) return "?";
                    const parts = name.split(" ");
                    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
                    return name.substring(0, 2).toUpperCase();
                  };
                  return (
                    <Field>
                      <FieldLabel className="text-xs text-muted-foreground">
                        Assignee
                      </FieldLabel>
                      <Popover open={assigneeOpen} onOpenChange={setAssigneeOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            role="combobox"
                            className={cn(
                              "w-full justify-between font-normal h-10 border-[#E4E7EB] text-sm",
                              !field.value && "text-gray-400",
                              field.value && "text-gray-900",
                            )}
                          >
                            <span className="flex items-center gap-2 truncate">
                              {selectedMember ? (
                                <>
                                  <span className="h-5 w-5 rounded-full bg-gray-200 flex items-center justify-center text-[10px] font-medium text-gray-600 shrink-0">
                                    {getInitials(selectedMember.full_name || selectedMember.email)}
                                  </span>
                                  {selectedMember.full_name || selectedMember.email?.split("@")[0]}
                                </>
                              ) : (
                                "Select member"
                              )}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[220px] p-0" align="start">
                          <Command>
                            <CommandInput placeholder="Search members..." />
                            <CommandList>
                              <CommandEmpty>No members found.</CommandEmpty>
                              <CommandGroup>
                                {teamMembers.map((member) => {
                                  const name = member.full_name || member.email?.split("@")[0] || "User";
                                  const isSelected = field.value === member.user_id;
                                  return (
                                    <CommandItem
                                      key={member.user_id}
                                      value={member.full_name || member.email || member.user_id}
                                      onSelect={() => {
                                        field.onChange(isSelected ? "" : member.user_id);
                                        setAssigneeOpen(false);
                                      }}
                                      className="flex items-center gap-2.5 py-2"
                                    >
                                      <span className={cn(
                                        "h-7 w-7 rounded-full flex items-center justify-center text-xs font-medium shrink-0",
                                        isSelected ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600",
                                      )}>
                                        {getInitials(member.full_name || member.email)}
                                      </span>
                                      <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium truncate">{name}</p>
                                        {member.email && member.full_name && (
                                          <p className="text-[11px] text-gray-400 truncate">{member.email}</p>
                                        )}
                                      </div>
                                      {isSelected && (
                                        <Check className="h-4 w-4 text-gray-900 shrink-0" />
                                      )}
                                    </CommandItem>
                                  );
                                })}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </Field>
                  );
                }}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-gray-900 text-white hover:bg-gray-800 gap-2"
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSubmitting ? "Creating..." : "Create Task"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
