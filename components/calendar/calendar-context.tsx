"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { addMonths, subMonths, addWeeks, subWeeks, addDays, subDays, startOfDay } from "date-fns";

export type CalendarView = 'month' | 'week' | 'day';

export interface CalendarEvent {
    id: string;
    title: string;
    description?: string;
    start_time?: string;
    end_time?: string;
    due_date?: string;
    event_date?: string;
    all_day?: boolean;
    color?: string;
    type: 'deadline' | 'meeting' | 'reminder' | 'expense' | 'subscription' | 'video';
    uniqueKey?: string;
    project_id?: string;
    status?: string;
    meet_link?: string;
    amount?: number;
    frequency?: string;

    // Recurrence metadata for recurring events/meetings.
    // For virtual occurrences returned by the backend, `id` may be a virtual id (e.g. `${seriesId}__v2`).
    is_recurring?: boolean;
    recurrence_rule?: {
      frequency?: string;
      interval?: number;
      endType?: string;
      endDate?: string;
      occurrenceCount?: number;
      [key: string]: any;
    } | null;
}

interface CalendarFilters {
    videos: boolean;
    meetings: boolean;
    reminders: boolean;
    expenses: boolean;
    subscriptions: boolean;
}

interface CalendarContextType {
    currentDate: Date;
    setCurrentDate: (date: Date) => void;
    view: CalendarView;
    setView: (view: CalendarView) => void;
    filters: CalendarFilters;
    setFilters: React.Dispatch<React.SetStateAction<CalendarFilters>>;
    events: CalendarEvent[];
    setEvents: React.Dispatch<React.SetStateAction<CalendarEvent[]>>;
    navigatePrevious: () => void;
    navigateNext: () => void;
    navigateToday: () => void;
}

const CalendarContext = createContext<CalendarContextType | undefined>(undefined);

export function CalendarProvider({ children }: { children: React.ReactNode }) {
    const [currentDate, setCurrentDate] = useState(new Date());
    const [view, setViewState] = useState<'month' | 'week' | 'day'>('month');
    const [events, setEvents] = useState<CalendarEvent[]>([]);

    useEffect(() => {
        const savedView = localStorage.getItem('calendarView');
        if (savedView === 'month' || savedView === 'week' || savedView === 'day') {
            setViewState(savedView);
        }
    }, []);
    const [filters, setFilters] = useState<CalendarFilters>({
        videos: true,
        meetings: true,
        reminders: true,
        // Expenses are off by default to avoid loading
        // heavy economy data unless the user explicitly enables it.
        expenses: false,
        subscriptions: true,
    });

    const setView = (newView: 'month' | 'week' | 'day') => {
        setViewState(newView);
        if (typeof window !== 'undefined') {
            localStorage.setItem('calendarView', newView);
        }
    };

    const navigatePrevious = () => {
        switch (view) {
            case 'month':
                setCurrentDate(prev => subMonths(prev, 1));
                break;
            case 'week':
                setCurrentDate(prev => subWeeks(prev, 1));
                break;
            case 'day':
                setCurrentDate(prev => subDays(prev, 1));
                break;
        }
    };

    const navigateNext = () => {
        switch (view) {
            case 'month':
                setCurrentDate(prev => addMonths(prev, 1));
                break;
            case 'week':
                setCurrentDate(prev => addWeeks(prev, 1));
                break;
            case 'day':
                setCurrentDate(prev => addDays(prev, 1));
                break;
        }
    };

    const navigateToday = () => {
        setCurrentDate(new Date());
    };

    return (
        <CalendarContext.Provider
            value={{
                currentDate,
                setCurrentDate,
                view,
                setView,
                filters,
                setFilters,
                events,
                setEvents,
                navigatePrevious,
                navigateNext,
                navigateToday,
            }}
        >
            {children}
        </CalendarContext.Provider>
    );
}

export function useCalendar() {
    const context = useContext(CalendarContext);
    if (context === undefined) {
        throw new Error("useCalendar must be used within a CalendarProvider");
    }
    return context;
}
