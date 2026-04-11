"use client";

import * as React from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Command as CommandPrimitive } from "cmdk";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

/** Convert a 2-letter country code to its flag emoji. */
function countryFlag(code: string): string {
  const upper = code.toUpperCase();
  if (upper.length !== 2) return "";
  const offset = 0x1f1e6 - 65;
  return String.fromCodePoint(
    upper.charCodeAt(0) + offset,
    upper.charCodeAt(1) + offset,
  );
}

interface CountryOption {
  code: string;
  name: string;
  dialCode?: string;
}

interface CountryComboboxProps {
  options: readonly CountryOption[];
  value: string;
  onValueChange: (code: string) => void;
  placeholder?: string;
  className?: string;
  id?: string;
}

export function CountryCombobox({
  options,
  value,
  onValueChange,
  placeholder = "Select country",
  className,
  id,
}: CountryComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const selected = options.find((o) => o.code === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full justify-between h-10 rounded-lg border-[#E4E7EB] bg-white px-3 text-sm font-normal hover:bg-gray-50 shadow-sm",
            !selected && "text-muted-foreground",
            className,
          )}
        >
          {selected ? (
            <span className="flex items-center gap-2 truncate">
              <span className="text-base leading-none">{countryFlag(selected.code)}</span>
              <span className="text-gray-900">{selected.name}</span>
              {selected.dialCode && (
                <span className="text-gray-400 text-xs font-mono">+{selected.dialCode}</span>
              )}
            </span>
          ) : (
            placeholder
          )}
          <ChevronDown className={cn("ml-2 h-3.5 w-3.5 shrink-0 text-gray-400 transition-transform duration-200", open && "rotate-180")} />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[--radix-popover-trigger-width] p-0 rounded-xl border border-[#E4E7EB] shadow-xl overflow-hidden bg-white"
        align="start"
        sideOffset={4}
      >
        <CommandPrimitive className="flex flex-col">
          {/* Search */}
          <div className="flex items-center gap-2 px-3 py-2.5 border-b border-[#E4E7EB]">
            <Search className="h-3.5 w-3.5 text-gray-400 shrink-0" />
            <CommandPrimitive.Input
              placeholder="Search country or dial code..."
              className="flex-1 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 outline-none"
            />
          </div>

          {/* List */}
          <CommandPrimitive.List className="max-h-[280px] overflow-y-auto overscroll-contain py-1">
            <CommandPrimitive.Empty className="py-10 text-center text-sm text-gray-400">
              No country found.
            </CommandPrimitive.Empty>

            {options.map((option) => {
              const isActive = value === option.code;
              return (
                <CommandPrimitive.Item
                  key={option.code}
                  value={`${option.name} ${option.code} +${option.dialCode || ""}`}
                  onSelect={() => {
                    onValueChange(option.code);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex items-center gap-3 mx-1 px-2.5 py-2 text-sm cursor-pointer rounded-lg transition-colors",
                    "data-[selected=true]:bg-gray-50",
                    isActive && "bg-gray-900/[0.03]",
                  )}
                >
                  <span className="text-base leading-none shrink-0">{countryFlag(option.code)}</span>
                  <span className={cn(
                    "flex-1 truncate",
                    isActive ? "font-medium text-gray-900" : "text-gray-700",
                  )}>
                    {option.name}
                  </span>
                  {option.dialCode && (
                    <span className={cn(
                      "text-[11px] font-mono tabular-nums shrink-0 min-w-[36px] text-right",
                      isActive ? "text-gray-500" : "text-gray-400",
                    )}>
                      +{option.dialCode}
                    </span>
                  )}
                  <div className="w-4 shrink-0 flex items-center justify-center">
                    {isActive && <Check className="h-3.5 w-3.5 text-gray-900" />}
                  </div>
                </CommandPrimitive.Item>
              );
            })}
          </CommandPrimitive.List>
        </CommandPrimitive>
      </PopoverContent>
    </Popover>
  );
}
