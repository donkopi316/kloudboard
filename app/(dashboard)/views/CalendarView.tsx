"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect, useCallback, useRef } from "react";

import { apiFetch } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Plus,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PageLayout } from "@/components/page-layout";
import { CalendarSidebar } from "@/components/calendar/calendar-sidebar";
import { CreateEventDialog } from "@/components/calendar/create-event-dialog";
import { DayDetailsDialog } from "@/components/calendar/day-details-dialog";
import { EventDetailDialog } from "@/components/calendar/event-detail-dialog";
import {
  CalendarProvider,
  useCalendar,
} from "@/components/calendar/calendar-context";
import { MonthView } from "@/components/calendar/views/month-view";
import { WeekView } from "@/components/calendar/views/week-view";
import { DayView } from "@/components/calendar/views/day-view";
import { isSameDay, parseISO, format, startOfMinute, isEqual } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { buildBoardVideoUrl } from "@/lib/navigation/board-links";
import {
  useCalendarData,
  useInvalidateCalendar,
  type CalendarDataResult,
} from "@/hooks/use-calendar-data";
interface VideoEvent {
  id: string;
  title: string;
  due_date: string;
  status: string;
  project_id: string;
}

interface Meeting {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  meet_link: string;
}

import { CalendarEvent } from "@/components/calendar/calendar-context";

function CalendarPageContent() {
  const {
    currentDate,
    setCurrentDate,
    view,
    setView,
    filters,
    setEvents,
    events,
    navigatePrevious,
    navigateNext,
    navigateToday,
  } = useCalendar();

  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [eventDetailDialogOpen, setEventDetailDialogOpen] = useState(false);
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
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const { toast } = useToast();
  const router = useRouter();
  const user = useAuth();
  const { can } = useProjectPermissionsContext();
  // Only fetch when Economy is accessible (sidebar) AND user has can_view_economy (backend check)
  const canViewEconomy = can("page_economy") && can("economy_view_overview");
  const canCreateCalendarEvents = can("calendar_create_events");
  const canEditCalendarEvents = can("calendar_edit_events");
  const canDeleteCalendarEvents = can("calendar_delete_events");
  const notifiedStartKeysRef = useRef<Set<string>>(new Set());
  const supabase = createClient();
  const invalidateCalendar = useInvalidateCalendar();

  const { data, refetch: refetchCalendar } = useCalendarData(
    currentProjectId,
    filters,
    canViewEconomy,
  );
  const calendarData: CalendarDataResult | undefined = data;

  const videoEvents = calendarData?.videoEvents ?? [];
  const meetings = calendarData?.meetings ?? [];
  const calendarEvents = calendarData?.calendarEvents ?? [];
  const recurringExpenses = calendarData?.recurringExpenses ?? [];

  /** Event shape for DayDetailsDialog: type must be deadline | meeting | reminder */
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
  const getEventsForDate = (date: Date): DayDetailsEvent[] => {
    return events
      .filter((event) => {
        const eventDate =
          event.due_date || event.start_time || event.event_date;
        return (
          eventDate &&
          isSameDay(parseISO(eventDate), date) &&
          (event.type === "video" ||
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
        type: (event.type === "video" ? "deadline" : event.type) as
          | "deadline"
          | "meeting"
          | "reminder",
        uniqueKey: event.uniqueKey ?? String(event.id ?? ""),
        project_id: event.project_id,
        status: event.status,
        meet_link: event.meet_link,
      }));
  };

  const checkGoogleConnection = useCallback(async () => {
    try {
      const userId = user?.user?.id;
      if (!userId) {
        setCheckingGoogleConnection(false);
        return;
      }
      const { data } = await supabase
        .from("users")
        .select("google_refresh_token")
        .eq("id", userId)
        .single();

      setIsGoogleConnected(!!data?.google_refresh_token);
    } catch (error) {
      console.error("Error checking Google connection:", error);
    } finally {
      setCheckingGoogleConnection(false);
    }
  }, [user, supabase]);

  useEffect(() => {
    if (user?.user?.id) {
      checkGoogleConnection();
    } else {
      setCheckingGoogleConnection(false);
    }
  }, [user, checkGoogleConnection]);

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

  const handleSyncGoogleNow = async () => {
    if (!isGoogleConnected || syncingGoogle) return;
    try {
      setSyncingGoogle(true);
      await apiFetch("/api/meetings/sync-from-google", { method: "POST" });
      if (currentProjectId) {
        invalidateCalendar(currentProjectId);
      } else {
        refetchCalendar();
      }
      toast({
        title: "Synced",
        description: "Google Calendar meetings have been refreshed.",
      });
    } catch (error) {
      console.error("Failed to sync from Google Calendar:", error);
      toast({
        title: "Sync failed",
        description: "Could not sync meetings from Google Calendar.",
        variant: "destructive",
      });
    } finally {
      setSyncingGoogle(false);
    }
  };

  useEffect(() => {
    const savedProjectId = localStorage.getItem("selectedProjectId");
    if (savedProjectId) {
      setCurrentProjectId(savedProjectId);
    }

    const handleProjectChange = (e: CustomEvent) => {
      setCurrentProjectId(e.detail);
    };

    window.addEventListener("projectChange" as any, handleProjectChange);
    return () =>
      window.removeEventListener("projectChange" as any, handleProjectChange);
  }, []);

  useEffect(() => {
    const combinedEvents: any[] = [];

    if (filters.videos) {
      combinedEvents.push(
        ...videoEvents.map((v) => ({
          ...v,
          type: "video",
          uniqueKey: `video-${v.id}-${v.project_id}`,
        })),
      );
    }

    if (filters.meetings) {
      const meetingEvents = meetings.map((m) => ({
        ...m,
        type: "meeting",
        uniqueKey: `meeting-${m.id}`,
      }));
      combinedEvents.push(...meetingEvents);
    }

    if (filters.reminders) {
      combinedEvents.push(
        ...calendarEvents.map((e) => ({
          ...e,
          type: "reminder",
          uniqueKey: `reminder-${e.id}`,
        })),
      );
    }

    if (filters.expenses) {
      combinedEvents.push(...recurringExpenses);
    }

    setEvents(combinedEvents);
  }, [
    videoEvents,
    meetings,
    calendarEvents,
    recurringExpenses,
    filters,
    setEvents,
  ]);

  // Notify when current time matches an event/meeting start time
  useEffect(() => {
    const checkStartTimeMatch = () => {
      const now = new Date();
      const nowMinute = startOfMinute(now);

      for (const event of events) {
        let startIso: string | undefined;
        if (event.type === "meeting" && event.start_time) {
          startIso = event.start_time;
        } else if (event.type === "reminder" && event.event_date) {
          startIso = event.event_date;
        }
        if (!startIso) continue;

        const startDate = parseISO(startIso);
        const startMinute = startOfMinute(startDate);
        if (!isEqual(nowMinute, startMinute)) continue;

        const key = `${event.uniqueKey ?? event.id}-${startIso}`;
        if (notifiedStartKeysRef.current.has(key)) continue;
        notifiedStartKeysRef.current.add(key);

        const label = event.type === "meeting" ? "Meeting" : "Event";
        toast({
          title: `${label} starting now`,
          description: event.title,
        });
      }
    };

    checkStartTimeMatch();
    const interval = setInterval(checkStartTimeMatch, 20000);
    return () => clearInterval(interval);
  }, [events, toast]);

  const generateRecurringDatesFromStart = (
    frequency: string,
    startDate: Date,
    now: Date,
    monthsAhead: number,
  ): Date[] => {
    const dates: Date[] = [];
    const endDate = new Date(now);
    endDate.setMonth(endDate.getMonth() + monthsAhead);

    let current = new Date(startDate);
    current.setHours(0, 0, 0, 0);

    while (current < now) {
      switch (frequency) {
        case "daily":
          current.setDate(current.getDate() + 1);
          break;
        case "weekly":
          current.setDate(current.getDate() + 7);
          break;
        case "biweekly":
          current.setDate(current.getDate() + 14);
          break;
        case "monthly":
          current.setMonth(current.getMonth() + 1);
          break;
        case "yearly":
          current.setFullYear(current.getFullYear() + 1);
          break;
        default:
          current.setMonth(current.getMonth() + 1);
      }
    }

    while (current <= endDate) {
      dates.push(new Date(current));

      switch (frequency) {
        case "daily":
          current.setDate(current.getDate() + 1);
          break;
        case "weekly":
          current.setDate(current.getDate() + 7);
          break;
        case "biweekly":
          current.setDate(current.getDate() + 14);
          break;
        case "monthly":
          current.setMonth(current.getMonth() + 1);
          break;
        case "yearly":
          current.setFullYear(current.getFullYear() + 1);
          break;
        default:
          current.setMonth(current.getMonth() + 1);
      }
    }

    return dates;
  };

  const handleEventCreated = () => {
    if (currentProjectId) {
      invalidateCalendar(currentProjectId);
    } else {
      refetchCalendar();
    }
    setDetailsDialogOpen(false);
    setEventToEdit(undefined);
  };

  const handleDayClick = (date: Date) => {
    setSelectedDate(date);
    setCurrentDate(date);

    if (view === "month") {
      setDetailsDialogOpen(true);
    }
  };

  const handleEventClick = (event: any) => {
    if (event.type === "video") {
      router.push(buildBoardVideoUrl(event.id));
      return;
    }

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
    const cleanId = eventId.replace("reminder-", "");
    setEvents((prev: CalendarEvent[]) =>
      prev.filter(
        (e: CalendarEvent) => e.id !== cleanId && e.uniqueKey !== eventId,
      ),
    );
    if (currentProjectId) {
      invalidateCalendar(currentProjectId);
    } else {
      refetchCalendar();
    }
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
          const idStr = String(meetingId);
          setEvents(
            events.filter((e) => e.uniqueKey !== `meeting-${idStr}`),
          );
          if (currentProjectId) {
            invalidateCalendar(currentProjectId);
          } else {
            refetchCalendar();
          }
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
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await apiFetch(`/api/events/${eventId}`, {
        method: "DELETE",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "Content-Type": "application/json",
        },
      });

      if (response.ok) {
        setEvents((prev: CalendarEvent[]) =>
          prev.filter(
            (e: CalendarEvent) =>
              e.id !== eventId &&
              e.uniqueKey !== `reminder-${eventId}`,
          ),
        );
        if (currentProjectId) {
          invalidateCalendar(currentProjectId);
        } else {
          refetchCalendar();
        }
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

  return (
    <PageLayout>
      <div className="flex flex-col h-full bg-[#FAFAFA]">
        <div className="shrink-0 px-6 py-3 flex items-center justify-between border-b border-gray-200 bg-white">
          <h1 className="text-2xl font-semibold text-gray-900">Calendar</h1>

          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-gray-700">
              {format(currentDate, "MMMM yyyy")}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={navigatePrevious}
                className="h-7 w-7 rounded hover:bg-gray-100"
              >
                <ChevronLeft className="h-4 w-4 text-gray-500" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={navigateNext}
                className="h-7 w-7 rounded hover:bg-gray-100"
              >
                <ChevronRight className="h-4 w-4 text-gray-500" />
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button
              onClick={() => setEventDialogOpen(true)}
              size="sm"
              className="h-8 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-[5px]"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              New Event
            </Button>

            {!checkingGoogleConnection && isGoogleConnected && (
              <Button
                variant="ghost"
                size="icon"
                onClick={handleDisconnectGoogle}
                className="h-8 w-8 rounded hover:bg-gray-100"
                title="Google Calendar synced"
              >
                <CheckCircle2 className="h-4 w-4 text-blue-600" />
              </Button>
            )}

            {!checkingGoogleConnection && isGoogleConnected && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleSyncGoogleNow}
                disabled={syncingGoogle}
                className="h-8 px-2 text-xs"
              >
                <RefreshCw className="h-3 w-3 mr-1" />
                {syncingGoogle ? "Syncing..." : "Sync"}
              </Button>
            )}

            <div className="flex items-center border border-gray-200 rounded-[5px] bg-white">
              <Select value={view} onValueChange={(v: any) => setView(v)}>
                <SelectTrigger className="w-20 h-8 text-sm border-0 focus:ring-0">
                  <SelectValue placeholder="View" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="month">Month</SelectItem>
                  <SelectItem value="week">Week</SelectItem>
                  <SelectItem value="day">Day</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex items-center border-l border-gray-200">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={navigatePrevious}
                  className="h-8 w-6 rounded-none hover:bg-gray-100"
                >
                  <ChevronLeft className="h-3.5 w-3.5 text-gray-500" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={navigateNext}
                  className="h-8 w-6 rounded-none hover:bg-gray-100"
                >
                  <ChevronRight className="h-3.5 w-3.5 text-gray-500" />
                </Button>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={navigateToday}
              className="h-8 px-3 text-sm text-gray-600 hover:text-gray-900 border-gray-200 rounded-[5px]!"
            >
              Today
            </Button>
          </div>
        </div>

        <div className="flex-1 flex min-h-0 p-4">
          <div className="w-full h-full flex rounded-xl overflow-hidden border border-gray-200 bg-white">
            <CalendarSidebar onNewEvent={() => setEventDialogOpen(true)} />

            <div className="flex-1 flex flex-col bg-white min-h-0 overflow-y-auto visible-scrollbar">
              {view === "month" && (
                <MonthView
                  onDayClick={handleDayClick}
                  onNewEvent={() => setEventDialogOpen(true)}
                />
              )}
              {view === "week" && (
                <WeekView
                  onEventClick={handleEventClick}
                  onTimeSlotClick={handleTimeSlotClick}
                  onRangeSelect={handleRangeSelect}
                  onClearDragState={() => { }}
                  onNewEvent={() => setEventDialogOpen(true)}
                />
              )}
              {view === "day" && (
                <DayView
                  onEventClick={handleEventClick}
                  onTimeSlotClick={handleTimeSlotClick}
                  onRangeSelect={handleRangeSelect}
                  onClearDragState={() => { }}
                  onNewEvent={() => setEventDialogOpen(true)}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <CreateEventDialog
        open={eventDialogOpen}
        onOpenChange={(open) => {
          setEventDialogOpen(open);
          if (!open) {
            setEventToEdit(undefined);
            setSelectedDate(null);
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
        canAddEvent={canCreateCalendarEvents}
        canEditEvents={canEditCalendarEvents}
        canDeleteEvents={canDeleteCalendarEvents}
      />

      <EventDetailDialog
        open={eventDetailDialogOpen}
        onOpenChange={setEventDetailDialogOpen}
        event={selectedEvent}
        onEdit={handleEditSelectedEvent}
        onDelete={handleDeleteSelectedEvent}
        canEdit={canEditCalendarEvents}
        canDelete={canDeleteCalendarEvents}
      />
    </PageLayout>
  );
}

export default function CalendarPage() {
  return (
    <CalendarProvider>
      <CalendarPageContent />
    </CalendarProvider>
  );
}
