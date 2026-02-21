"use client";

import { cn } from "@/lib/utils";
import { Users, Building2, Briefcase, UserCog } from "lucide-react";
import { ROLE_OPTIONS } from "../config";
import type { ProfileStepProps } from "../types";

const ROLE_ICONS = {
  creator: Users,
  agency: Building2,
  brand: Briefcase,
  manager: UserCog,
} as const;

export function RoleStep({ formData, updateField }: ProfileStepProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-gray-900">
          What best describes you?
        </h3>
        <p className="text-sm text-gray-500">
          This helps us tailor your experience
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {ROLE_OPTIONS.map((option) => {
          const Icon = ROLE_ICONS[option.id];
          const isSelected = formData.role === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => updateField("role", option.id)}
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
