"use client";

import { cn } from "@/lib/utils";
import { TEAM_SIZE_OPTIONS } from "../config";
import type { ProfileStepProps } from "../types";

export function TeamSizeStep({ formData, updateField }: ProfileStepProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-gray-900">
          How big is your team?
        </h3>
        <p className="text-sm text-gray-500">
          We'll set up your workspace accordingly
        </p>
      </div>

      <div className="space-y-2">
        {TEAM_SIZE_OPTIONS.map((option) => {
          const isSelected = formData.teamSize === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => updateField("teamSize", option.id)}
              className={cn(
                "flex w-full items-center gap-4 rounded-xl border px-4 py-3.5 text-left transition-all",
                isSelected
                  ? "border-gray-900 bg-gray-50 ring-1 ring-gray-900"
                  : "border-[#E4E7EB] bg-white hover:border-gray-300 hover:bg-gray-50/50",
              )}
            >
              <div
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold",
                  isSelected
                    ? "bg-gray-900 text-white"
                    : "bg-gray-100 text-gray-600",
                )}
              >
                {option.label}
              </div>
              <p className="text-sm text-gray-600">{option.description}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
