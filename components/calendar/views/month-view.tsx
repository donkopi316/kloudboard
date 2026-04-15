"use client";

import { startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, isToday, format, parseISO, startOfWeek, endOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight, Plus, SlidersHorizontal, Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { ClientOnly } from "@/components/ui/client-only";
import { useCalendar } from "../calendar-context";

interface MonthViewProps {
    onDayClick?: (date: Date) => void;
    onEventClick?: (event: any, position?: { x: number; y: number }) => void;
    onNewEvent: () => void;
    showNewEventButton?: boolean;
}

// Event colors matching shadcn UI Kit style
const eventColors: Record<string, { bg: string; text: string; border: string; dot: string }> = {
    deadline: { bg: "bg-blue-50", text: "text-blue-700", border: "border-l-blue-400", dot: "bg-blue-400" },
    meeting: { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-l-emerald-400", dot: "bg-emerald-400" },
    reminder: { bg: "bg-amber-50", text: "text-amber-700", border: "border-l-amber-400", dot: "bg-amber-400" },
    expense: { bg: "bg-violet-50", text: "text-violet-700", border: "border-l-violet-400", dot: "bg-violet-400" },
    subscription: { bg: "bg-pink-50", text: "text-pink-700", border: "border-l-pink-400", dot: "bg-pink-400" },
};

export function MonthView({ onDayClick, onEventClick, onNewEvent, showNewEventButton = true }: MonthViewProps) {
    const { currentDate, events, view, setView, filters, setFilters, navigatePrevious, navigateNext, navigateToday } = useCalendar();

    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);

    // Get calendar grid start (Sunday of the week containing month start)
    const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    // Get calendar grid end (Saturday of the week containing month end)
    const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

    const calendarDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

    const getEventsForDate = (date: Date) => {
        return events.filter(event => {
            // Filter by type based on filter state
            if (event.type === 'deadline' && !filters.videos) return false;
            if (event.type === 'subscription' && !filters.subscriptions) return false;

            const eventDate = event.due_date || event.start_time || event.event_date;
            return eventDate && isSameDay(parseISO(eventDate), date);
        });
    };

    // Calculate number of weeks
    const numWeeks = Math.ceil(calendarDays.length / 7);

    return (
        <div className="flex-1 flex flex-col h-full bg-white overflow-hidden">
            {/* Header with navigation */}
            <div className="shrink-0 px-3 md:px-5 py-3 md:py-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7EB]">
                {/* Left side: Today, nav, title */}
                <div className="flex items-center gap-1.5 md:gap-3 min-w-0">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={navigateToday}
                        className="h-8 md:h-9 px-2.5 md:px-4 text-xs md:text-sm font-medium border-[#E4E7EB] shrink-0"
                    >
                        Today
                    </Button>
                    <div className="flex items-center shrink-0">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={navigatePrevious}
                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={navigateNext}
                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                    <h2 className="text-base md:text-xl font-semibold text-foreground whitespace-nowrap truncate">
                        {format(currentDate, "MMM yyyy")}
                    </h2>
                </div>

                {/* Right side: Filter, View selector, New event */}
                <div className="flex items-center gap-1.5 md:gap-3 shrink-0">
                    {/* Filter dropdown */}
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="outline" size="sm" className="h-8 md:h-9 gap-2 border-[#E4E7EB] px-2 md:px-3">
                                <SlidersHorizontal className="h-4 w-4" />
                                <span className="hidden md:inline">Filter</span>
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-48 p-1" align="end">
                            <button
                                onClick={() => setFilters(prev => ({ ...prev, reminders: !prev.reminders }))}
                                className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-md hover:bg-gray-100 transition-colors"
                            >
                                <span>Events</span>
                                {filters.reminders && <Check className="h-4 w-4 text-gray-600" />}
                            </button>
                            <button
                                onClick={() => setFilters(prev => ({ ...prev, meetings: !prev.meetings }))}
                                className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-md hover:bg-gray-100 transition-colors"
                            >
                                <span>Meetings</span>
                                {filters.meetings && <Check className="h-4 w-4 text-gray-600" />}
                            </button>
                            <div className="h-px bg-gray-100 my-1" />
                            <button
                                onClick={() => setFilters(prev => ({ ...prev, videos: !prev.videos }))}
                                className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-md hover:bg-gray-100 transition-colors"
                            >
                                <span>Deadlines</span>
                                {filters.videos && <Check className="h-4 w-4 text-gray-600" />}
                            </button>
                            <button
                                onClick={() => setFilters(prev => ({ ...prev, subscriptions: !prev.subscriptions }))}
                                className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-md hover:bg-gray-100 transition-colors"
                            >
                                <span>Subscriptions</span>
                                {filters.subscriptions && <Check className="h-4 w-4 text-gray-600" />}
                            </button>
                            <button
                                onClick={() => setFilters(prev => ({ ...prev, expenses: !prev.expenses }))}
                                className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-md hover:bg-gray-100 transition-colors"
                            >
                                <span>Expenses</span>
                                {filters.expenses && <Check className="h-4 w-4 text-gray-600" />}
                            </button>
                        </PopoverContent>
                    </Popover>

                    <ClientOnly
                        fallback={
                            <div className="w-[100px] h-9 rounded-lg border border-[#E4E7EB] bg-white flex items-center justify-between px-3.5 py-2 text-sm" aria-hidden>
                                View
                            </div>
                        }
                    >
                        <Select value={view} onValueChange={(v: any) => setView(v)}>
                            <SelectTrigger className="w-[84px] md:w-[100px] h-8 md:h-9 border-[#E4E7EB] text-xs md:text-sm">
                                <SelectValue placeholder="View" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="month">Month</SelectItem>
                                <SelectItem value="week">Week</SelectItem>
                                <SelectItem value="day">Day</SelectItem>
                            </SelectContent>
                        </Select>
                    </ClientOnly>

                    {showNewEventButton && (
                        <Button
                            onClick={onNewEvent}
                            className="h-8 md:h-9 gap-1.5 md:gap-2 bg-gray-900 text-white hover:bg-gray-800 px-2.5 md:px-4"
                        >
                            <Plus className="h-4 w-4" />
                            <span className="hidden sm:inline">New event</span>
                        </Button>
                    )}
                </div>
            </div>

            {/* Day headers */}
            <div className="grid grid-cols-7 shrink-0">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                    <div
                        key={day}
                        className="px-3 py-3 text-sm font-medium text-muted-foreground text-center border-b border-[#E4E7EB]"
                    >
                        {day}
                    </div>
                ))}
            </div>

            {/* Calendar grid */}
            <div
                className="flex-1 grid grid-cols-7"
                style={{
                    gridTemplateRows: `repeat(${numWeeks}, minmax(0, 1fr))`,
                }}
            >
                {calendarDays.map((day, index) => {
                    const dayEvents = getEventsForDate(day);
                    const isCurrentMonth = isSameMonth(day, currentDate);
                    const isTodayDate = isToday(day);
                    const isLastRow = index >= calendarDays.length - 7;
                    const isLastColumn = (index + 1) % 7 === 0;

                    const allDayEvents = dayEvents.filter(e => e.all_day);
                    const timedEvents = dayEvents.filter(e => !e.all_day);
                    const sortedEvents = [...allDayEvents, ...timedEvents];

                    return (
                        <div
                            key={day.toISOString()}
                            onClick={() => onDayClick?.(day)}
                            className={`
                                flex flex-col p-2 text-left overflow-hidden cursor-pointer
                                hover:bg-gray-50/80 transition-colors
                                ${!isLastRow ? "border-b border-[#E4E7EB]" : ""}
                                ${!isLastColumn ? "border-r border-[#E4E7EB]" : ""}
                                ${!isCurrentMonth ? "bg-gray-50/50" : "bg-white"}
                            `}
                        >
                            {/* Date number */}
                            <div className="flex items-center justify-start mb-1.5 shrink-0">
                                <span
                                    className={`
                                        text-sm w-7 h-7 flex items-center justify-center rounded-full
                                        ${isTodayDate
                                            ? "bg-gray-900 text-white font-medium"
                                            : isCurrentMonth
                                                ? "text-gray-900"
                                                : "text-gray-400"
                                        }
                                    `}
                                >
                                    {format(day, "d")}
                                </span>
                            </div>

                            {/* Events */}
                            <div className="flex-1 space-y-1 overflow-hidden min-h-0">
                                {sortedEvents.slice(0, 3).map((event) => {
                                    const colorClass = eventColors[event.type || "reminder"] || eventColors.reminder;
                                    const isAllDay = !!event.all_day;

                                    const handleClick = (e: React.MouseEvent) => {
                                        e.stopPropagation();
                                        if (onEventClick) {
                                            onEventClick(event, { x: e.clientX, y: e.clientY });
                                        }
                                    };

                                    // All-day events: banner style (no border-left, full bg)
                                    if (isAllDay) {
                                        if (event.color) {
                                            return (
                                                <div
                                                    key={event.uniqueKey || event.id}
                                                    className="text-xs px-2 py-1 rounded truncate font-medium cursor-pointer hover:opacity-80 transition-opacity"
                                                    style={{
                                                        backgroundColor: event.color + "30",
                                                        color: event.color,
                                                    }}
                                                    title={event.title}
                                                    onClick={handleClick}
                                                >
                                                    {event.title}
                                                </div>
                                            );
                                        }
                                        return (
                                            <div
                                                key={event.uniqueKey || event.id}
                                                className={`text-xs px-2 py-1 rounded truncate font-medium cursor-pointer hover:opacity-80 transition-opacity ${colorClass.bg} ${colorClass.text}`}
                                                title={event.title}
                                                onClick={handleClick}
                                            >
                                                {event.title}
                                            </div>
                                        );
                                    }

                                    // Timed events: dot + time + title
                                    const timeLabel = event.start_time
                                        ? format(parseISO(event.start_time), "ha").toLowerCase()
                                        : null;

                                    if (event.color) {
                                        return (
                                            <div
                                                key={event.uniqueKey || event.id}
                                                className="text-xs truncate font-medium cursor-pointer hover:bg-gray-100 rounded px-1 py-0.5 flex items-center gap-1 transition-colors"
                                                title={event.title}
                                                onClick={handleClick}
                                            >
                                                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: event.color }} />
                                                {timeLabel && <span className="opacity-70">{timeLabel}</span>}
                                                <span className="truncate" style={{ color: event.color }}>{event.title}</span>
                                            </div>
                                        );
                                    }

                                    return (
                                        <div
                                            key={event.uniqueKey || event.id}
                                            className={`text-xs truncate font-medium cursor-pointer hover:bg-gray-100 rounded px-1 py-0.5 flex items-center gap-1 transition-colors ${colorClass.text}`}
                                            title={event.title}
                                            onClick={handleClick}
                                        >
                                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${colorClass.dot}`} />
                                            {timeLabel && <span className="opacity-70">{timeLabel}</span>}
                                            <span className="truncate">{event.title}</span>
                                        </div>
                                    );
                                })}
                                {sortedEvents.length > 3 && (
                                    <div className="text-xs text-gray-500 px-1 font-medium">
                                        +{sortedEvents.length - 3} more
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
