"use client";

import * as React from "react";
import { Check, Plus, Loader2, Search, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";

export interface ComboboxOption {
  value: string;
  label: string;
  color?: string;
}

interface CreatableComboboxProps {
  options: ComboboxOption[];
  value?: string | string[];
  onValueChange: (value: string | string[]) => void;
  onCreate: (name: string) => Promise<ComboboxOption | null>;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  createText?: string;
  disabled?: boolean;
  className?: string;
  multiple?: boolean;
  renderValue?: (selected: ComboboxOption[], remove: (value: string) => void) => React.ReactNode;
}

export function CreatableCombobox({
  options,
  value,
  onValueChange,
  onCreate,
  placeholder = "Select...",
  searchPlaceholder = "Search or create...",
  emptyText = "No results found",
  createText = "Create",
  disabled,
  className,
  multiple = false,
  renderValue,
}: CreatableComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [portalContainer, setPortalContainer] = React.useState<HTMLElement | undefined>(undefined);

  React.useLayoutEffect(() => {
    if (!open) {
      setPortalContainer(undefined);
      return;
    }
    const dialog = triggerRef.current?.closest('[role="dialog"]');
    setPortalContainer(dialog instanceof HTMLElement ? dialog : undefined);
  }, [open]);

  const selectedValues = React.useMemo<string[]>(() => {
    if (Array.isArray(value)) {
      return value;
    }
    return value ? [value] : [];
  }, [value]);

  const selectedOptions = selectedValues
    .map((selectedValue) => options.find((opt) => opt.value === selectedValue))
    .filter((opt): opt is ComboboxOption => !!opt);

  const filteredOptions = options.filter((opt) =>
    opt.label.toLowerCase().includes(search.toLowerCase())
  );

  const exactMatch = options.some(
    (opt) => opt.label.toLowerCase() === search.toLowerCase()
  );

  const canCreate = search.trim() && !exactMatch;

  const handleCreate = async () => {
    if (!search.trim() || creating) return;

    setCreating(true);
    try {
      const newOption = await onCreate(search.trim());
      if (newOption) {
        if (multiple) {
          onValueChange([...selectedValues, newOption.value]);
        } else {
          onValueChange(newOption.value);
        }
        setSearch("");
        setOpen(false);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && canCreate && !creating) {
      e.preventDefault();
      handleCreate();
    }
  };

  const handleRemoveValue = (removeValue: string) => {
    if (!multiple) return;
    const nextValues = selectedValues.filter((val) => val !== removeValue);
    onValueChange(nextValues);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "flex h-10 w-full min-w-0 items-center gap-2 rounded-lg border border-[#E4E7EB] bg-white px-3.5 py-2 text-sm text-gray-900 shadow-sm transition-all duration-200 ring-offset-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
        >
          <div className="min-w-0 flex-1 overflow-hidden text-left">
            {selectedOptions.length > 0 ? (
              renderValue ? (
                <div className="min-w-0">{renderValue(selectedOptions, handleRemoveValue)}</div>
              ) : multiple ? (
                <span className="flex min-w-0 max-h-10 flex-wrap gap-1 overflow-y-auto">
                  {selectedOptions.map((option) => (
                    <span
                      key={option.value}
                      className="inline-flex max-w-full min-w-0 items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700"
                    >
                      <span className="min-w-0 truncate">{option.label}</span>
                    </span>
                  ))}
                </span>
              ) : (
                <span className="flex max-w-full items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                  <span className="min-w-0 truncate">{selectedOptions[0]?.label}</span>
                </span>
              )
            ) : (
              <span className="block min-w-0 truncate text-left text-[#9CA3AF]">{placeholder}</span>
            )}
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        container={portalContainer}
        className="flex max-h-[min(320px,55vh)] min-w-(--radix-popover-trigger-width) w-[max(var(--radix-popover-trigger-width),16rem)] max-w-[min(100vw-1.5rem,22rem)] flex-col overflow-hidden border-[#E4E7EB] bg-white p-0 shadow-lg"
        align="start"
        onWheel={(e) => e.stopPropagation()}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          queueMicrotask(() => searchInputRef.current?.focus());
        }}
      >
        <Command
          shouldFilter={false}
          className="flex h-auto min-h-0 flex-1 flex-col overflow-hidden bg-white"
        >
          <div className="min-w-0 shrink-0 border-b border-[#E4E7EB] p-2">
            <div className="relative z-10 min-w-0">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-gray-400"
                aria-hidden
              />
              <Input
                ref={searchInputRef}
                placeholder={searchPlaceholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  handleKeyDown(e);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="relative z-10 h-9 min-w-0 bg-gray-50 pl-9"
                autoComplete="off"
              />
            </div>
          </div>
          <CommandList
            className="min-h-0 max-h-[min(220px,45vh)] flex-1 overflow-y-auto overflow-x-auto overscroll-contain p-1 [scrollbar-gutter:stable]"
            onWheel={(e) => e.stopPropagation()}
          >
            {options.length === 0 && !search.trim() && (
              <div className="py-3 px-2 text-center">
                <p className="text-sm text-gray-500">No items yet</p>
                <p className="text-xs text-gray-400 mt-0.5">Type and press Enter to create</p>
              </div>
            )}
            {filteredOptions.length === 0 && search.trim() && !canCreate && (
              <CommandEmpty className="py-3 text-center text-sm text-gray-500">{emptyText}</CommandEmpty>
            )}
            {filteredOptions.length > 0 && (
              <CommandGroup className="p-0 min-w-full w-max overflow-visible">
                {filteredOptions.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={option.value}
                    onSelect={() => {
                      if (multiple) {
                        const exists = selectedValues.includes(option.value);
                        const nextValues = exists
                          ? selectedValues.filter((val) => val !== option.value)
                          : [...selectedValues, option.value];
                        onValueChange(nextValues);
                        if (!exists) {
                          setSearch("");
                        }
                      } else {
                        onValueChange(option.value);
                        setSearch("");
                        setOpen(false);
                      }
                    }}
                    className={cn(
                      "rounded-md cursor-pointer transition-colors px-2 py-2 min-w-full w-max justify-start",
                      selectedValues.includes(option.value)
                        ? "bg-[#ebebf0] font-medium"
                        : "hover:bg-[#ebebf0]"
                    )}
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4 shrink-0",
                        selectedValues.includes(option.value) ? "opacity-100" : "opacity-0"
                      )}
                    />
                    <span className="whitespace-nowrap pr-1" title={option.label}>
                      {option.label}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {canCreate && (
              <CommandItem
                onSelect={handleCreate}
                className="min-w-full w-max rounded-md cursor-pointer text-primary hover:bg-[#ebebf0] px-2 py-1.5 mt-1 border-t border-[#E4E7EB] pt-2 justify-start"
              >
                {creating ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin shrink-0" />
                ) : (
                  <Plus className="mr-2 h-4 w-4 shrink-0" />
                )}
                <span className="whitespace-nowrap pr-1" title={search}>{`${createText} "${search}"`}</span>
              </CommandItem>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
