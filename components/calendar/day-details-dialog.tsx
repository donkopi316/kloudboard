"use client";

import { useState, useCallback } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import {
  Plus,
  Video,
  Bell,
  Calendar as CalendarIcon,
  Edit2,
  Trash2,
  Loader2,
  Users,
  Clock,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";

interface Event {
  id?: string;
  uniqueKey: string;
  type: "deadline" | "meeting" | "reminder";
  title: string;
  all_day?: boolean;
  event_date?: string;
  start_time?: string;
  end_time?: string;
  due_date?: string;
  description?: string;
  meet_link?: string;
  status?: string;
  color?: string;
}

interface DayDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: Date | null;
  events: Event[];
  onAddEvent: () => void;
  onEditEvent: (event: Event) => void;
  onDeleteEvent: (eventId: string) => void;
  canAddEvent?: boolean;
  canEditEvents?: boolean;
  canDeleteEvents?: boolean;
}

const EVENT_TYPE_CONFIG = {
  deadline: {
    label: "Deadline",
    icon: Clock,
    bgColor: "bg-amber-50",
    textColor: "text-amber-700",
    borderColor: "border-amber-100",
  },
  meeting: {
    label: "Meeting",
    icon: Users,
    bgColor: "bg-emerald-50",
    textColor: "text-emerald-700",
    borderColor: "border-emerald-100",
  },
  reminder: {
    label: "Event",
    icon: Bell,
    bgColor: "bg-gray-100",
    textColor: "text-gray-700",
    borderColor: "border-gray-200",
  },
} as const;

const ERROR_MESSAGES = {
  deleteRestriction: {
    title: "Cannot delete this item",
    description: "Only calendar events can be deleted here.",
  },
  deleteFailed: { title: "Error", description: "Failed to delete event." },
  deleteSuccess: {
    title: "Event deleted",
    description: "The event has been removed from your calendar.",
  },
} as const;

export function DayDetailsDialog({
  open,
  onOpenChange,
  date,
  events,
  onAddEvent,
  onEditEvent,
  onDeleteEvent,
  canAddEvent = true,
  canEditEvents = true,
  canDeleteEvents = true,
}: DayDetailsDialogProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { toast } = useToast();

  const handleDelete = useCallback(
    async (eventId: string, eventType: string) => {
      if (eventType !== "reminder") {
        toast({ ...ERROR_MESSAGES.deleteRestriction, variant: "destructive" });
        return;
      }

      setDeletingId(eventId);

      try {
        const eventIdClean = eventId.replace("reminder-", "");
        const baseUrl =
          process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        const response = await fetch(`${baseUrl}/api/events/${eventIdClean}`, {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            ...(session?.access_token && {
              Authorization: `Bearer ${session.access_token}`,
            }),
          },
        });

        if (response.ok) {
          toast(ERROR_MESSAGES.deleteSuccess);
          onDeleteEvent(eventId);
        } else {
          toast({ ...ERROR_MESSAGES.deleteFailed, variant: "destructive" });
        }
      } catch (error) {
        console.error("Error deleting event:", error);
        toast({ ...ERROR_MESSAGES.deleteFailed, variant: "destructive" });
      } finally {
        setDeletingId(null);
      }
    },
    [toast, onDeleteEvent],
  );

  if (!date) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden bg-white rounded-2xl border border-gray-100">
        <header className="px-6 pt-6 pb-4 border-b border-gray-100">
          <p className="text-[13px] text-gray-500 font-medium mb-1">
            {format(date, "EEEE")}
          </p>
          <DialogTitle className="text-xl font-semibold text-gray-900">
            {format(date, "MMMM d, yyyy")}
          </DialogTitle>
        </header>

        <div className="p-6 pt-4 space-y-4">
          {events.length === 0 ? (
            <EmptyState onAddEvent={onAddEvent} canAddEvent={canAddEvent} />
          ) : (
            <EventList
              events={events}
              deletingId={deletingId}
              onEdit={onEditEvent}
              onDelete={handleDelete}
              canEdit={canEditEvents}
              canDelete={canDeleteEvents}
            />
          )}

          {events.length > 0 && canAddEvent && (
            <Button
              onClick={onAddEvent}
              variant="outline"
              className="w-full rounded-xl border-dashed border-gray-200 hover:border-gray-300 hover:bg-gray-50/50 text-gray-600"
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Event
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EmptyState({ onAddEvent, canAddEvent = true }: { onAddEvent: () => void; canAddEvent?: boolean }) {
  return (
    <div className="text-center py-12">
      <div className="w-14 h-14 mx-auto mb-4 bg-gray-100 rounded-2xl flex items-center justify-center">
        <CalendarIcon className="h-6 w-6 text-gray-400" />
      </div>
      <p className="text-gray-500 text-[13px] mb-4">No events scheduled</p>
      {canAddEvent && (
        <Button
          onClick={onAddEvent}
          size="sm"
          className="rounded-xl bg-gray-900 text-white hover:bg-gray-800"
        >
          <Plus className="mr-2 h-4 w-4" />
          Add Event
        </Button>
      )}
    </div>
  );
}

interface EventListProps {
  events: Event[];
  deletingId: string | null;
  onEdit: (event: Event) => void;
  onDelete: (eventId: string, eventType: string) => void;
  canEdit?: boolean;
  canDelete?: boolean;
}

function EventList({ events, deletingId, onEdit, onDelete, canEdit = true, canDelete = true }: EventListProps) {
  return (
    <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
      {events.map((event) => (
        <EventCard
          key={event.uniqueKey || event.id}
          event={event}
          isDeleting={deletingId === event.uniqueKey}
          onEdit={onEdit}
          onDelete={onDelete}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      ))}
    </div>
  );
}

interface EventCardProps {
  event: Event;
  isDeleting: boolean;
  onEdit: (event: Event) => void;
  onDelete: (eventId: string, eventType: string) => void;
  canEdit?: boolean;
  canDelete?: boolean;
}

function EventCard({ event, isDeleting, onEdit, onDelete, canEdit = true, canDelete = true }: EventCardProps) {
  const config = EVENT_TYPE_CONFIG[event.type];
  const IconComponent = config.icon;
  const showActions = event.type === "reminder" && (canEdit || canDelete);

  return (
    <div className="p-4 rounded-xl border border-gray-100 bg-gray-50/50 hover:bg-gray-50 transition-all duration-200 group relative">
      <div className="flex items-center justify-between mb-3">
        <EventBadge
          event={event}
          config={config}
          IconComponent={IconComponent}
        />
        {showActions && (
          <EventActions
            event={event}
            isDeleting={isDeleting}
            onEdit={onEdit}
            onDelete={onDelete}
            canEdit={canEdit}
            canDelete={canDelete}
          />
        )}
      </div>

      <h3 className="text-[15px] font-medium text-gray-900 mb-2">
        {event.title}
      </h3>

      <EventDetails event={event} />
    </div>
  );
}

interface EventBadgeProps {
  event: Event;
  config: (typeof EVENT_TYPE_CONFIG)[keyof typeof EVENT_TYPE_CONFIG];
  IconComponent: React.ComponentType<{ className?: string }>;
}

function EventBadge({ event, config, IconComponent }: EventBadgeProps) {
  const customStyle = event.color
    ? {
      backgroundColor: `${event.color}15`,
      color: event.color,
      borderColor: `${event.color}30`,
    }
    : {};

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium ${config.bgColor} ${config.textColor} border ${config.borderColor}`}
      style={event.type === "reminder" ? customStyle : undefined}
    >
      <IconComponent className="h-3 w-3" />
      {config.label}
    </span>
  );
}

interface EventActionsProps {
  event: Event;
  isDeleting: boolean;
  onEdit: (event: Event) => void;
  onDelete: (eventId: string, eventType: string) => void;
  canEdit?: boolean;
  canDelete?: boolean;
}

function EventActions({
  event,
  isDeleting,
  onEdit,
  onDelete,
  canEdit = true,
  canDelete = true,
}: EventActionsProps) {
  return (
    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
      {canEdit && (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg"
          onClick={() => onEdit(event)}
          aria-label="Edit event"
        >
          <Edit2 className="h-3.5 w-3.5" />
        </Button>
      )}
      {canDelete && (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
          onClick={() => onDelete(event.uniqueKey, event.type)}
          disabled={isDeleting}
          aria-label="Delete event"
        >
          {isDeleting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
        </Button>
      )}
    </div>
  );
}

function EventDetails({ event }: { event: Event }) {
  return (
    <div className="space-y-2">
      {event.type === "meeting" && <MeetingDetails event={event} />}
      {event.type === "reminder" && <ReminderDetails event={event} />}
      {event.type === "deadline" && <VideoDetails event={event} />}
    </div>
  );
}

function MeetingDetails({ event }: { event: Event }) {
  if (!event.start_time || !event.end_time) return null;

  return (
    <>
      <div className="flex items-center gap-2 text-[13px] text-gray-500">
        <Clock className="h-3.5 w-3.5 text-gray-400" />
        <span>
          {format(parseISO(event.start_time), "h:mm a")} -{" "}
          {format(parseISO(event.end_time), "h:mm a")}
        </span>
      </div>
      {event.meet_link && (
        <a
          href={event.meet_link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3 py-2 text-[13px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
        >
          <Video className="h-4 w-4" />
          Join Meeting
        </a>
      )}
    </>
  );
}

function ReminderDetails({ event }: { event: Event }) {
  if (!event.event_date) return null;

  return (
    <>
      <div className="flex items-center gap-2 text-[13px] text-gray-500">
        <Clock className="h-3.5 w-3.5 text-gray-400" />
        <span>
          {event.all_day
            ? "All day"
            : format(parseISO(event.event_date), "h:mm a")}
        </span>
      </div>
      {event.description && (
        <p className="text-[13px] text-gray-600 bg-gray-100/50 px-3 py-2 rounded-xl leading-relaxed">
          {event.description}
        </p>
      )}
    </>
  );
}

function VideoDetails({ event }: { event: Event }) {
  if (!event.due_date) return null;

  return (
    <>
      <div className="flex items-center gap-2 text-[13px] text-gray-500">
        <Clock className="h-3.5 w-3.5 text-gray-400" />
        <span>Due: {format(parseISO(event.due_date), "h:mm a")}</span>
      </div>
      {event.status && (
        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-medium bg-gray-100 text-gray-600">
          {event.status}
        </span>
      )}
    </>
  );
}
