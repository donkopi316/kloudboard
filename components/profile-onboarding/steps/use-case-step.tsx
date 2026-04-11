"use client";

import { cn } from "@/lib/utils";
import { CreditCard, Workflow, Users2, LayoutGrid } from "lucide-react";
import { USE_CASE_OPTIONS } from "../config";
import type { ProfileStepProps } from "../types";

const USE_CASE_ICONS = {
  payments: CreditCard,
  workflow: Workflow,
  collaboration: Users2,
  all: LayoutGrid,
} as const;

export function UseCaseStep({ formData, updateField }: ProfileStepProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-gray-900">
          What will you use kloudboard for?
        </h3>
        <p className="text-sm text-gray-500">
          Pick your primary use case
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {USE_CASE_OPTIONS.map((option) => {
          const Icon = USE_CASE_ICONS[option.id];
          const isSelected = formData.useCase === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => updateField("useCase", option.id)}
              className={cn(
                "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all",
                isSelected
                  ? "border-gray-900 bg-gray-50 ring-1 ring-gray-900"
                  : "border-[#E4E7EB] bg-white hover:border-gray-300 hover:bg-gray-50/50",
              )}
            >
              <div
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-lg",
                  isSelected ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-500",
                )}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-900">{option.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{option.description}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
