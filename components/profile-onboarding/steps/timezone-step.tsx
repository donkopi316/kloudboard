"use client";

import { useState, useMemo } from "react";
import { Check, ChevronsUpDown, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { ProfileStepProps } from "../types";

const COMMON_TIMEZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
  "America/Toronto",
  "America/Vancouver",
  "America/Mexico_City",
  "America/Sao_Paulo",
  "America/Argentina/Buenos_Aires",
  "America/Bogota",
  "America/Lima",
  "America/Santiago",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Madrid",
  "Europe/Rome",
  "Europe/Amsterdam",
  "Europe/Stockholm",
  "Europe/Oslo",
  "Europe/Copenhagen",
  "Europe/Helsinki",
  "Europe/Warsaw",
  "Europe/Bucharest",
  "Europe/Athens",
  "Europe/Istanbul",
  "Europe/Moscow",
  "Europe/Lisbon",
  "Europe/Dublin",
  "Europe/Zurich",
  "Europe/Vienna",
  "Europe/Prague",
  "Europe/Budapest",
  "Africa/Cairo",
  "Africa/Lagos",
  "Africa/Johannesburg",
  "Africa/Nairobi",
  "Africa/Casablanca",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Asia/Kolkata",
  "Asia/Colombo",
  "Asia/Dhaka",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Shanghai",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Asia/Hong_Kong",
  "Asia/Taipei",
  "Asia/Jakarta",
  "Asia/Manila",
  "Asia/Karachi",
  "Asia/Tehran",
  "Australia/Sydney",
  "Australia/Melbourne",
  "Australia/Perth",
  "Australia/Brisbane",
  "Pacific/Auckland",
  "Pacific/Fiji",
];

const detectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

function formatTimezone(tz: string): { label: string; offset: string; city: string } {
  try {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      timeZoneName: "shortOffset",
    });
    const parts = formatter.formatToParts(now);
    const offset = parts.find((p) => p.type === "timeZoneName")?.value || "";
    const city = tz.split("/").pop()?.replace(/_/g, " ") || tz;
    return { label: `${city} (${offset})`, offset, city };
  } catch {
    const city = tz.split("/").pop()?.replace(/_/g, " ") || tz;
    return { label: tz, offset: "", city };
  }
}

function formatCurrentTime(tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      weekday: "short",
      month: "short",
      day: "numeric",
    }).format(new Date());
  } catch {
    return "";
  }
}

const TIMEZONE_OPTIONS = (() => {
  const allTzIds = COMMON_TIMEZONES.includes(detectedTimezone)
    ? COMMON_TIMEZONES
    : [detectedTimezone, ...COMMON_TIMEZONES];

  return allTzIds.map((tz) => {
    const { label, offset, city } = formatTimezone(tz);
    return {
      value: tz,
      label,
      offset,
      city,
      searchText: `${tz} ${city} ${offset}`.toLowerCase(),
      isDetected: tz === detectedTimezone,
    };
  });
})();

export function TimezoneStep({ formData, updateField }: ProfileStepProps) {
  const [tzOpen, setTzOpen] = useState(false);

  const selectedTzLabel = useMemo(() => {
    const match = TIMEZONE_OPTIONS.find((tz) => tz.value === formData.timezone);
    return match?.label || formData.timezone;
  }, [formData.timezone]);

  const currentTime = useMemo(() => formatCurrentTime(formData.timezone), [formData.timezone]);

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-gray-900">
          What's your timezone?
        </h3>
        <p className="text-sm text-gray-500">
          Used for scheduling and availability
        </p>
      </div>

      {/* Current timezone card */}
      <div className="rounded-xl border border-[#E4E7EB] bg-gray-50 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-900 text-white">
            <Globe className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">
              {selectedTzLabel}
            </p>
            {currentTime && (
              <p className="text-xs text-gray-500 mt-0.5">
                {currentTime}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Timezone selector */}
      <Popover open={tzOpen} onOpenChange={setTzOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={tzOpen}
            className="w-full justify-between h-10 rounded-lg border-[#E4E7EB] bg-white px-3.5 text-sm font-normal hover:bg-white"
          >
            <span className="text-gray-500">Change timezone...</span>
            <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[--radix-popover-trigger-width] p-0 rounded-lg border-[#E4E7EB] bg-white shadow-lg"
          align="start"
        >
          <Command className="rounded-lg bg-white [&_[cmdk-input-wrapper]]:border-[#E4E7EB]">
            <CommandInput placeholder="Search timezone..." />
            <CommandList className="max-h-[220px] p-1">
              <CommandEmpty className="py-3 text-center text-xs text-gray-400">
                No timezone found.
              </CommandEmpty>
              <CommandGroup>
                {TIMEZONE_OPTIONS.map((tz) => (
                  <CommandItem
                    key={tz.value}
                    value={tz.searchText}
                    onSelect={() => {
                      updateField("timezone", tz.value);
                      setTzOpen(false);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between rounded-md py-1.5 pl-2.5 pr-2.5 text-sm text-gray-700 data-[selected=true]:bg-gray-50"
                  >
                    <span>{tz.label}</span>
                    <Check
                      className={cn(
                        "h-3.5 w-3.5 shrink-0 text-gray-900",
                        formData.timezone === tz.value
                          ? "opacity-100"
                          : "opacity-0",
                      )}
                    />
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
