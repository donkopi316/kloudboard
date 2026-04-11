"use client";

import { useState, useMemo } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DAYS_OF_WEEK, TIME_OPTIONS } from "../config";
import { TIMEZONE_OPTIONS } from "./timezone-data";
import type { ProfileStepProps, DayAvailability } from "../types";

interface AvailabilityStepProps extends ProfileStepProps {
  hideTimezone?: boolean;
}

function TimeSelect({
  value,
  onValueChange,
  className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
}) {
  const label = TIME_OPTIONS.find((t) => t.value === value)?.label || value;
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger className={cn("h-8 text-xs w-[100px] border-[#E4E7EB]", className)}>
        <SelectValue>{label}</SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-48 data-[state=closed]:!animate-none">
        {TIME_OPTIONS.map((t) => (
          <SelectItem key={t.value} value={t.value} className="text-xs">
            {t.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function AvailabilityStep({ formData, updateField, hideTimezone }: AvailabilityStepProps) {
  const [tzOpen, setTzOpen] = useState(false);

  const selectedTzLabel = useMemo(() => {
    const match = TIMEZONE_OPTIONS.find((tz) => tz.value === formData.timezone);
    return match?.label || formData.timezone;
  }, [formData.timezone]);

  const updateDay = (dayKey: string, updates: Partial<DayAvailability>) => {
    const newAvailability = {
      ...formData.availability,
      [dayKey]: { ...formData.availability[dayKey], ...updates },
    };
    updateField("availability", newAvailability);
  };

  return (
    <div className="space-y-5">
      {!hideTimezone && (
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-gray-500">
            Timezone
          </label>
          <Popover open={tzOpen} onOpenChange={setTzOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                role="combobox"
                aria-expanded={tzOpen}
                className="w-full justify-between h-10 rounded-lg border-[#E4E7EB] bg-white px-3 text-sm font-normal hover:bg-white"
              >
                <span className="truncate text-gray-700">
                  {selectedTzLabel}
                </span>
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
                  <CommandEmpty className="py-3 text-center text-xs text-gray-400">No timezone found.</CommandEmpty>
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
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">
          Working hours
        </label>
        <div className="border border-[#E4E7EB] rounded-lg overflow-hidden divide-y divide-[#E4E7EB]">
          {DAYS_OF_WEEK.map(({ key, short }) => {
            const day = formData.availability[key];
            return (
              <div
                key={key}
                className="flex items-center gap-3 px-3 py-2 bg-white"
              >
                <Switch
                  checked={day.enabled}
                  onCheckedChange={(checked) =>
                    updateDay(key, { enabled: checked })
                  }
                  className="scale-90"
                />
                <span
                  className={cn(
                    "w-8 text-xs font-medium",
                    day.enabled ? "text-gray-700" : "text-gray-400",
                  )}
                >
                  {short}
                </span>
                {day.enabled ? (
                  <div className="flex items-center gap-1.5 flex-1">
                    <TimeSelect
                      value={day.start}
                      onValueChange={(v) => updateDay(key, { start: v })}
                    />
                    <span className="text-[10px] text-gray-300">&ndash;</span>
                    <TimeSelect
                      value={day.end}
                      onValueChange={(v) => updateDay(key, { end: v })}
                    />
                  </div>
                ) : (
                  <span className="text-xs text-gray-300 flex-1">Off</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
