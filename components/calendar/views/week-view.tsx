"use client";

import { useState, useRef, useEffect } from "react";
import { format, startOfWeek, endOfWeek, eachDayOfInterval, addHours, startOfDay, isSameDay, parseISO, addMinutes, differenceInMinutes, isBefore, isToday } from "date-fns";
import { useCalendar, CalendarEvent } from "../calendar-context";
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

interface WeekViewProps {
    onEventClick: (event: CalendarEvent, position?: { x: number; y: number }) => void;
    onTimeSlotClick: (date: Date) => void;
    onRangeSelect?: (start: Date, end: Date) => void;
    onClearDragState?: () => void;
    onNewEvent: () => void;
    showNewEventButton?: boolean;
}

export function WeekView({ onEventClick, onTimeSlotClick, onRangeSelect, onClearDragState, onNewEvent, showNewEventButton = true }: WeekViewProps) {
    const { currentDate, events, filters, setFilters, view, setView, navigatePrevious, navigateNext, navigateToday } = useCalendar();
    const [dragStart, setDragStart] = useState<{ day: Date, hour: number, minute: number } | null>(null);
    const [dragEnd, setDragEnd] = useState<{ day: Date, hour: number, minute: number } | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [currentTime, setCurrentTime] = useState(new Date());
    const containerRef = useRef<HTMLDivElement>(null);

    const clearDragState = () => {
        setIsDragging(false);
        setDragStart(null);
        setDragEnd(null);
    };

    useEffect(() => {
        if (onClearDragState) {
            (window as any).__weekViewClearDrag = clearDragState;
        }
    }, [onClearDragState]);

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentTime(new Date());
        }, 60000);
        return () => clearInterval(timer);
    }, []);

    const weekStart = startOfWeek(currentDate);
    const weekEnd = endOfWeek(currentDate);
    const daysInWeek = eachDayOfInterval({ start: weekStart, end: weekEnd });

    const hours = Array.from({ length: 24 }, (_, i) => i);
    const slotsPerHour = 4;

    const getEventsForDay = (day: Date) => {
        return events.filter(event => {
            if (event.type === 'deadline') return false;

            let startDateStr: string | undefined;

            if (event.type === 'meeting' && event.start_time) {
                startDateStr = event.start_time;
            } else if (event.type === 'reminder' && event.event_date) {
                startDateStr = event.event_date;
            }

            if (!startDateStr) return false;

            const startDate = parseISO(startDateStr);
            return isSameDay(startDate, day);
        });
    };

    const getDeadlinesForDay = (day: Date) => {
        return events.filter(event => {
            if (event.type !== 'deadline' || !event.due_date) return false;
            const dueDate = parseISO(event.due_date);
            return isSameDay(dueDate, day);
        });
    };

    const getExpensesForDay = (day: Date) => {
        return events.filter(event => {
            if (event.type !== 'expense' || !event.event_date) return false;
            const expenseDate = parseISO(event.event_date);
            return isSameDay(expenseDate, day);
        });
    };

    const getSubscriptionsForDay = (day: Date) => {
        return events.filter(event => {
            if (event.type !== 'subscription' || !event.event_date) return false;
            const subDate = parseISO(event.event_date);
            return isSameDay(subDate, day);
        });
    };

    const renderEvent = (event: CalendarEvent, day: Date) => {
        let style: any = { pointerEvents: 'auto' };
        let className = "absolute left-1 right-1 text-[11px] rounded cursor-pointer border-l-[3px] overflow-hidden";
        let durationMinutes = 0;

        let startDateStr: string | undefined;
        let endDateStr: string | undefined;
        let timeDisplay = '';

        if (event.type === 'meeting' && event.start_time) {
            startDateStr = event.start_time;
            endDateStr = event.end_time || event.start_time;
            const start = parseISO(startDateStr);
            const end = parseISO(endDateStr);
            timeDisplay = `${format(start, 'h:mm a')} - ${format(end, 'h:mm a')}`;
        } else if (event.type === 'reminder' && event.event_date) {
            startDateStr = event.event_date;
            endDateStr = event.end_time || event.event_date;
            if (startDateStr && endDateStr) {
                const start = parseISO(startDateStr);
                const end = parseISO(endDateStr);
                timeDisplay = `${format(start, 'h:mm a')} - ${format(end, 'h:mm a')}`;
            }
        }

        if (startDateStr && endDateStr) {
            const start = parseISO(startDateStr);
            const end = parseISO(endDateStr);

            const dayStart = startOfDay(day);

            const startMinutesFromDayStart = differenceInMinutes(start, dayStart);
            durationMinutes = differenceInMinutes(end, start);

            const pixelsPerMinute = 64 / 60;

            style.top = `${startMinutesFromDayStart * pixelsPerMinute}px`;
            style.height = `${Math.max(durationMinutes * pixelsPerMinute, 24)}px`;
            style.zIndex = 30;
        }

        const isShortEvent = durationMinutes > 0 && durationMinutes < 45;

        if (isShortEvent) {
            className += " px-1.5 flex items-center leading-none";
        } else {
            className += " p-1.5";
        }

        if (event.color) {
            const lightBg = event.color + '20';
            style.backgroundColor = lightBg;
            style.borderColor = event.color;
            className += " text-gray-800";
        } else if (event.type === 'meeting') {
            className += " bg-blue-50 border-blue-500 text-gray-800";
        } else if (event.type === 'reminder') {
            className += " bg-purple-50 border-purple-400 text-gray-800";
        }

        return (
            <div
                key={event.uniqueKey || event.id}
                onClick={(e) => {
                    e.stopPropagation();
                    onEventClick(event, { x: e.clientX, y: e.clientY });
                }}
                className={className}
                style={style}
                title={event.title}
            >
                <div className="font-medium truncate">{event.title}</div>
                {timeDisplay && !isShortEvent && <div className="text-[9px] text-gray-500 truncate">{timeDisplay}</div>}
            </div>
        );
    };

    const handleMouseDown = (day: Date, hour: number, minute: number, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragStart({ day, hour, minute: minute });
        setDragEnd({ day, hour, minute: minute + 15 });
        setIsDragging(true);
    };

    const handleMouseEnter = (day: Date, hour: number, minute: number, e: React.MouseEvent) => {
        if (isDragging && dragStart && isSameDay(day, dragStart.day)) {
            const startDateTime = addMinutes(addHours(startOfDay(dragStart.day), dragStart.hour), dragStart.minute);
            const currentDateTime = addMinutes(addHours(startOfDay(day), hour), minute);

            if (isBefore(startDateTime, addMinutes(currentDateTime, 15))) {
                setDragEnd({ day, hour, minute: minute + 15 });
            }
        }
    };

    const handleMouseUp = () => {
        if (isDragging && dragStart && dragEnd) {
            const startDate = addMinutes(addHours(startOfDay(dragStart.day), dragStart.hour), dragStart.minute);
            const endDate = addMinutes(addHours(startOfDay(dragEnd.day), dragEnd.hour), dragEnd.minute);

            if (differenceInMinutes(endDate, startDate) <= 15) {
                onTimeSlotClick(startDate);
                setIsDragging(false);
                setDragStart(null);
                setDragEnd(null);
            } else {
                if (onRangeSelect) {
                    onRangeSelect(startDate, endDate);
                } else {
                    onTimeSlotClick(startDate);
                }
                setIsDragging(false);
            }
        }
    };

    useEffect(() => {
        const handleGlobalMouseUp = () => {
            if (isDragging) {
                handleMouseUp();
            }
        };
        window.addEventListener('mouseup', handleGlobalMouseUp);
        return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
    }, [isDragging, dragStart, dragEnd]);

    return (
        <div className="flex flex-col h-full select-none bg-white min-h-0 overflow-hidden" ref={containerRef}>
            {/* Header with navigation */}
            <div className="shrink-0 px-5 py-4 flex items-center justify-between border-b border-[#E4E7EB]">
                {/* Left side: Today, nav, title */}
                <div className="flex items-center gap-3">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={navigateToday}
                        className="h-9 px-4 text-sm font-medium border-[#E4E7EB]"
                    >
                        Today
                    </Button>
                    <div className="flex items-center">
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
                    <h2 className="text-xl font-semibold text-foreground">
                        {format(weekStart, "MMM d")} - {format(weekEnd, "MMM d, yyyy")}
                    </h2>
                </div>

                {/* Right side: Filter, View selector, New event */}
                <div className="flex items-center gap-3">
                    {/* Filter dropdown */}
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="outline" size="sm" className="h-9 gap-2 border-[#E4E7EB]">
                                <SlidersHorizontal className="h-4 w-4" />
                                Filter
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
                            <SelectTrigger className="w-[100px] h-9 border-[#E4E7EB]">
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
                            className="h-9 gap-2 bg-gray-900 text-white hover:bg-gray-800"
                        >
                            <Plus className="h-4 w-4" />
                            New event
                        </Button>
                    )}
                </div>
            </div>

            {/* Day headers */}
            <div className="flex border-b border-gray-100 bg-white flex-shrink-0 z-10">
                <div className="w-20 flex-shrink-0" />

                {daysInWeek.map((day, index) => (
                    <div
                        key={day.toISOString()}
                        className="flex-1 min-w-[100px] text-center py-2 border-l border-gray-200"
                    >
                        <div className={`text-sm font-medium ${isToday(day) ? 'text-blue-600' : 'text-gray-600'}`}>
                            {format(day, "d")} {format(day, "EEE")}
                        </div>
                    </div>
                ))}
                <div className="w-[14px] flex-shrink-0" />
            </div>

            <div className="flex-1 overflow-y-auto visible-scrollbar">
                {/* Deadlines Row */}
                {filters.videos && (
                    <div className="flex min-w-max border-b border-gray-200 bg-white">
                        <div className="w-20 flex-shrink-0 px-3 py-2 flex items-center">
                            <span className="text-[11px] font-medium text-gray-500">Deadlines</span>
                        </div>
                        {daysInWeek.map((day) => {
                            const dayDeadlines = getDeadlinesForDay(day);
                            return (
                                <div
                                    key={`deadline-${day.toISOString()}`}
                                    className="flex-1 min-w-[100px] border-l border-gray-100 p-1.5"
                                >
                                    {dayDeadlines.length > 0 && (
                                        <div className="space-y-1">
                                            {dayDeadlines.map((item) => (
                                                <div
                                                    key={item.uniqueKey || item.id}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onEventClick(item, { x: e.clientX, y: e.clientY });
                                                    }}
                                                    className="px-2 py-1 bg-gray-50 border border-gray-200 rounded text-[10px] font-medium text-gray-700 truncate cursor-pointer hover:bg-gray-100 transition-colors"
                                                >
                                                    {item.title}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Subscriptions Row */}
                {filters.subscriptions && (
                    <div className="flex min-w-max border-b border-gray-200 bg-white">
                        <div className="w-20 flex-shrink-0 px-3 py-2 flex items-center">
                            <span className="text-[11px] font-medium text-gray-500">Subs</span>
                        </div>
                        {daysInWeek.map((day) => {
                            const daySubscriptions = getSubscriptionsForDay(day);
                            return (
                                <div
                                    key={`subscription-${day.toISOString()}`}
                                    className="flex-1 min-w-[100px] border-l border-gray-100 p-1.5"
                                >
                                    {daySubscriptions.length > 0 && (
                                        <div className="space-y-1">
                                            {daySubscriptions.map((sub) => (
                                                <div
                                                    key={sub.uniqueKey || sub.id}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onEventClick(sub, { x: e.clientX, y: e.clientY });
                                                    }}
                                                    className="flex items-center gap-1.5 px-2 py-1 bg-gray-50 border border-gray-200 rounded text-[10px] font-medium text-gray-700 truncate cursor-pointer hover:bg-gray-100 transition-colors"
                                                >
                                                    <span className="truncate">{sub.title}</span>
                                                    {sub.amount && (
                                                        <span className="text-gray-500 ml-auto flex-shrink-0">${sub.amount}</span>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}

                <div className="flex min-w-max">
                    <div className="w-20 flex-shrink-0 bg-white">
                        {hours.map((hour) => (
                            <div key={hour} className="h-16 text-[11px] text-gray-400 pr-3 text-right flex items-start justify-end">
                                {hour > 0 && format(addHours(startOfDay(new Date()), hour), "h a")}
                            </div>
                        ))}
                    </div>

                    {daysInWeek.map((day, dayIndex) => {
                        const dayEvents = getEventsForDay(day);
                        return (
                            <div
                                key={day.toISOString()}
                                className="flex-1 min-w-[120px] relative border-l border-gray-200"
                            >
                                {hours.map((hour) => {
                                    return (
                                        <div key={hour} className="h-16 border-b border-gray-200 relative group">
                                            { }
                                            <div className="absolute inset-0 flex flex-col pointer-events-none">
                                                {[0, 1, 2, 3].map((slot) => (
                                                    <div
                                                        key={slot}
                                                        className="flex-1 hover:bg-blue-50/30 transition-colors cursor-pointer pointer-events-auto"
                                                        onMouseDown={(e) => handleMouseDown(day, hour, slot * 15, e)}
                                                        onMouseEnter={(e) => handleMouseEnter(day, hour, slot * 15, e)}
                                                        onMouseUp={handleMouseUp}
                                                    />
                                                ))}
                                            </div>

                                            {dragStart && dragEnd && isSameDay(day, dragStart.day) &&
                                                ((hour > dragStart.hour && hour < dragEnd.hour) ||
                                                    (hour === dragStart.hour && hour === dragEnd.hour && dragStart.minute < dragEnd.minute) ||
                                                    (hour === dragStart.hour && hour < dragEnd.hour) ||
                                                    (hour === dragEnd.hour && hour > dragStart.hour) ||
                                                    (hour === dragEnd.hour && hour === dragStart.hour && dragStart.minute < dragEnd.minute)
                                                ) && (
                                                    <div
                                                        className="absolute left-0 right-0 bg-blue-500/30 border-l-4 border-blue-500 z-20 pointer-events-none"
                                                        style={{
                                                            top: hour === dragStart.hour ? `${(dragStart.minute / 60) * 100}%` : '0',
                                                            bottom: hour === dragEnd.hour ? `${100 - (dragEnd.minute / 60) * 100}%` : '0',
                                                            height: hour === dragStart.hour && hour === dragEnd.hour
                                                                ? `${((dragEnd.minute - dragStart.minute) / 60) * 100}%`
                                                                : 'auto'
                                                        }}
                                                    >
                                                        <div className="text-[11px] font-medium text-blue-700 px-1.5 h-full flex items-center truncate">
                                                            {hour === dragStart.hour && "(New Event)"}
                                                        </div>
                                                    </div>
                                                )
                                            }
                                        </div>
                                    );
                                })}

                                <div className="absolute inset-0 pointer-events-none z-30">
                                    {dayEvents.map((event) => renderEvent(event, day))}
                                </div>

                                {isToday(day) && (
                                    <div
                                        className="absolute left-0 right-0 z-40 pointer-events-none"
                                        style={{
                                            top: `${(currentTime.getHours() * 60 + currentTime.getMinutes()) / (24 * 60) * 100}%`,
                                        }}
                                    >
                                        <div className="flex items-center">
                                            <div className="w-2.5 h-2.5 rounded-full bg-red-500 -ml-1" />
                                            <div className="flex-1 h-0.5 bg-red-500" />
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
