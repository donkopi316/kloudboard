"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { format, addHours, startOfDay, isSameDay, parseISO, differenceInMinutes, isToday, addMinutes, isBefore } from "date-fns";
import { useCalendar, CalendarEvent } from "../calendar-context";
import { Lightbulb, Bell, Wallet } from "lucide-react";

interface DayViewProps {
    onEventClick: (event: CalendarEvent) => void;
    onTimeSlotClick: (date: Date) => void;
    onRangeSelect?: (start: Date, end: Date) => void;
    onClearDragState?: () => void;
}

export function DayView({ onEventClick, onTimeSlotClick, onRangeSelect, onClearDragState }: DayViewProps) {
    const router = useRouter();
    const { currentDate, events, filters } = useCalendar();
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
            if (event.type === 'video') return false;
            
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
            if (event.type !== 'video' || !event.due_date) return false;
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
        <div className="flex flex-col h-full select-none bg-white min-h-0" ref={containerRef}>
            <div className="p-4 border-b border-gray-200 text-center bg-white flex-shrink-0">
                <div className="text-[11px] font-medium text-gray-600 uppercase tracking-wide mb-1">
                    {format(currentDate, "EEEE")}
                </div>
                <div className={`text-3xl font-normal ${isToday(currentDate) ? 'text-blue-600' : 'text-gray-900'}`}>
                    {format(currentDate, "d")}
                </div>
            </div>

            <div className="flex-1 overflow-y-auto visible-scrollbar relative">
                {filters.videos && getDeadlinesForDay().length > 0 && (
                    <div className="border-b border-gray-200 bg-blue-50/30 px-4 py-3 sticky top-0 z-50">
                        <div className="flex items-center gap-2 mb-2">
                            <Lightbulb className="h-4 w-4 text-blue-600" />
                            <h3 className="text-sm font-semibold text-blue-900">Project Deadlines</h3>
                        </div>
                        <div className="space-y-1.5">
                            {getDeadlinesForDay().map((video) => (
                                <div
                                    key={video.uniqueKey || video.id}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onEventClick(video);
                                    }}
                                    className="flex items-center gap-2 px-3 py-2 bg-white border border-blue-200 rounded-lg cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-colors"
                                >
                                    <Lightbulb className="h-4 w-4 text-blue-600 flex-shrink-0" />
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-gray-900 truncate">{video.title}</p>
                                        <p className="text-xs text-gray-500">
                                            Deadline: End of day
                                        </p>
                                    </div>
                                    {video.status && (
                                        <span className="text-xs px-2 py-1 rounded bg-gray-100 text-gray-700 flex-shrink-0">
                                            {video.status}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {filters.expenses && getExpensesForDay().length > 0 && (
                    <div className="border-b border-gray-200 bg-amber-50/30 px-4 py-3 sticky top-0 z-40">
                        <div className="flex items-center gap-2 mb-2">
                            <Wallet className="h-4 w-4 text-amber-600" />
                            <h3 className="text-sm font-semibold text-amber-900">Expenses Today</h3>
                        </div>
                        <div className="space-y-1.5">
                            {getExpensesForDay().map((expense) => (
                                <div
                                    key={expense.uniqueKey || expense.id}
                                    onClick={() => router.push('/dashboard/economy?tab=expenses')}
                                    className="flex items-center gap-2 px-3 py-2 bg-white border border-amber-200 rounded-lg cursor-pointer hover:bg-amber-50 hover:border-amber-300 transition-colors"
                                >
                                    <Wallet className="h-4 w-4 text-amber-600 flex-shrink-0" />
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-gray-900 truncate">{expense.title}</p>
                                        {expense.amount && (
                                            <p className="text-xs text-amber-600 font-medium">
                                                ${expense.amount}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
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
