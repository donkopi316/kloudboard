"use client";

import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { useCalendar } from "./calendar-context";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClientOnly } from "@/components/ui/client-only";

export function CalendarHeader() {
    const { currentDate, view, setView, navigatePrevious, navigateNext, navigateToday } = useCalendar();

    const dateFormat = view === 'month' ? "MMMM yyyy" : "MMMM yyyy";

    return (
        <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
                <h1 className="text-3xl font-bold text-gray-900 min-w-[200px]">
                    {format(currentDate, dateFormat)}
                </h1>
                <div className="flex items-center bg-gray-100 rounded-[5px] p-1">
                    <Button variant="ghost" size="icon" onClick={navigatePrevious} className="rounded-[5px] h-8 w-8 hover:bg-white hover:shadow-sm">
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={navigateToday} className="px-3 h-8 !rounded-[5px] hover:bg-white hover:shadow-sm text-xs font-medium">
                        Today
                    </Button>
                    <Button variant="ghost" size="icon" onClick={navigateNext} className="rounded-[5px] h-8 w-8 hover:bg-white hover:shadow-sm">
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            <div className="flex items-center gap-2">
                <ClientOnly
                    fallback={
                        <div className="w-[120px] h-10 rounded-[5px] border border-gray-200 bg-white flex items-center justify-between px-3.5 py-2 text-sm" aria-hidden>
                            View
                        </div>
                    }
                >
                    <Select value={view} onValueChange={(v: any) => setView(v)}>
                        <SelectTrigger className="w-[120px] bg-white border-gray-200 rounded-[5px]">
                            <SelectValue placeholder="View" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="month">Month</SelectItem>
                            <SelectItem value="week">Week</SelectItem>
                            <SelectItem value="day">Day</SelectItem>
                        </SelectContent>
                    </Select>
                </ClientOnly>
            </div>
        </div>
    );
}
