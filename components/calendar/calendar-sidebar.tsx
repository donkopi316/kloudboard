"use client";

import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCalendar } from "./calendar-context";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isToday, isSameDay, addMonths, subMonths } from "date-fns";
import { useState } from "react";

interface CalendarSidebarProps {
    onNewEvent: () => void;
}

export function CalendarSidebar({ onNewEvent }: CalendarSidebarProps) {
    const { currentDate, setCurrentDate, filters, setFilters } = useCalendar();
    const [miniCalendarDate, setMiniCalendarDate] = useState(new Date());

    const monthStart = startOfMonth(miniCalendarDate);
    const monthEnd = endOfMonth(miniCalendarDate);
    const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

    const startDayOfWeek = monthStart.getDay();
    const paddingDays = Array(startDayOfWeek).fill(null);

    const handleDateClick = (date: Date) => {
        setCurrentDate(date);
    };

    return (
        <div className="w-56 flex-shrink-0 flex flex-col border-r border-gray-200 bg-white">
            <div className="p-4">
                <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-gray-900">
                        {format(miniCalendarDate, "MMMM yyyy")}
                    </span>
                    <div className="flex items-center">
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-gray-400 hover:text-gray-600"
                            onClick={() => setMiniCalendarDate(subMonths(miniCalendarDate, 1))}
                        >
                            <ChevronLeft className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-gray-400 hover:text-gray-600"
                            onClick={() => setMiniCalendarDate(addMonths(miniCalendarDate, 1))}
                        >
                            <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-7 gap-0 text-center">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day, i) => (
                        <div key={i} className="text-[10px] font-medium text-gray-400 py-1">
                            {day}
                        </div>
                    ))}

                    {paddingDays.map((_, i) => (
                        <div key={`pad-${i}`} className="h-6" />
                    ))}

                    {daysInMonth.map((day) => {
                        const isCurrentDay = isToday(day);
                        const isSelected = isSameDay(day, currentDate);
                        const isCurrentMonth = isSameMonth(day, miniCalendarDate);

                        return (
                            <button
                                key={day.toISOString()}
                                onClick={() => handleDateClick(day)}
                                className={`
                                    h-6 w-6 text-xs flex items-center justify-center transition-colors rounded
                                    ${!isCurrentMonth ? "text-gray-300" : "text-gray-700"}
                                    ${isCurrentDay && !isSelected ? "bg-blue-50 text-blue-600 font-semibold" : ""}
                                    ${isSelected ? "bg-blue-600 text-white font-semibold rounded-full" : "hover:bg-gray-50"}
                                `}
                            >
                                {format(day, "d")}
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="mx-4 border-t border-gray-100" />

            <div className="p-4">
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                    kloudboard calendar
                </div>
                <div className="space-y-2">
                    <label className="flex items-center gap-3 cursor-pointer">
                        <span className="w-3 h-3 rounded-sm bg-blue-500" />
                        <span className="text-sm text-gray-700 flex-1">Events</span>
                        <input
                            type="checkbox"
                            checked={filters.reminders}
                            onChange={(e) => setFilters({ ...filters, reminders: e.target.checked })}
                            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                    </label>

                    <label className="flex items-center gap-3 cursor-pointer">
                        <span className="w-3 h-3 rounded-sm bg-purple-500" />
                        <span className="text-sm text-gray-700 flex-1">Tasks</span>
                        <input
                            type="checkbox"
                            checked={filters.videos}
                            onChange={(e) => setFilters({ ...filters, videos: e.target.checked })}
                            className="h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                        />
                    </label>
                </div>
            </div>

            <div className="mx-4 border-t border-gray-100" />

            <div className="p-4">
                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                    Connect calendar
                </div>
                <div className="space-y-1">
                    <button className="flex items-center gap-3 w-full py-2 px-2 rounded hover:bg-gray-50 transition-colors">
                        <svg className="w-4 h-4" viewBox="0 0 24 24">
                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                        </svg>
                        <span className="text-sm text-gray-700 flex-1 text-left">Google</span>
                        <span className="text-gray-400 text-lg leading-none">+</span>
                    </button>

                    <button className="flex items-center gap-3 w-full py-2 px-2 rounded hover:bg-gray-50 transition-colors">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
                            <path fill="#0078D4" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z" />
                            <path fill="#0078D4" d="M12.5 7H11v6l5.25 3.15.75-1.23-4.5-2.67V7z" />
                        </svg>
                        <span className="text-sm text-gray-700 flex-1 text-left">Outlook</span>
                        <span className="text-gray-400 text-lg leading-none">+</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
