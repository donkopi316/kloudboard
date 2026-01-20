

import { USAGE_TYPE_OPTIONS } from "../config";
import type { OnboardingStepProps } from "../types";

export function UsageTypeStep({ value, onChange }: OnboardingStepProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-gray-900">
          What describes you best?
        </h3>
        <p className="text-base text-gray-600">
          This helps us personalize your experience
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {USAGE_TYPE_OPTIONS.map((option) => {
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
                    ? "bg-[#2463EB] border-0"
                    : "bg-white border border-gray-200 hover:border-gray-300"
                }
              `}
            >
              <div className="flex flex-col items-start space-y-1">
                <span
                  className={`text-base font-semibold ${
                    isSelected ? "text-white" : "text-gray-900"
                  }`}
                >
                  {option.name}
                </span>
                <span
                  className={`text-sm ${
                    isSelected
                      ? "text-white/80"
                      : "text-gray-500"
                  }`}
                >
                  {option.description}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
