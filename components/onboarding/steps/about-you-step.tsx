"use client";

import { useState, useMemo } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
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
import { ProfileStep } from "@/components/profile-onboarding/steps/profile-step";
import { TIMEZONE_OPTIONS } from "@/components/profile-onboarding/steps/timezone-data";
import type { ProfileOnboardingFormData } from "@/components/profile-onboarding/types";

interface AboutYouStepProps {
  formData: ProfileOnboardingFormData;
  updateField: <K extends keyof ProfileOnboardingFormData>(
    field: K,
    value: ProfileOnboardingFormData[K]
  ) => void;
}

export function AboutYouStep({ formData, updateField }: AboutYouStepProps) {
  const [tzOpen, setTzOpen] = useState(false);

  const selectedTzLabel = useMemo(() => {
    const match = TIMEZONE_OPTIONS.find((tz) => tz.value === formData.timezone);
    return match?.label || formData.timezone;
  }, [formData.timezone]);

  return (
    <div className="space-y-6">
      <ProfileStep formData={formData} updateField={updateField} />

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">Timezone</label>
        <Popover open={tzOpen} onOpenChange={setTzOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={tzOpen}
              className="w-full justify-between h-10 rounded-lg border-[#E4E7EB] bg-white px-3 text-sm font-normal hover:bg-white"
            >
              <span className="truncate text-gray-700">{selectedTzLabel}</span>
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
                          formData.timezone === tz.value ? "opacity-100" : "opacity-0"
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
    </div>
  );
}
