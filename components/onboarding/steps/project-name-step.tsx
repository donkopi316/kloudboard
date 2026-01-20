

import { Input } from "@/components/ui/input";
import type { OnboardingStepProps } from "../types";

export function ProjectNameStep({ value, onChange }: OnboardingStepProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-gray-900">
          What's your project name?
        </h3>
      </div>

      <div className="space-y-2">
        <Input
          placeholder="e.g., My Awesome Project"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoFocus
          className="h-11 text-base border-gray-200 rounded-lg text-gray-900 placeholder-gray-400 focus:border-[#2463EB] focus:ring-[#2463EB]"
        />
      </div>
    </div>
  );
}
