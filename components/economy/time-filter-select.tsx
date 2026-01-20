"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type TimeFilter = "this_month" | "last_month" | "this_quarter" | "this_year" | "all_time";

interface TimeFilterSelectProps {
  value: TimeFilter;
  onChange: (value: TimeFilter) => void;
}

export function TimeFilterSelect({ value, onChange }: TimeFilterSelectProps) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as TimeFilter)}>
      <SelectTrigger className="w-[130px] h-9 text-sm">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="this_month">This Month</SelectItem>
        <SelectItem value="last_month">Last Month</SelectItem>
        <SelectItem value="this_quarter">This Quarter</SelectItem>
        <SelectItem value="this_year">This Year</SelectItem>
        <SelectItem value="all_time">All Time</SelectItem>
      </SelectContent>
    </Select>
  );
}

export function getDateRange(filter: TimeFilter): { start: Date; end: Date } {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  let start: Date;
  
  switch (filter) {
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
