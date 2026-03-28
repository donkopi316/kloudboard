"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type TimeFilter =
  | "today"
  | "last_7_days"
  | "last_30_days"
  | "this_month"
  | "last_month"
  | "this_quarter"
  | "this_year"
  | "all_time";

interface TimeFilterSelectProps {
  value: TimeFilter;
  onChange: (value: TimeFilter) => void;
}

export function TimeFilterSelect({ value, onChange }: TimeFilterSelectProps) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as TimeFilter)}>
      <SelectTrigger className="w-[168px] h-[32px] text-sm !rounded-[5px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="today">Today</SelectItem>
        <SelectItem value="last_7_days">Last 7 days</SelectItem>
        <SelectItem value="last_30_days">Last 30 days</SelectItem>
        <SelectItem value="this_month">This month</SelectItem>
        <SelectItem value="last_month">Last month</SelectItem>
        <SelectItem value="this_quarter">This quarter</SelectItem>
        <SelectItem value="this_year">This year</SelectItem>
        <SelectItem value="all_time">All time</SelectItem>
      </SelectContent>
    </Select>
  );
}

export function getDateRange(filter: TimeFilter): { start: Date; end: Date } {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  let start: Date;

  switch (filter) {
    case "today":
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      break;
    case "last_7_days":
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      break;
    case "last_30_days":
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      break;
    case "this_month":
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case "last_month":
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      end.setDate(0);
      break;
    case "this_quarter":
      const quarter = Math.floor(now.getMonth() / 3);
      start = new Date(now.getFullYear(), quarter * 3, 1);
      break;
    case "this_year":
      start = new Date(now.getFullYear(), 0, 1);
      break;
    case "all_time":
    default:
      start = new Date(2000, 0, 1);
      break;
  }
  return { start, end };
}
