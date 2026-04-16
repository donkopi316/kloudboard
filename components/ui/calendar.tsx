"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { DayPicker } from "react-day-picker"

import { cn } from "@/lib/utils"

export type CalendarProps = React.ComponentProps<typeof DayPicker>

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-3", className)}
      classNames={{
        months: "flex flex-col items-center gap-4",
        month: "flex flex-col gap-3",
        month_caption: "flex justify-center relative items-center h-10",
        caption_label: "text-[13px] font-medium text-gray-900",
        nav: "flex items-center gap-1 absolute inset-x-0 justify-between z-10 pointer-events-auto",
        button_previous: cn(
          "relative z-20 h-10 w-10 min-h-[40px] min-w-[40px] bg-transparent p-0 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors inline-flex items-center justify-center cursor-pointer pointer-events-auto"
        ),
        button_next: cn(
          "relative z-20 h-10 w-10 min-h-[40px] min-w-[40px] bg-transparent p-0 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors inline-flex items-center justify-center cursor-pointer pointer-events-auto"
        ),
        month_grid: "mx-auto border-collapse",
        weekdays: "flex",
        weekday: "text-gray-400 w-8 min-w-[2rem] font-normal text-[11px] text-center uppercase tracking-wide",
        week: "flex w-full mt-1",
        day: "h-8 w-8 min-w-[2rem] text-center text-[13px] p-0 relative flex items-center justify-center",
        day_button: cn(
          "h-8 w-8 p-0 font-normal rounded-md transition-colors",
          "text-gray-700 hover:bg-gray-100 hover:text-gray-900",
          "focus:outline-none focus:ring-2 focus:ring-gray-200"
        ),
        selected: "[&>button]:bg-gray-900 [&>button]:text-white [&>button]:hover:bg-gray-800 [&>button]:hover:text-white [&>button]:font-medium rounded-md",
        today: "bg-gray-100 text-gray-900 font-medium rounded-md",
        outside: "text-gray-300",
        disabled: "text-gray-300 cursor-not-allowed",
        range_middle: "bg-gray-100 text-gray-900 rounded-none",
        range_start: "bg-gray-900 text-white rounded-l-md rounded-r-none",
        range_end: "bg-gray-900 text-white rounded-r-md rounded-l-none",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) => {
          const Icon = orientation === "left" ? ChevronLeft : ChevronRight
          return <Icon className="h-5 w-5" />
        },
      }}
      {...props}
    />
  )
}
Calendar.displayName = "Calendar"

export { Calendar }
