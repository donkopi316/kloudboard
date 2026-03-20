"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PageLayout, PageNavbar } from "@/components/page-layout";
import { CalendarSkeleton } from "@/components/skeletons/calendar-skeleton";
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
import { isSameDay, parseISO, format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { useProjectPermissionsContext } from "@/hooks/use-project-permissions";
import { useProjectContext } from "@/contexts/project-context";
import { apiFetch } from "@/lib/api-client";
import { PageAccessDenied } from "@/components/page-access-denied";
import type { PermissionKey } from "@/lib/permissions/types";
import { getFirstAccessibleDashboardRoute } from "@/lib/permissions/dashboard-routing";
interface DeadlineEvent {
  id: string;
  title: string;
  due_date: string;
  status: string;
  project_id: string;
}

interface Subscription {
  id: string;
  name: string;
  amount: number;
  date: string;
  recurring_interval: string;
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
  const [loading, setLoading] = useState(false);

  const [deadlineEvents, setDeadlineEvents] = useState<DeadlineEvent[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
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
  const { user: authUser } = useAuth();
  const { can, loading: permissionsLoading } = useProjectPermissionsContext();
  // Only fetch when Economy is accessible (sidebar) AND user has can_view_economy (backend check)
  const canViewEconomy = can("page_economy") && can("economy_view_overview");
  const canCreateCalendarEvents = can("calendar_create_events");
  const canEditCalendarEvents = can("calendar_edit_events");
  const canDeleteCalendarEvents = can("calendar_delete_events");
  /** Keys of event start times we've already shown a "starting now" toast for (so we don't repeat). */
  const notifiedStartKeysRef = useRef<Set<string>>(new Set());
  const supabase = createClient();
  const userId = authUser?.id ?? authUser?.user?.id;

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

  useEffect(() => {
    if (!currentProjectId || permissionsLoading) return;
    fetchCalendarData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProjectId, permissionsLoading, canViewEconomy, filters.videos, filters.expenses]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && currentProjectId && !permissionsLoading) {
        fetchCalendarData({ skipSync: true });
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProjectId, permissionsLoading]);

  useEffect(() => {
    const combinedEvents: any[] = [];

    // Board items with deadlines
    if (filters.videos) {
      combinedEvents.push(
        ...deadlineEvents.map((v) => ({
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

    // Subscriptions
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
    }

    if (filters.expenses) {
      combinedEvents.push(...recurringExpenses);
    }

    setEvents(combinedEvents);
  }, [
    deadlineEvents,
    meetings,
    calendarEvents,
    subscriptions,
    recurringExpenses,
    filters,
    setEvents,
  ]);

  const fetchDeadlines = async () => {
    if (!currentProjectId) return;
    try {
      const response = await apiFetch(
        `/api/projects/${currentProjectId}/videos`,
      );
      if (response.ok) {
        const { videos } = await response.json();
        const itemsWithDates = videos
          .filter((v: any) => v.due_date)
          .map((v: any) => ({
            id: v.id,
            title: v.title,
            due_date: v.due_date,
            status: v.status,
            project_id: currentProjectId,
          }));
        setDeadlineEvents(itemsWithDates);
      }
    } catch (error) {
      console.error("Error fetching deadlines:", error);
      toast({ title: "Failed to load deadlines", variant: "destructive" });
    }
  };

  const fetchMeetings = async () => {
    try {
      const response = await apiFetch(
        `/api/meetings?projectId=${currentProjectId}`,
        { credentials: "include" },
      );
      const text = await response.text();
      let data: { meetings?: unknown[] } = {};
      if (text && text.trim()) {
        try {
          data = JSON.parse(text) as { meetings?: unknown[] };
        } catch {
          console.warn("[Calendar] Meetings API response was not JSON:", text.slice(0, 200));
        }
      }
      const fetchedMeetings = Array.isArray(data.meetings) ? data.meetings : [];
      if (response.ok) {
        const activeMeetings = (fetchedMeetings || []).filter(
          (meeting: any) => meeting.sync_status !== "deleted",
        ) as Meeting[];
        setMeetings(activeMeetings);
      } else {
        setMeetings([]);
      }
    } catch (error) {
      console.error("Error fetching meetings:", error);
      setMeetings([]);
    }
  };

  const fetchCalendarEvents = async () => {
    if (!currentProjectId) return;

    try {
      const response = await apiFetch(
        `/api/events?projectId=${currentProjectId}`,
        { credentials: "include" },
      );
      if (response.ok) {
        const { events: fetchedEvents } = await response.json();
        setCalendarEvents(fetchedEvents || []);
      }
    } catch (error) {
      console.error("Error fetching calendar events:", error);
    }
  };

  const fetchEconomyData = async () => {
    if (!currentProjectId || !canViewEconomy) return;

    try {
      const expenseEvents: CalendarEvent[] = [];
      const now = new Date();
      now.setHours(0, 0, 0, 0);

      const [recurringResponse, expensesResponse] = await Promise.all([
        apiFetch(`/api/projects/${currentProjectId}/economy/recurring-costs`),
        apiFetch(`/api/projects/${currentProjectId}/economy/expenses`),
      ]);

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

      if (expensesResponse.ok) {
        const { expenses } = await expensesResponse.json();
        const expenseList = expenses || [];

        const subscriptionExpenses = expenseList
          .filter((e: any) => e.is_recurring && e.category === "subscription")
          .map((e: any) => ({
            id: e.id,
            name: e.name,
            amount: e.amount,
            date: e.recurring_start_date || e.date,
            recurring_interval: e.recurring_interval,
          }));
        setSubscriptions(subscriptionExpenses);

        if (filters.expenses) {
          expenseList.forEach((expense: any) => {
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
        } else {
          setRecurringExpenses([]);
        }
      } else if (expensesResponse.status === 403) {
        setSubscriptions([]);
        setRecurringExpenses([]);
        return;
      }

      if (filters.expenses) {
        setRecurringExpenses(expenseEvents);
      }
    } catch {
      // Silently ignore; 403 or network errors when user lacks economy permission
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

  const processEconomyResponse = (
    costs: any[],
    expenseList: any[],
  ) => {
    const expenseEvents: CalendarEvent[] = [];
    const now = new Date();
    now.setHours(0, 0, 0, 0);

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

    const subscriptionExpenses = (expenseList || [])
      .filter((e: any) => e.is_recurring && e.category === "subscription")
      .map((e: any) => ({
        id: e.id,
        name: e.name,
        amount: e.amount,
        date: e.recurring_start_date || e.date,
        recurring_interval: e.recurring_interval,
      }));
    setSubscriptions(subscriptionExpenses);

    if (filters.expenses) {
      (expenseList || []).forEach((expense: any) => {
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
      setRecurringExpenses(expenseEvents);
    } else {
      setRecurringExpenses([]);
    }
  };

  const fetchCalendarData = async (opts?: { skipSync?: boolean }) => {
    if (!currentProjectId) return;
    setLoading(true);
    try {
      const includeExpenses = canViewEconomy;
      const params = new URLSearchParams({
        videos: filters.videos ? "1" : "0",
        meetings: "1",
        events: "1",
        expenses: includeExpenses ? "1" : "0",
      });
      const response = await apiFetch(
        `/api/projects/${currentProjectId}/calendar/summary?${params}`,
      );
      if (!response.ok) return;
      const data = await response.json();

      if (filters.videos) {
        const itemsWithDates = (data.videos || [])
          .filter((v: any) => v.due_date)
          .map((v: any) => ({
            id: v.id,
            title: v.title,
            due_date: v.due_date,
            status: v.status,
            project_id: currentProjectId,
          }));
        setDeadlineEvents(itemsWithDates);
      } else {
        setDeadlineEvents([]);
      }

      const activeMeetings = (data.meetings || []).filter(
        (m: any) => m.sync_status !== "deleted",
      );
      setMeetings(activeMeetings);

      setCalendarEvents(data.events || []);

      if (includeExpenses) {
        processEconomyResponse(data.recurringCosts || [], data.expenses || []);
      } else {
        setSubscriptions([]);
        setRecurringExpenses([]);
      }
    } catch (error) {
      console.error("Error fetching calendar data:", error);
    } finally {
      setLoading(false);
    }

    if (!opts?.skipSync && !googleSyncDoneRef.current) {
      googleSyncDoneRef.current = true;
      apiFetch("/api/meetings/sync-from-google", {
        method: "POST",
        credentials: "include",
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((syncData) => {
          if (syncData?.removed > 0) {
            apiFetch(`/api/meetings?projectId=${currentProjectId}`, {
              credentials: "include",
            })
              .then((res) => (res.ok ? res.text() : null))
              .then((text) => {
                if (!text) return;
                try {
                  const d = JSON.parse(text);
                  setMeetings(
                    (d.meetings || []).filter(
                      (m: any) => m.sync_status !== "deleted",
                    ),
                  );
                } catch {}
              })
              .catch(() => {});
          }
        })
        .catch(() => {});
    }
  };

  const handleEventCreated = async () => {
    setDetailsDialogOpen(false);
    setEventToEdit(undefined);
    await fetchCalendarData({ skipSync: true });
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
    // For recurring events, delete affects the entire series. Refetch so all virtual occurrences disappear.
    if (currentProjectId) {
      await fetchCalendarEvents();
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
          // For recurring meetings, delete affects the entire series. Refetch so all virtual occurrences disappear.
          await Promise.all([fetchMeetings(), fetchCalendarEvents()]);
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
        // For recurring events, delete affects the entire series. Refetch so all virtual occurrences disappear.
        await fetchCalendarEvents();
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

export default function CalendarPage() {
  return (
    <CalendarProvider>
      <CalendarPageContent />
    </CalendarProvider>
  );
}
