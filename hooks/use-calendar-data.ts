"use client";

import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import type { CalendarEvent } from "@/components/calendar/calendar-context";

export const CALENDAR_QUERY_KEY = "calendar";

export interface VideoEvent {
  id: string;
  title: string;
  due_date: string;
  status: string;
  project_id: string;
}

export interface Meeting {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  meet_link: string;
  sync_status?: string;
}

interface CalendarFilters {
  videos: boolean;
  meetings: boolean;
  reminders: boolean;
  expenses: boolean;
  subscriptions: boolean;
}

export interface Subscription {
  id: string;
  name: string;
  amount: number;
  date: string;
  recurring_interval: string;
}

export interface CalendarDataResult {
  videoEvents: VideoEvent[];
  meetings: Meeting[];
  calendarEvents: CalendarEvent[];
  recurringExpenses: CalendarEvent[];
  subscriptions: Subscription[];
}

function generateRecurringDatesFromStart(
  frequency: string,
  startDate: Date,
  now: Date,
  monthsAhead: number
): Date[] {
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
}

async function fetchCalendarData(
  projectId: string | null | undefined,
  filters: CalendarFilters,
  canViewEconomy: boolean,
  dateRange?: { from: string; to: string },
): Promise<CalendarDataResult> {
  if (!projectId) {
    return {
      videoEvents: [],
      meetings: [],
      calendarEvents: [],
      recurringExpenses: [],
      subscriptions: [],
    };
  }

  const params = new URLSearchParams();
  params.set("videos", filters.videos ? "1" : "0");
  params.set("meetings", filters.meetings ? "1" : "0");
  params.set("events", filters.reminders ? "1" : "0");
  params.set("expenses", filters.expenses && canViewEconomy ? "1" : "0");
  if (dateRange) {
    params.set("from", dateRange.from);
    params.set("to", dateRange.to);
  }

  try {
    const response = await apiFetch(
      `/api/projects/${projectId}/calendar/summary?${params.toString()}`
    );

    if (!response.ok) {
      console.error(
        "[Calendar] summary endpoint error:",
        response.status,
        response.statusText
      );
      return {
        videoEvents: [],
        meetings: [],
        calendarEvents: [],
        recurringExpenses: [],
        subscriptions: [],
      };
    }

    const data = await response.json();
    const rawVideos = (data?.videos || []) as any[];
    const rawMeetings = (data?.meetings || []) as any[];
    const rawEvents = (data?.events || []) as any[];
    const rawCosts = (data?.recurringCosts || []) as any[];
    const rawExpenses = (data?.expenses || []) as any[];

    const videoEvents: VideoEvent[] = rawVideos
      .filter((v: any) => v.due_date)
      .map(
        (v: any): VideoEvent => ({
          id: v.id,
          title: v.title,
          due_date: v.due_date,
          status: v.status,
          project_id: projectId,
        })
      );

    const meetings: Meeting[] = rawMeetings.filter(
      (m: any) => m.sync_status !== "deleted"
    );

    const calendarEvents: CalendarEvent[] = rawEvents || [];

    const subscriptions: Subscription[] = (rawExpenses || [])
      .filter((e: any) => e.is_recurring && e.category === "subscription")
      .map((e: any) => ({
        id: e.id,
        name: e.name,
        amount: e.amount,
        date: e.recurring_start_date || e.date,
        recurring_interval: e.recurring_interval,
      }));

    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const expenseEvents: CalendarEvent[] = [];

    rawCosts.forEach((cost: any) => {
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
          3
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

    rawExpenses.forEach((expense: any) => {
      if (!expense.date) return;

      const expenseStartDate = new Date(
        expense.recurring_start_date || expense.date
      );
      expenseStartDate.setHours(0, 0, 0, 0);

      if (expense.is_recurring && expense.recurring_interval) {
        const dates = generateRecurringDatesFromStart(
          expense.recurring_interval,
          expenseStartDate,
          now,
          3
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

    return {
      videoEvents,
      meetings,
      calendarEvents,
      recurringExpenses: expenseEvents,
      subscriptions,
    };
  } catch (error) {
    console.error("[Calendar] Error fetching summary:", error);
    return {
      videoEvents: [],
      meetings: [],
      calendarEvents: [],
      recurringExpenses: [],
      subscriptions: [],
    };
  }
}

export function useCalendarData(
  projectId: string | null,
  filters: CalendarFilters,
  canViewEconomy: boolean,
  dateRange?: { from: string; to: string },
): UseQueryResult<CalendarDataResult, Error> {
  return useQuery({
    queryKey: [CALENDAR_QUERY_KEY, projectId, filters, canViewEconomy, dateRange?.from, dateRange?.to],
    queryFn: (): Promise<CalendarDataResult> =>
      fetchCalendarData(projectId, filters, canViewEconomy, dateRange),
    enabled: Boolean(projectId),
    staleTime: 60 * 1000,
  }) as UseQueryResult<CalendarDataResult, Error>;
}

export function useInvalidateCalendar() {
  const queryClient = useQueryClient();

  return (projectId: string | null) => {
    queryClient.invalidateQueries({
      queryKey: [CALENDAR_QUERY_KEY, projectId],
    });
  };
}

