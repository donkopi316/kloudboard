

import { TEAM_SIZE_OPTIONS } from "../config";
import type { OnboardingStepProps } from "../types";

export function TeamSizeStep({ value, onChange }: OnboardingStepProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-gray-900">
          How big is your team?
        </h3>
        <p className="text-base text-gray-600">
          Select the option that best matches your team size
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {TEAM_SIZE_OPTIONS.map((option) => {
          const isSelected = value === option.id;
          return (
            <button
              key={option.id}
              onClick={() => onChange(option.id)}
              type="button"
              className={`
                h-auto p-4 rounded-lg text-left transition-all
                ${
                  isSelected
                    ? "bg-[#2463EB] border-0 text-white"
                    : "bg-white border border-gray-200 hover:border-gray-300 text-gray-900"
                }
              `}
            >
              <span className="text-base font-semibold">
                {option.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
