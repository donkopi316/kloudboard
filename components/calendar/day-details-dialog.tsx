"use client";

import { useState, useCallback } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import {
  Plus,
  Video,
  Bell,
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
  onEventClick?: (event: Event, position?: { x: number; y: number }) => void;
  canAddEvent?: boolean;
  canEditEvents?: boolean;
  canDeleteEvents?: boolean;
}

const EVENT_TYPE_CONFIG = {
  deadline: {
    label: "Deadline",
    icon: Clock,
    dotColor: "bg-amber-400",
  },
  meeting: {
    label: "Meeting",
    icon: Users,
    dotColor: "bg-emerald-400",
  },
  reminder: {
    label: "Event",
    icon: Bell,
    dotColor: "bg-blue-400",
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
  onEventClick,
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
      <DialogContent className="sm:max-w-[400px] p-0 overflow-hidden bg-white rounded-2xl border border-[#E4E7EB]">
        <div className="px-5 pt-5 pb-3">
          <p className="text-[11px] uppercase tracking-wider text-gray-400 font-medium">
            {format(date, "EEEE")}
          </p>
          <DialogTitle className="text-base font-semibold text-gray-900 mt-0.5">
            {format(date, "MMMM d, yyyy")}
          </DialogTitle>
        </div>

        <div className="px-5 pb-5">
          {events.length === 0 ? (
            <EmptyState onAddEvent={onAddEvent} canAddEvent={canAddEvent} />
          ) : (
            <>
              <div className="space-y-1 max-h-[360px] overflow-y-auto">
                {events.map((event) => (
                  <EventRow
                    key={event.uniqueKey || event.id}
                    event={event}
                    isDeleting={deletingId === event.uniqueKey}
                    onEdit={onEditEvent}
                    onDelete={handleDelete}
                    onClick={onEventClick}
                    canEdit={canEditEvents}
                    canDelete={canDeleteEvents}
                  />
                ))}
              </div>

              {canAddEvent && (
                <Button
                  onClick={onAddEvent}
                  size="sm"
                  className="w-full mt-3 rounded-lg bg-gray-900 text-white hover:bg-gray-800 text-[13px] h-9"
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add event
                </Button>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EmptyState({ onAddEvent, canAddEvent = true }: { onAddEvent: () => void; canAddEvent?: boolean }) {
  return (
    <div className="text-center py-8">
      <p className="text-gray-400 text-[13px] mb-4">No events on this day</p>
      {canAddEvent && (
        <Button
          onClick={onAddEvent}
          size="sm"
          className="rounded-lg bg-gray-900 text-white hover:bg-gray-800 text-[13px] h-8 px-3"
        >
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Add event
        </Button>
      )}
    </div>
  );
}

interface EventRowProps {
  event: Event;
  isDeleting: boolean;
  onEdit: (event: Event) => void;
  onDelete: (eventId: string, eventType: string) => void;
  onClick?: (event: Event, position?: { x: number; y: number }) => void;
  canEdit?: boolean;
  canDelete?: boolean;
}

function EventRow({ event, isDeleting, onEdit, onDelete, onClick, canEdit = true, canDelete = true }: EventRowProps) {
  const config = EVENT_TYPE_CONFIG[event.type];
  const showActions = event.type === "reminder" && (canEdit || canDelete);

  const timeStr = getTimeString(event);

  return (
    <div
      className="flex items-start gap-3 px-2.5 py-2.5 rounded-lg hover:bg-gray-50 transition-colors group cursor-pointer"
      onClick={(e) => onClick?.(event, { x: e.clientX, y: e.clientY })}
    >
      <div className={`w-2 h-2 rounded-full mt-[5px] shrink-0 ${event.color ? "" : config.dotColor}`} style={event.color ? { backgroundColor: event.color } : undefined} />
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-gray-900 truncate">
              {event.title}
            </p>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[11px] text-gray-400 font-medium">{config.label}</span>
              {timeStr && (
                <>
                  <span className="text-gray-300">·</span>
                  <span className="text-[11px] text-gray-400">{timeStr}</span>
                </>
              )}
            </div>
          </div>
          {showActions && (
            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
              {canEdit && (
                <button
                  type="button"
                  className="h-6 w-6 flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
                  onClick={(e) => { e.stopPropagation(); onEdit(event); }}
                >
                  <Edit2 className="h-3 w-3" />
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  className="h-6 w-6 flex items-center justify-center text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                  onClick={(e) => { e.stopPropagation(); onDelete(event.uniqueKey, event.type); }}
                  disabled={isDeleting}
                >
                  {isDeleting ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2 className="h-3 w-3" />
                  )}
                </button>
              )}
            </div>
          )}
        </div>
        {event.description && (
          <p className="text-[12px] text-gray-400 mt-1 line-clamp-1" style={{ overflowWrap: "anywhere" }}>
            {event.description}
          </p>
        )}
        {event.type === "meeting" && event.meet_link && (
          <a
            href={event.meet_link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 px-2 py-0.5 rounded mt-1.5 transition-colors"
            onClick={(e) => e.stopPropagation()}
          >
            <Video className="h-3 w-3" />
            Join Meeting
          </a>
        )}
        {event.type === "deadline" && event.status && (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-600 mt-1.5">
            {event.status}
          </span>
        )}
      </div>
    </div>
  );
}

function getTimeString(event: Event): string | null {
  if (event.type === "meeting" && event.start_time && event.end_time) {
    return `${format(parseISO(event.start_time), "h:mm a")} – ${format(parseISO(event.end_time), "h:mm a")}`;
  }
  if (event.type === "reminder" && event.event_date) {
    return event.all_day ? "All day" : format(parseISO(event.event_date), "h:mm a");
  }
  if (event.type === "deadline" && event.due_date) {
    return `Due ${format(parseISO(event.due_date), "h:mm a")}`;
  }
  return null;
}
