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
import { useProjectPermissions } from "@/hooks/use-project-permissions";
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
  const [loading, setLoading] = useState(false);

  const [videoEvents, setVideoEvents] = useState<VideoEvent[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [recurringExpenses, setRecurringExpenses] = useState<CalendarEvent[]>(
    [],
  );

  const [eventToEdit, setEventToEdit] = useState<CalendarEvent | undefined>(
    undefined,
  );
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [checkingGoogleConnection, setCheckingGoogleConnection] =
    useState(true);
  const { toast } = useToast();
  const router = useRouter();
  const user = useAuth();
  const { can } = useProjectPermissions(currentProjectId);
  // Only fetch when Economy is accessible (sidebar) AND user has can_view_economy (backend check)
  const canViewEconomy = can("page_economy") && can("economy_view_overview");
  const canCreateCalendarEvents = can("calendar_create_events");
  const canEditCalendarEvents = can("calendar_edit_events");
  const canDeleteCalendarEvents = can("calendar_delete_events");
  const notifiedStartKeysRef = useRef<Set<string>>(new Set());
  const supabase = createClient();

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
      window.history.replaceState({}, "", "/dashboard/calendar");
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
      window.history.replaceState({}, "", "/dashboard/calendar");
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
    if (!currentProjectId) return;

    if (filters.videos) {
      fetchUpcomingVideos();
    }
    fetchMeetings();
    fetchCalendarEvents();
    if (filters.expenses && canViewEconomy) {
      fetchRecurringExpenses();
    } else if (!canViewEconomy) {
      setRecurringExpenses([]);
    }
  }, [currentProjectId, filters.videos, filters.expenses, canViewEconomy]);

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

  const fetchUpcomingVideos = async () => {
    if (!currentProjectId) return;

    setLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(
        `/api/projects/${currentProjectId}/videos`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
        },
      );
      if (response.ok) {
        const { videos } = await response.json();
        const videosWithDates = videos
          .filter((v: any) => v.due_date)
          .map((v: any) => ({
            id: v.id,
            title: v.title,
            due_date: v.due_date,
            status: v.status,
            project_id: currentProjectId,
          }));
        setVideoEvents(videosWithDates);
      }
    } catch (error) {
      console.error("Error fetching videos:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchMeetings = async () => {
    if (!currentProjectId) return;

    try {
      // Sync from Google first so meetings deleted there are removed here
      try {
        await apiFetch("/api/meetings/sync-from-google", { method: "POST" });
      } catch {
        // Ignore sync errors; still load meetings
      }
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(
        `/api/meetings?projectId=${currentProjectId}`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
        },
      );
      if (response.ok) {
        const { meetings: fetchedMeetings } = await response.json();
        const activeMeetings = (fetchedMeetings || []).filter(
          (meeting: any) => meeting.sync_status !== "deleted",
        );
        setMeetings(activeMeetings);
      }
    } catch (error) {
      console.error("Error fetching meetings:", error);
    }
  };

  const fetchCalendarEvents = async () => {
    if (!currentProjectId) return;

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(
        `/api/events?projectId=${currentProjectId}`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
        },
      );
      if (response.ok) {
        const { events: fetchedEvents } = await response.json();
        setCalendarEvents(fetchedEvents || []);
      }
    } catch (error) {
      console.error("Error fetching calendar events:", error);
    }
  };

  const fetchRecurringExpenses = async () => {
    if (!currentProjectId || !canViewEconomy) return;

    try {
      const expenseEvents: CalendarEvent[] = [];
      const now = new Date();
      now.setHours(0, 0, 0, 0);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;

      const recurringResponse = await fetch(
        `/api/projects/${currentProjectId}/economy/recurring-costs`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
        },
      );
      if (recurringResponse.ok) {
        const { costs } = await recurringResponse.json();

        (costs || []).forEach((cost: any) => {
          if (
            cost.type === "recurring" &&
            cost.frequency &&
            cost.category === "wage"
          ) {
            const startDate = cost.next_payment_date
              ? new Date(cost.next_payment_date)
              : now;
            const dates = generateRecurringDatesFromStart(
              cost.frequency,
              startDate,
              now,
              3,
            );

            dates.forEach((date, index) => {
              expenseEvents.push({
                id: `wage-${cost.id}-${index}`,
                title: `👤 ${cost.member_name || cost.name}`,
                description: `Wage: $${cost.amount} ${cost.frequency}`,
                event_date: date.toISOString(),
                all_day: true,
                type: "expense",
                color: "#f59e0b",
                uniqueKey: `wage-${cost.id}-${date.toISOString()}`,
                amount: cost.amount,
                frequency: cost.frequency,
              });
            });
          }
        });
      }

      const expensesResponse = await fetch(
        `/api/projects/${currentProjectId}/economy/expenses`,
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            "Content-Type": "application/json",
          },
        },
      );
      if (expensesResponse.ok) {
        const { expenses } = await expensesResponse.json();

        (expenses || []).forEach((expense: any) => {
          if (!expense.date) return;

          const expenseStartDate = new Date(
            expense.recurring_start_date || expense.date,
          );
          expenseStartDate.setHours(0, 0, 0, 0);

          if (expense.is_recurring && expense.recurring_interval) {
            const dates = generateRecurringDatesFromStart(
              expense.recurring_interval,
              expenseStartDate,
              now,
              3,
            );

            dates.forEach((date, index) => {
              expenseEvents.push({
                id: `expense-recurring-${expense.id}-${index}`,
                title: `🔄 ${expense.name}`,
                description: `Recurring ${expense.recurring_interval}: $${expense.amount}`,
                event_date: date.toISOString(),
                all_day: true,
                type: "expense",
                color: "#8b5cf6",
                uniqueKey: `expense-recurring-${expense.id}-${date.toISOString()}`,
                amount: expense.amount,
                frequency: expense.recurring_interval,
              });
            });
          } else {
            const expenseDate = new Date(expense.date);
            expenseDate.setHours(0, 0, 0, 0);

            if (expenseDate >= now) {
              expenseEvents.push({
                id: `expense-${expense.id}`,
                title: `💰 ${expense.name}`,
                description: `Expense: $${expense.amount}`,
                event_date: expense.date,
                all_day: true,
                type: "expense",
                color: "#ef4444",
                uniqueKey: `expense-${expense.id}`,
                amount: expense.amount,
              });
            }
          }
        });
      }

      setRecurringExpenses(expenseEvents);
    } catch (error) {
      console.error("Error fetching expenses:", error);
    }
  };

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
    fetchUpcomingVideos();
    fetchMeetings();
    fetchCalendarEvents();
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
      router.push(`/dashboard/board?video=${event.id}`);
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
    setCalendarEvents((prev) =>
      prev.filter((e) => e.id !== eventId.replace("reminder-", "")),
    );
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
          setMeetings((prev) => prev.filter((m) => String(m.id) !== idStr));
          setEvents(
            events.filter((e) => e.uniqueKey !== `meeting-${idStr}`),
          );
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
        setCalendarEvents((prev) => prev.filter((e) => e.id !== eventId));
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
