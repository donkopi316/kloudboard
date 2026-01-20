"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { format, startOfWeek, endOfWeek, eachDayOfInterval, addHours, startOfDay, isSameDay, parseISO, addMinutes, differenceInMinutes, isBefore, isToday } from "date-fns";
import { useCalendar, CalendarEvent } from "../calendar-context";
import { Lightbulb, Bell, Wallet } from "lucide-react";

interface WeekViewProps {
    onEventClick: (event: CalendarEvent) => void;
    onTimeSlotClick: (date: Date) => void;
    onRangeSelect?: (start: Date, end: Date) => void;
    onClearDragState?: () => void;
}

export function WeekView({ onEventClick, onTimeSlotClick, onRangeSelect, onClearDragState }: WeekViewProps) {
    const router = useRouter();
    const { currentDate, events, filters } = useCalendar();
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
            if (event.type === 'video') return false;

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
            if (event.type !== 'video' || !event.due_date) return false;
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

    const renderEvent = (event: CalendarEvent, day: Date) => {
        let style: any = { pointerEvents: 'auto' };
        let className = "absolute left-1 right-1 text-[11px] p-1.5 rounded cursor-pointer truncate border-l-[3px]";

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
            const durationMinutes = differenceInMinutes(end, start);

            const pixelsPerMinute = 56 / 60;

            style.top = `${startMinutesFromDayStart * pixelsPerMinute}px`;
            style.height = `${Math.max(durationMinutes * pixelsPerMinute, 24)}px`;
            style.zIndex = 30;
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
                    onEventClick(event);
                }}
                className={className}
                style={style}
                title={event.title}
            >
                <div className="font-medium truncate">{event.title}</div>
                {timeDisplay && <div className="text-[9px] text-gray-500 truncate">{timeDisplay}</div>}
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
        <div className="flex flex-col h-full select-none bg-white min-h-0" ref={containerRef}>
            <div className="flex border-b border-gray-100 bg-white flex-shrink-0 z-10">
                <div className="w-16 flex-shrink-0 flex items-end justify-end pr-2 pb-2">
                    <span className="text-[9px] text-gray-400 font-medium">GMT+01</span>
                </div>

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
                {filters.videos && (
                    <div className="flex min-w-max border-b border-gray-200 bg-white">
                        <div className="w-16 flex-shrink-0" />
                        {daysInWeek.map((day) => {
                            const dayDeadlines = getDeadlinesForDay(day);
                            return (
                                <div
                                    key={`deadline-${day.toISOString()}`}
                                    className="flex-1 min-w-[100px] border-l border-gray-200 p-1 flex flex-wrap gap-1"
                                >
                                    {dayDeadlines.map((video) => (
                                        <div
                                            key={video.uniqueKey || video.id}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onEventClick(video);
                                            }}
                                            className="px-2 py-0.5 bg-blue-50 border-l-2 border-blue-500 rounded-r text-[10px] font-medium text-gray-700 truncate cursor-pointer hover:bg-blue-100 transition-colors max-w-full"
                                        >
                                            {video.title}
                                        </div>
                                    ))}
                                </div>
                            );
                        })}
                    </div>
                )}

                {filters.expenses && (
                    <div className="flex min-w-max border-b border-gray-100 bg-amber-50/40 sticky top-0 z-30">
                        <div className="w-16 flex-shrink-0 px-2 py-2 flex items-center">
                            <Wallet className="h-3 w-3 text-amber-500" />
                        </div>
                        {daysInWeek.map((day) => {
                            const dayExpenses = getExpensesForDay(day);
                            return (
                                <div
                                    key={`expense-${day.toISOString()}`}
                                    className="flex-1 min-w-[100px] border-l border-gray-100 p-1.5"
                                >
                                    {dayExpenses.length > 0 && (
                                        <div className="space-y-1">
                                            {dayExpenses.map((expense) => (
                                                <div
                                                    key={expense.uniqueKey || expense.id}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        router.push('/dashboard/economy?tab=expenses');
                                                    }}
                                                    className="px-1.5 py-1 bg-white border border-amber-100 rounded text-[10px] font-medium text-gray-700 truncate cursor-pointer hover:bg-amber-50 transition-colors"
                                                >
                                                    {expense.title}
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
                    <div className="w-16 flex-shrink-0 bg-white">
                        {hours.map((hour) => (
                            <div key={hour} className="h-14 text-[11px] text-gray-400 pr-3 text-right flex items-start justify-end pt-[-4px]">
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
                                            {}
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
                                                        <div className="text-xs font-medium text-blue-700 p-1">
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
