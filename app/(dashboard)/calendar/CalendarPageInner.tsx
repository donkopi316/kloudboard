"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PageLayout, PageNavbar } from "@/components/page-layout";

import { CreateEventDialog } from "@/components/calendar/create-event-dialog";
import { DayDetailsDialog } from "@/components/calendar/day-details-dialog";
import { EventDetailDialog } from "@/components/calendar/event-detail-dialog";
import {
  CalendarProvider,
  useCalendar,
  CalendarEvent,
} from "@/components/calendar/calendar-context";
import { MonthView } from "@/components/calendar/views/month-view";
import { WeekView } from "@/components/calendar/views/week-view";
import { DayView } from "@/components/calendar/views/day-view";
import { isSameDay, parseISO, format, startOfMonth, endOfMonth, subDays, addDays, startOfWeek, endOfWeek, startOfDay, endOfDay } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { useProjectContext } from "@/contexts/project-context";
import { apiFetch } from "@/lib/api-client";

import type { PermissionKey } from "@/lib/permissions/types";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";
import {
  useCalendarData,
  useInvalidateCalendar,
} from "@/hooks/use-calendar-data";

/** Stable fallback so `useEffect` deps do not change identity every render before React Query returns data. */
const EMPTY_CALENDAR_ARRAY: never[] = [];

function CalendarPageContent() {
  const perfStartRef = useRef<number | null>(null);
  const googleSyncDoneRef = useRef(false);
  const {
    currentDate,
    setCurrentDate,
    view,
    filters,
    setEvents,
    events,
  } = useCalendar();

  const { projectId: ctxProjectId } = useProjectContext();
  const currentProjectId = ctxProjectId || null;
  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [eventDetailDialogOpen, setEventDetailDialogOpen] = useState(false);
  const [eventDetailPosition, setEventDetailPosition] = useState<{ x: number; y: number } | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(
    null,
  );
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedEndDate, setSelectedEndDate] = useState<Date | null>(null);

  const [eventToEdit, setEventToEdit] = useState<CalendarEvent | undefined>(
    undefined,
  );
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [checkingGoogleConnection, setCheckingGoogleConnection] =
    useState(true);
  const { toast } = useToast();
  const router = useRouter();
  const { user: authUser } = useAuth();
  const { can, loading: permissionsLoading } = useProjectPermissionsContext();
  const canViewEconomy = can("page_economy") && can("economy_view_overview");
  const canCreateCalendarEvents = can("calendar_create_events");
  const canEditCalendarEvents = can("calendar_edit_events");
  const canDeleteCalendarEvents = can("calendar_delete_events");
  const notifiedStartKeysRef = useRef<Set<string>>(new Set());
  const supabase = createClient();
  const userId = authUser?.id ?? authUser?.user?.id;
  const invalidateCalendar = useInvalidateCalendar();

  const dateRange = useMemo(() => {
    let rangeStart: Date;
    let rangeEnd: Date;
    switch (view) {
      case "week":
        rangeStart = subDays(startOfWeek(currentDate), 7);
        rangeEnd = addDays(endOfWeek(currentDate), 7);
        break;
      case "day":
        rangeStart = subDays(startOfDay(currentDate), 7);
        rangeEnd = addDays(endOfDay(currentDate), 7);
        break;
      case "month":
      default:
        rangeStart = subDays(startOfMonth(currentDate), 7);
        rangeEnd = addDays(endOfMonth(currentDate), 7);
        break;
    }
    return {
      from: rangeStart.toISOString(),
      to: rangeEnd.toISOString(),
    };
  }, [currentDate, view]);

  const { data: calendarData, refetch: refetchCalendar, isLoading: loading } = useCalendarData(
    currentProjectId,
    filters,
    canViewEconomy,
    dateRange,
  );

  const videoEvents = calendarData?.videoEvents ?? EMPTY_CALENDAR_ARRAY;
  const meetings = calendarData?.meetings ?? EMPTY_CALENDAR_ARRAY;
  const calendarEvents = calendarData?.calendarEvents ?? EMPTY_CALENDAR_ARRAY;
  const recurringExpenses = calendarData?.recurringExpenses ?? EMPTY_CALENDAR_ARRAY;
  const subscriptions = calendarData?.subscriptions ?? EMPTY_CALENDAR_ARRAY;

  type DayDetailsEvent = {
    id: string;
    title: string;
    description?: string;
    start_time?: string;
    end_time?: string;
    due_date?: string;
    event_date?: string;
    all_day?: boolean;
    color?: string;
    type: "deadline" | "meeting" | "reminder";
    uniqueKey: string;
    project_id?: string;
    status?: string;
    meet_link?: string;
  };

  // Dev-only performance logging for Calendar page
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || typeof performance === "undefined") {
      return;
    }
    perfStartRef.current = performance.now();
    // eslint-disable-next-line no-console
    console.log("[Perf] CalendarPageContent mount");
  }, []);
  const getEventsForDate = (date: Date): DayDetailsEvent[] => {
    return events
      .filter((event) => {
        const eventDate =
          event.due_date || event.start_time || event.event_date;
        return (
          eventDate &&
          isSameDay(parseISO(eventDate), date) &&
          (event.type === "deadline" ||
            event.type === "meeting" ||
            event.type === "reminder")
        );
      })
      .map((event) => ({
        id: event.id,
        title: event.title,
        description: event.description,
        start_time: event.start_time,
        end_time: event.end_time,
        due_date: event.due_date,
        event_date: event.event_date,
        all_day: event.all_day,
        color: event.color,
        type: event.type as "deadline" | "meeting" | "reminder",
        uniqueKey: event.uniqueKey ?? String(event.id ?? ""),
        project_id: event.project_id,
        status: event.status,
        meet_link: event.meet_link,
      }));
  };

  const checkGoogleConnection = useCallback(async () => {
    if (!userId) {
      setCheckingGoogleConnection(false);
      return;
    }
    try {
      if (!supabase) {
        console.warn("Supabase client not initialized");
        setCheckingGoogleConnection(false);
        return;
      }

      const { data, error } = await supabase
        .from("users")
        .select("google_refresh_token")
        .eq("id", userId)
        .single();

      if (error) {
        console.warn("Error checking Google connection:", error.message);
      } else {
        setIsGoogleConnected(!!data?.google_refresh_token);
      }
    } catch (error) {
      console.error("Error checking Google connection:", error);
    } finally {
      setCheckingGoogleConnection(false);
    }
  }, [userId, supabase]);

  // Log time until initial calendar data is ready (dev only)
  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || typeof performance === "undefined") {
      return;
    }
    if (!loading && !permissionsLoading && perfStartRef.current != null) {
      const durationMs = performance.now() - perfStartRef.current;
      // eslint-disable-next-line no-console
      console.log(
        "[Perf] CalendarPageContent first data ready:",
        `${Math.round(durationMs)}ms`,
      );
      perfStartRef.current = null;
    }
  }, [loading, permissionsLoading]);

  useEffect(() => {
    if (userId) {
      checkGoogleConnection();
    } else {
      setCheckingGoogleConnection(false);
    }
  }, [userId, checkGoogleConnection]);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("google_connected") === "true") {
      toast({
        title: "Connected!",
        description: "Google Calendar has been successfully connected",
      });
      window.history.replaceState({}, "", "/calendar");
    } else if (urlParams.get("error")) {
      const error = urlParams.get("error");
      toast({
        title: "Connection Failed",
        description:
          error === "no_code"
            ? "Authorization code missing"
            : error === "invalid_state"
              ? "Invalid state parameter"
              : error === "oauth_failed"
                ? "OAuth authorization failed"
                : "Failed to connect Google Calendar",
        variant: "destructive",
      });
      window.history.replaceState({}, "", "/calendar");
    }
  }, [toast]);

  // Notify when an event or meeting start time matches current local time
  useEffect(() => {
    const checkStartTimeMatch = () => {
      const now = new Date();
      const nowKey = format(now, "yyyy-MM-dd-HH-mm");

      for (const event of events) {
        let startIso: string | undefined;
        if (event.type === "meeting" && event.start_time) {
          startIso = event.start_time;
        } else if (event.type === "reminder" && (event.event_date || event.start_time)) {
          startIso = event.event_date || event.start_time;
        }
        if (!startIso) continue;

        const startDate = parseISO(startIso);
        if (Number.isNaN(startDate.getTime())) continue;

        const startKey = format(startDate, "yyyy-MM-dd-HH-mm");
        if (startKey !== nowKey) continue;

        const notifyKey = `${event.uniqueKey ?? event.id}-${startKey}`;
        if (notifiedStartKeysRef.current.has(notifyKey)) continue;

        notifiedStartKeysRef.current.add(notifyKey);
        const label = event.type === "meeting" ? "Meeting" : "Event";
        const timeStr = format(startDate, "h:mm a");
        toast({
          title: `${label} starting now`,
          description: `${event.title} at ${timeStr}`,
        });
      }

      // Prune old keys so the set doesn't grow forever (keep last ~2 hours)
      const cutoff = format(
        new Date(now.getTime() - 2 * 60 * 60 * 1000),
        "yyyy-MM-dd-HH-mm",
      );
      notifiedStartKeysRef.current.forEach((key) => {
        const parts = key.split("-");
        const datePart = parts.length >= 5 ? parts.slice(-5).join("-") : "";
        if (datePart && datePart < cutoff) {
          notifiedStartKeysRef.current.delete(key);
        }
      });
    };

    checkStartTimeMatch();
    const interval = setInterval(checkStartTimeMatch, 15_000);

    const onVisible = () => {
      if (document.visibilityState === "visible") checkStartTimeMatch();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [events, toast]);

  const handleConnectGoogle = async () => {
    try {
      const response = await fetch("/api/social/google/auth", {
        headers: { "X-Frontend-Origin": window.location.origin },
      });
      const { authUrl } = await response.json();
      window.location.href = authUrl;
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to connect Google Calendar",
        variant: "destructive",
      });
    }
  };

  const handleDisconnectGoogle = async () => {
    try {
      const response = await fetch("/api/social/google/disconnect", {
        method: "POST",
      });
      if (response.ok) {
        setIsGoogleConnected(false);
        toast({
          title: "Disconnected",
          description: "Google Calendar has been disconnected",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to disconnect Google Calendar",
        variant: "destructive",
      });
    }
  };

  // projectId is now provided by ProjectContext from the layout

  useEffect(() => {
    googleSyncDoneRef.current = false;
  }, [currentProjectId]);

  // Fire-and-forget Google Calendar sync on first load per project
  useEffect(() => {
    if (!currentProjectId || permissionsLoading || googleSyncDoneRef.current) return;
    googleSyncDoneRef.current = true;
    apiFetch("/api/meetings/sync-from-google", {
      method: "POST",
      credentials: "include",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((syncData) => {
        if (syncData?.removed > 0) {
          invalidateCalendar(currentProjectId);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProjectId, permissionsLoading]);

  useEffect(() => {
    const combinedEvents: any[] = [];

    if (filters.videos) {
      combinedEvents.push(
        ...videoEvents.map((v) => ({
          ...v,
          type: "deadline",
          uniqueKey: `deadline-${v.id}-${v.project_id}`,
        })),
      );
    }

    if (filters.meetings) {
      const meetingEvents = meetings.map((m: any) => {
        const startTime = m.start_time ?? m.scheduled_for ?? m.created_at;
        const endTime = m.end_time ?? m.start_time ?? m.scheduled_for ?? m.created_at ?? startTime;
        return {
          ...m,
          type: "meeting" as const,
          uniqueKey: `meeting-${m.id}`,
          event_date: startTime,
          start_time: startTime,
          end_time: endTime,
        };
      });
      combinedEvents.push(...meetingEvents);
    }

    if (filters.reminders) {
      combinedEvents.push(
        ...calendarEvents.map((e) => ({
          ...e,
          type: "reminder",
          uniqueKey: `reminder-${e.id}`,
          start_time: e.start_time ?? e.event_date,
          event_date: e.event_date,
        })),
      );
    }

    if (filters.expenses) {
      combinedEvents.push(
        ...subscriptions.map((s) => ({
          id: s.id,
          title: s.name,
          event_date: s.date,
          type: "subscription",
          uniqueKey: `subscription-${s.id}`,
          amount: s.amount,
          recurring_interval: s.recurring_interval,
        })),
      );
      combinedEvents.push(...recurringExpenses);
    }

    setEvents(combinedEvents);
  }, [
    videoEvents,
    meetings,
    calendarEvents,
    subscriptions,
    recurringExpenses,
    filters,
    setEvents,
  ]);

  const refetchAll = useCallback(() => {
    if (currentProjectId) {
      invalidateCalendar(currentProjectId);
    } else {
      refetchCalendar();
    }
  }, [currentProjectId, invalidateCalendar, refetchCalendar]);

  const handleEventCreated = async () => {
    setDetailsDialogOpen(false);
    setEventToEdit(undefined);
    refetchAll();
  };

  const handleDayClick = (date: Date) => {
    setSelectedDate(date);
    setCurrentDate(date);
    setSelectedEndDate(null);
    setEventToEdit(undefined);
    if (canCreateCalendarEvents) {
      setEventDialogOpen(true);
    } else {
      setDetailsDialogOpen(true);
    }
  };

  const handleEventClick = (event: any, pos?: { x: number; y: number }) => {
    setEventDetailPosition(pos || null);
    setSelectedEvent(event);
    setEventDetailDialogOpen(true);
  };

  const handleTimeSlotClick = (date: Date) => {
    setSelectedDate(date);
    setSelectedEndDate(null);
    setEventToEdit(undefined);
    if (canCreateCalendarEvents) {
      setEventDialogOpen(true);
    } else {
      setDetailsDialogOpen(true);
    }
  };

  const handleRangeSelect = (start: Date, end: Date) => {
    setSelectedDate(start);
    setSelectedEndDate(end);
    setEventToEdit(undefined);
    if (canCreateCalendarEvents) {
      setEventDialogOpen(true);
    } else {
      setSelectedEndDate(null);
      setDetailsDialogOpen(true);
    }
  };

  const handleEditEvent = (event: any) => {
    setEventToEdit(event);
    setEventDialogOpen(true);
  };

  const handleDeleteEvent = async (eventId: string) => {
    refetchAll();
  };

  const handleDeleteSelectedEvent = async () => {
    if (!selectedEvent) return;

    if (selectedEvent.type === "meeting") {
      const meetingId = selectedEvent.id;
      if (!meetingId) return;
      try {
        const response = await apiFetch(`/api/meetings/${meetingId}`, {
          method: "DELETE",
          credentials: "include",
        });
        if (response.ok) {
          refetchAll();
          setEventDetailDialogOpen(false);
          setSelectedEvent(null);
          toast({
            title: "Meeting deleted",
            description: "The meeting has been removed from your calendar.",
          });
        } else {
          toast({
            title: "Error",
            description: "Failed to delete meeting.",
            variant: "destructive",
          });
        }
      } catch (error) {
        console.error("Error deleting meeting:", error);
        toast({
          title: "Error",
          description: "Failed to delete meeting.",
          variant: "destructive",
        });
      }
      return;
    }

    if (selectedEvent.type !== "reminder") {
      toast({
        title: "Cannot delete",
        description: "Only calendar events and meetings can be deleted from here.",
        variant: "destructive",
      });
      return;
    }

    try {
      const eventId =
        selectedEvent.id || selectedEvent.uniqueKey?.replace("reminder-", "");
      let baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http:";
      baseUrl = baseUrl.replace(/\/api\/?$/, "");
      const supabase = createClient();

      let token: string | undefined;
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        token = session?.access_token;
      } catch (authError) {
        console.warn("Auth session error in handleDeleteSelectedEvent:", authError);
      }

      const response = await fetch(`${baseUrl}/api/events/${eventId}`, {
        method: "DELETE",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "Content-Type": "application/json",
        },
      });

      if (response.ok) {
        refetchAll();
        setEventDetailDialogOpen(false);
        setSelectedEvent(null);
        toast({
          title: "Event deleted",
          description: "The event has been removed from your calendar.",
        });
      } else {
        toast({
          title: "Error",
          description: "Failed to delete event.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error deleting event:", error);
      toast({
        title: "Error",
        description: "Failed to delete event.",
        variant: "destructive",
      });
    }
  };

  const handleEditSelectedEvent = () => {
    if (!selectedEvent) return;
    setEventToEdit(selectedEvent);
    setEventDetailDialogOpen(false);
    setEventDialogOpen(true);
  };

  const noCalendarAccess = Boolean(
    currentProjectId && !permissionsLoading && !can("page_calendar"),
  );

  useEffect(() => {
    if (!noCalendarAccess) return;
    const target = getFirstAccessibleDashboardRoute(
      can as (key: PermissionKey) => boolean,
      currentProjectId,
    );
    if (target) {
      router.replace(target);
    }
  }, [noCalendarAccess, can, currentProjectId, router]);

  if (noCalendarAccess) {
    return null;
  }

  return (
    <PageLayout>
      <PageNavbar title="Calendar" />
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {view === "month" && (
          <MonthView
            onDayClick={handleDayClick}
            onEventClick={handleEventClick}
            onNewEvent={() => setEventDialogOpen(true)}
            showNewEventButton={canCreateCalendarEvents}
          />
        )}
        {view === "week" && (
          <WeekView
            onEventClick={handleEventClick}
            onTimeSlotClick={handleTimeSlotClick}
            onRangeSelect={handleRangeSelect}
            onClearDragState={() => { }}
            onNewEvent={() => setEventDialogOpen(true)}
            showNewEventButton={canCreateCalendarEvents}
          />
        )}
        {view === "day" && (
          <DayView
            onEventClick={handleEventClick}
            onTimeSlotClick={handleTimeSlotClick}
            onRangeSelect={handleRangeSelect}
            onClearDragState={() => { }}
            onNewEvent={() => setEventDialogOpen(true)}
            showNewEventButton={canCreateCalendarEvents}
          />
        )}
      </div>

      <CreateEventDialog
        open={eventDialogOpen}
        onOpenChange={(open) => {
          setEventDialogOpen(open);
          if (!open) {
            setEventToEdit(undefined);
            if (!detailsDialogOpen) {
              setSelectedDate(null);
            }
            setSelectedEndDate(null);
            if ((window as any).__weekViewClearDrag) {
              (window as any).__weekViewClearDrag();
            }
            if ((window as any).__dayViewClearDrag) {
              (window as any).__dayViewClearDrag();
            }
          }
        }}
        selectedDate={selectedDate || undefined}
        selectedEndDate={selectedEndDate || undefined}
        onSuccess={handleEventCreated}
        eventToEdit={eventToEdit}
        projectId={currentProjectId || undefined}
      />

      <DayDetailsDialog
        open={detailsDialogOpen}
        onOpenChange={setDetailsDialogOpen}
        date={selectedDate || currentDate}
        events={selectedDate ? getEventsForDate(selectedDate) : []}
        onAddEvent={() => {
          setDetailsDialogOpen(false);
          setEventToEdit(undefined);
          setEventDialogOpen(true);
        }}
        onEditEvent={handleEditEvent}
        onDeleteEvent={handleDeleteEvent}
        onEventClick={handleEventClick}
        canAddEvent={canCreateCalendarEvents}
        canEditEvents={canEditCalendarEvents}
        canDeleteEvents={canDeleteCalendarEvents}
      />

      <EventDetailDialog
        open={eventDetailDialogOpen}
        onOpenChange={setEventDetailDialogOpen}
        event={selectedEvent}
        position={eventDetailPosition}
        onEdit={handleEditSelectedEvent}
        onDelete={handleDeleteSelectedEvent}
        canEdit={canEditCalendarEvents}
        canDelete={canDeleteCalendarEvents}
      />
    </PageLayout>
  );
}

export default function CalendarPageInner() {
  return (
    <CalendarProvider>
      <CalendarPageContent />
    </CalendarProvider>
  );
}
