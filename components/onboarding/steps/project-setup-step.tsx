"use client";

import { Input } from "@/components/ui/input";
import { USAGE_TYPE_OPTIONS, TEAM_SIZE_OPTIONS } from "../config";
import type { OnboardingFormData } from "../types";

interface ProjectSetupStepProps {
  formData: OnboardingFormData;
  updateField: <K extends keyof OnboardingFormData>(
    field: K,
    value: OnboardingFormData[K]
  ) => void;
}

export function ProjectSetupStep({ formData, updateField }: ProjectSetupStepProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-gray-700">Project name</label>
        <Input
          placeholder="e.g., My Awesome Project"
          value={formData.projectName}
          onChange={(e) => updateField("projectName", e.target.value)}
          autoFocus
          className="h-10 text-sm border-[#E4E7EB] rounded-lg text-gray-900 placeholder-gray-400"
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium text-gray-700">What describes you best?</label>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {USAGE_TYPE_OPTIONS.map((option) => {
            const isSelected = formData.usageType === option.id;
            return (
              <button
                key={option.id}
                onClick={() => updateField("usageType", option.id)}
                type="button"
                className={`h-auto p-3 rounded-lg text-left transition-all ${
                  isSelected
                    ? "bg-gray-900 border-gray-900"
                    : "bg-white border border-gray-200 hover:border-gray-300"
                }`}
              >
                <span className={`text-sm font-semibold ${isSelected ? "text-white" : "text-gray-900"}`}>
                  {option.name}
                </span>
                {option.description && (
                  <span className={`block text-xs mt-0.5 ${isSelected ? "text-white/80" : "text-gray-500"}`}>
                    {option.description}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium text-gray-700">How big is your team?</label>
        <div className="grid grid-cols-2 gap-2">
          {TEAM_SIZE_OPTIONS.map((option) => {
            const isSelected = formData.teamSize === option.id;
            return (
              <button
                key={option.id}
                onClick={() => updateField("teamSize", option.id)}
                type="button"
                className={`h-auto p-3 rounded-lg text-left transition-all ${
                  isSelected
                    ? "bg-gray-900 border-gray-900 text-white"
                    : "bg-white border border-gray-200 hover:border-gray-300 text-gray-900"
                }`}
              >
                <span className="text-sm font-semibold">{option.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
