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
  type: "video" | "meeting" | "reminder";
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
}

const EVENT_TYPE_CONFIG = {
  video: {
    label: "Video",
    icon: Video,
    bgColor: "bg-blue-50",
    textColor: "text-blue-700",
    borderColor: "border-blue-100",
  },
  meeting: {
    label: "Meeting",
    icon: Users,
    bgColor: "bg-green-50",
    textColor: "text-green-700",
    borderColor: "border-green-100",
  },
  reminder: {
    label: "Event",
    icon: Bell,
    bgColor: "bg-purple-50",
    textColor: "text-purple-700",
    borderColor: "border-purple-100",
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
        let baseUrl =
          process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
        baseUrl = baseUrl.replace(/\/api\/?$/, "");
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
      <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden bg-[#f9fafb]">
        <header className="bg-gradient-to-br from-gray-50 to-white px-6 pt-6 pb-4">
          <p className="text-sm text-gray-500 font-medium mb-1">
            {format(date, "EEEE")}
          </p>
          <DialogTitle className="text-2xl font-bold text-gray-900">
            {format(date, "MMMM d, yyyy")}
          </DialogTitle>
        </header>

        <div className="p-6 pt-4 space-y-4 bg-white">
          {events.length === 0 ? (
            <EmptyState onAddEvent={onAddEvent} />
          ) : (
            <EventList
              events={events}
              deletingId={deletingId}
              onEdit={onEditEvent}
              onDelete={handleDelete}
            />
          )}

          {events.length > 0 && (
            <Button
              onClick={onAddEvent}
              variant="outline"
              className="w-full rounded-lg border-dashed"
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

function EmptyState({ onAddEvent }: { onAddEvent: () => void }) {
  return (
    <div className="text-center py-12">
      <div className="w-16 h-16 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
        <CalendarIcon className="h-8 w-8 text-gray-400" />
      </div>
      <p className="text-gray-500 text-sm mb-4">No events scheduled</p>
      <Button
        onClick={onAddEvent}
        size="sm"
        className="rounded-lg bg-blue-600 text-white hover:bg-blue-700 shadow-sm hover:shadow-md"
      >
        <Plus className="mr-2 h-4 w-4" />
        Add Event
      </Button>
    </div>
  );
}

interface EventListProps {
  events: Event[];
  deletingId: string | null;
  onEdit: (event: Event) => void;
  onDelete: (eventId: string, eventType: string) => void;
}

function EventList({ events, deletingId, onEdit, onDelete }: EventListProps) {
  return (
    <div className="space-y-3 max-h-[400px] overflow-y-auto custom-scrollbar pr-1">
      {events.map((event) => (
        <EventCard
          key={event.uniqueKey || event.id}
          event={event}
          isDeleting={deletingId === event.uniqueKey}
          onEdit={onEdit}
          onDelete={onDelete}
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
}

function EventCard({ event, isDeleting, onEdit, onDelete }: EventCardProps) {
  const config = EVENT_TYPE_CONFIG[event.type];
  const IconComponent = config.icon;

  return (
    <div className="p-4 rounded-xl border border-gray-100 bg-white hover:shadow-sm transition-all duration-200 group relative">
      <div className="flex items-center justify-between mb-3">
        <EventBadge
          event={event}
          config={config}
          IconComponent={IconComponent}
        />
        {event.type === "reminder" && (
          <EventActions
            event={event}
            isDeleting={isDeleting}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        )}
      </div>

      <h3 className="text-base font-semibold text-gray-900 mb-2">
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
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${config.bgColor} ${config.textColor} border ${config.borderColor}`}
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
}

function EventActions({
  event,
  isDeleting,
  onEdit,
  onDelete,
}: EventActionsProps) {
  return (
    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 text-gray-400 hover:text-blue-600 hover:bg-blue-50"
        onClick={() => onEdit(event)}
        aria-label="Edit event"
      >
        <Edit2 className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 text-gray-400 hover:text-red-600 hover:bg-red-50"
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
    </div>
  );
}

function EventDetails({ event }: { event: Event }) {
  return (
    <div className="space-y-2">
      {event.type === "meeting" && <MeetingDetails event={event} />}
      {event.type === "reminder" && <ReminderDetails event={event} />}
      {event.type === "video" && <VideoDetails event={event} />}
    </div>
  );
}

function MeetingDetails({ event }: { event: Event }) {
  if (!event.start_time || !event.end_time) return null;

  return (
    <>
      <div className="flex items-center gap-2 text-sm text-gray-600">
        <Clock className="h-4 w-4 text-gray-400" />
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
          className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-green-700 bg-green-50 hover:bg-green-100 rounded-lg transition-colors"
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
      <div className="flex items-center gap-2 text-sm text-gray-600">
        <Clock className="h-4 w-4 text-gray-400" />
        <span>
          {event.all_day
            ? "All day"
            : format(parseISO(event.event_date), "h:mm a")}
        </span>
      </div>
      {event.description && (
        <p className="text-sm text-gray-600 bg-gray-50 px-3 py-2 rounded-lg leading-relaxed">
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
      <div className="flex items-center gap-2 text-sm text-gray-600">
        <Clock className="h-4 w-4 text-gray-400" />
        <span>Due: {format(parseISO(event.due_date), "h:mm a")}</span>
      </div>
      {event.status && (
        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-700">
          {event.status}
        </span>
      )}
    </>
  );
}
