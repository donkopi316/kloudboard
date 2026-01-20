"use client";

import { useRouter } from "next/navigation";
import { startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, isToday, isBefore, startOfDay, format, parseISO } from "date-fns";
import { Lightbulb, Bell, Wallet } from "lucide-react";
import { useCalendar, CalendarEvent } from "../calendar-context";

interface MonthViewProps {
    onDayClick: (date: Date) => void;
}

export function MonthView({ onDayClick }: MonthViewProps) {
    const router = useRouter();
    const { currentDate, events } = useCalendar();

    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

    const firstDayOfWeek = monthStart.getDay();

    const calendarDays = [
        ...Array(firstDayOfWeek).fill(null),
        ...daysInMonth,
    ];

    const getEventsForDate = (date: Date) => {
        return events.filter(event => {
            const eventDate = event.due_date || event.start_time || event.event_date;
            return eventDate && isSameDay(parseISO(eventDate), date);
        });
    };

    return (
        <div className="flex-1 flex flex-col h-full p-4">
            <div className="grid grid-cols-7 gap-2 mb-2">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                    <div
                        key={day}
                        className="text-center text-xs font-medium text-gray-400 py-2 uppercase tracking-wider"
                    >
                        {day}
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-7 gap-2 flex-1 auto-rows-fr">
                {calendarDays.map((day, index) => {
                    if (!day) {
                        return <div key={`empty-${index}`} className="min-h-[90px]" />;
                    }

                    const dayEvents = getEventsForDate(day);
                    const isCurrentMonth = isSameMonth(day, currentDate);
                    const isTodayDate = isToday(day);
                    const isPastDate = isBefore(startOfDay(day), startOfDay(new Date()));

                    return (
                        <button
                            key={day.toISOString()}
                            onClick={() => onDayClick(day)}
                            className={`
                                min-h-[90px] p-2 rounded-lg transition-colors flex flex-col gap-1 text-left w-full h-full border
                                hover:bg-gray-50 hover:border-gray-200
                                ${!isCurrentMonth ? "opacity-40" : ""}
                                ${isTodayDate ? "bg-blue-50/50 border-blue-200" : isPastDate ? "bg-gray-50/50 border-gray-100" : "bg-white border-gray-100"}
                            `}
                        >
                            <div className="flex justify-between items-start w-full">
                                <span
                                    className={`
                                        text-sm w-7 h-7 flex items-center justify-center rounded-full
                                        ${isTodayDate ? "bg-blue-600 text-white font-medium" : "text-gray-700"}
                                    `}
                                >
                                    {format(day, "d")}
                                </span>
                            </div>
                            <div className="flex-1 w-full space-y-1 overflow-y-auto">
                                {dayEvents.slice(0, 3).map((event) => {
                                    let bgColor = "bg-gray-100 text-gray-700 border-gray-200";
                                    let Icon = Lightbulb;

                                    if (event.color) {
                                        return (
                                            <div
                                                key={event.uniqueKey || event.id}
                                                className="text-[10px] px-1.5 py-0.5 rounded text-white truncate"
                                                style={{ backgroundColor: event.color }}
                                                title={event.title}
                                                onClick={(e) => {
                                                    if (event.type === 'expense') {
                                                        e.stopPropagation();
                                                        router.push('/dashboard/economy?tab=expenses');
                                                    }
                                                }}
                                            >
                                                {event.title}
                                            </div>
                                        );
                                    }

                                    if (event.type === 'meeting') {
                                        bgColor = "bg-green-50 text-green-700 border-green-100";
                                    } else if (event.type === 'reminder') {
                                        bgColor = "bg-purple-50 text-purple-700 border-purple-100";
                                        Icon = Bell;
                                    } else if (event.type === 'expense') {
                                        bgColor = "bg-amber-50 text-amber-700 border-amber-100";
                                        Icon = Wallet;
                                    } else {
                                        bgColor = "bg-blue-50 text-blue-700 border-blue-100";
                                    }

                                    return (
                                        <div
                                            key={event.uniqueKey || event.id}
                                            className={`text-[10px] px-1.5 py-0.5 rounded truncate border ${bgColor}`}
                                            title={event.title}
                                            onClick={(e) => {
                                                if (event.type === 'expense') {
                                                    e.stopPropagation();
                                                    router.push('/dashboard/economy?tab=expenses');
                                                }
                                            }}
                                        >
                                            {event.title}
                                        </div>
                                    );
                                })}
                                {dayEvents.length > 3 && (
                                    <div className="text-[10px] text-gray-400 pl-1">
                                        +{dayEvents.length - 3} more
                                    </div>
                                )}
                            </div>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

