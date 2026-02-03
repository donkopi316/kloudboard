"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { format, addHours, startOfDay, isSameDay, parseISO, differenceInMinutes, isToday, addMinutes, isBefore } from "date-fns";
import { useCalendar, CalendarEvent } from "../calendar-context";
import { ChevronLeft, ChevronRight, Plus, Bell, SlidersHorizontal, Check } from "lucide-react";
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

interface DayViewProps {
    onEventClick: (event: CalendarEvent) => void;
    onTimeSlotClick: (date: Date) => void;
    onRangeSelect?: (start: Date, end: Date) => void;
    onClearDragState?: () => void;
    onNewEvent: () => void;
}

export function DayView({ onEventClick, onTimeSlotClick, onRangeSelect, onClearDragState, onNewEvent }: DayViewProps) {
    const router = useRouter();
    const { currentDate, events, filters, setFilters, view, setView, navigatePrevious, navigateNext, navigateToday } = useCalendar();
    const [dragStart, setDragStart] = useState<{ hour: number, minute: number } | null>(null);
    const [dragEnd, setDragEnd] = useState<{ hour: number, minute: number } | null>(null);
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
            (window as any).__dayViewClearDrag = clearDragState;
        }
    }, [onClearDragState]);

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentTime(new Date());
        }, 60000);
        return () => clearInterval(timer);
    }, []);

    const hours = Array.from({ length: 24 }, (_, i) => i);

    const getEventsForDay = () => {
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
            return isSameDay(startDate, currentDate);
        });
    };

    const getDeadlinesForDay = () => {
        return events.filter(event => {
            if (event.type !== 'deadline' || !event.due_date) return false;
            const dueDate = parseISO(event.due_date);
            return isSameDay(dueDate, currentDate);
        });
    };

    const getExpensesForDay = () => {
        return events.filter(event => {
            if (event.type !== 'expense' || !event.event_date) return false;
            const expenseDate = parseISO(event.event_date);
            return isSameDay(expenseDate, currentDate);
        });
    };

    const getSubscriptionsForDay = () => {
        return events.filter(event => {
            if (event.type !== 'subscription' || !event.event_date) return false;
            const subDate = parseISO(event.event_date);
            return isSameDay(subDate, currentDate);
        });
    };

    const handleMouseDown = (hour: number, minute: number, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragStart({ hour, minute: minute });
        setDragEnd({ hour, minute: minute + 15 });
        setIsDragging(true);
    };

    const handleMouseEnter = (hour: number, minute: number, e: React.MouseEvent) => {
        if (isDragging && dragStart) {
            const startTotalMinutes = dragStart.hour * 60 + dragStart.minute;
            const currentTotalMinutes = hour * 60 + minute;

            if (currentTotalMinutes >= startTotalMinutes) {
                setDragEnd({ hour, minute: minute + 15 });
            }
        }
    };

    const handleMouseUp = () => {
        if (isDragging && dragStart && dragEnd) {
            const startDate = addMinutes(addHours(startOfDay(currentDate), dragStart.hour), dragStart.minute);
            const endDate = addMinutes(addHours(startOfDay(currentDate), dragEnd.hour), dragEnd.minute);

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
                        {format(currentDate, "EEEE, MMMM d, yyyy")}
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

                    <Button
                        onClick={onNewEvent}
                        className="h-9 gap-2 bg-gray-900 text-white hover:bg-gray-800"
                    >
                        <Plus className="h-4 w-4" />
                        New event
                    </Button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto visible-scrollbar relative">
                {/* Deadlines Section */}
                {filters.videos && (
                <div className="border-b border-gray-100 bg-gray-50/50 px-4 py-3">
                    <h3 className="text-[10px] font-medium text-gray-400 uppercase tracking-wide mb-2">Deadlines</h3>
                    {getDeadlinesForDay().length > 0 ? (
                        <div className="space-y-1.5">
                            {getDeadlinesForDay().map((item) => (
                                <div
                                    key={item.uniqueKey || item.id}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onEventClick(item);
                                    }}
                                    className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50 hover:border-gray-300 transition-colors"
                                >
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-gray-900 truncate">{item.title}</p>
                                        <p className="text-xs text-gray-500">End of day</p>
                                    </div>
                                    {item.status && (
                                        <span className="text-xs px-2 py-1 rounded bg-gray-100 text-gray-600 flex-shrink-0">
                                            {item.status}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-xs text-gray-400">No deadlines today</p>
                    )}
                </div>
                )}

                {/* Subscriptions Section */}
                {filters.subscriptions && (
                <div className="border-b border-gray-100 bg-gray-50/50 px-4 py-3">
                    <h3 className="text-[10px] font-medium text-gray-400 uppercase tracking-wide mb-2">Subscriptions</h3>
                    {getSubscriptionsForDay().length > 0 ? (
                        <div className="space-y-1.5">
                            {getSubscriptionsForDay().map((sub) => (
                                <div
                                    key={sub.uniqueKey || sub.id}
                                    onClick={() => router.push('/dashboard/economy?tab=subscriptions')}
                                    className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50 hover:border-gray-300 transition-colors"
                                >
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-gray-900 truncate">{sub.title}</p>
                                        {sub.frequency && (
                                            <p className="text-xs text-gray-500">{sub.frequency}</p>
                                        )}
                                    </div>
                                    {sub.amount && (
                                        <span className="text-sm font-medium text-gray-600">
                                            ${sub.amount}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-xs text-gray-400">No subscriptions today</p>
                    )}
                </div>
                )}

                <div className="relative flex">
                    <div className="w-20 flex-shrink-0">
                        {hours.map((hour) => (
                            <div key={hour} className="h-16 text-[11px] text-gray-500 pr-2 text-right relative">
                                {hour > 0 && (
                                    <span className="-top-2 relative font-normal">
                                        {format(addHours(startOfDay(new Date()), hour), "h a")}
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>

                <div className="flex-1 relative">
                    {isSameDay(currentTime, currentDate) && (
                        <div
                            className="absolute left-0 right-0 h-0.5 bg-red-500 z-50"
                            style={{
                                top: `${(currentTime.getHours() * 60 + currentTime.getMinutes()) / (24 * 60) * 100}%`
                            }}
                        >
                            <div className="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full bg-red-500"></div>
                        </div>
                    )}

                    {hours.map((hour) => {
                        return (
                            <div key={hour} className="h-16 border-b border-gray-200 relative group">
                                <div className="absolute inset-0 flex flex-col pointer-events-none">
                                    {[0, 1, 2, 3].map((slot) => (
                                        <div
                                            key={slot}
                                            className="flex-1 hover:bg-blue-50/30 transition-colors cursor-pointer pointer-events-auto"
                                            onMouseDown={(e) => handleMouseDown(hour, slot * 15, e)}
                                            onMouseEnter={(e) => handleMouseEnter(hour, slot * 15, e)}
                                            onMouseUp={handleMouseUp}
                                        />
                                    ))}
                                </div>

                                {dragStart && dragEnd &&
                                    ((hour > dragStart.hour && hour < dragEnd.hour) ||
                                        (hour === dragStart.hour && hour === dragEnd.hour && dragStart.minute < dragEnd.minute) ||
                                        (hour === dragStart.hour && hour < dragEnd.hour) ||
                                        (hour > dragStart.hour && hour === dragEnd.hour)) && (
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
                                            <div className="text-xs font-medium text-blue-700 p-1">
                                                {hour === dragStart.hour && "(New Event)"}
                                            </div>
                                        </div>
                                    )}

                            </div>
                        );
                    })}

                    <div className="absolute inset-0 pointer-events-none z-30">
                        {getEventsForDay().map((event) => {
                                        let style: any = { pointerEvents: 'auto' };
                                        let className = "absolute left-0 right-0 text-[10px] p-2 rounded-lg cursor-pointer border-l-4 shadow-sm truncate";
                                        let iconClass = "h-4 w-4 inline mr-2 opacity-70";

                            let startDateStr: string | undefined;
                            let endDateStr: string | undefined;

                            if (event.type === 'meeting' && event.start_time) {
                                startDateStr = event.start_time;
                                endDateStr = event.end_time || event.start_time;
                            } else if (event.type === 'reminder' && event.event_date) {
                                startDateStr = event.event_date;
                                endDateStr = event.end_time || event.event_date;
                            }

                            if (startDateStr && endDateStr) {
                                const start = parseISO(startDateStr);
                                const end = parseISO(endDateStr);
                                
                                const dayStart = startOfDay(currentDate);
                                
                                const startMinutesFromDayStart = differenceInMinutes(start, dayStart);
                                const durationMinutes = differenceInMinutes(end, start);
                                
                                const pixelsPerMinute = 64 / 60;
                                
                                style.top = `${startMinutesFromDayStart * pixelsPerMinute}px`;
                                style.height = `${Math.max(durationMinutes * pixelsPerMinute, 20)}px`;
                                style.zIndex = 30;
            }

                                        let icon = null;
                                        if (event.color) {
                                            className += ` bg-opacity-90`;
                                            style.backgroundColor = event.color;
                                            style.borderColor = event.color;
                                            style.color = '#ffffff';
                                        } else if (event.type === 'meeting') {
                                            className += " bg-green-500 border-green-600 text-white";
                                        } else if (event.type === 'reminder') {
                                            className += " bg-purple-500 border-purple-600 text-white";
                                            icon = <Bell className={iconClass} />;
                                        }

                            return (
                                <div
                                    key={event.uniqueKey || event.id}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onEventClick(event);
                                    }}
                                    className={className}
                                    style={style}
                                    title={event.title}
                                >
                                    {icon}
                                    <span className="font-medium">{event.title}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
                </div>
            </div>
        </div>
    );
}
