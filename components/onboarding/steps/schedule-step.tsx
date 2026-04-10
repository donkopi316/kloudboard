"use client";

import { AvailabilityStep } from "@/components/profile-onboarding/steps/availability-step";
import type { ProfileOnboardingFormData } from "@/components/profile-onboarding/types";

interface ScheduleStepProps {
  formData: ProfileOnboardingFormData;
  updateField: <K extends keyof ProfileOnboardingFormData>(
    field: K,
    value: ProfileOnboardingFormData[K]
  ) => void;
}

export function ScheduleStep({ formData, updateField }: ScheduleStepProps) {
  return <AvailabilityStep formData={formData} updateField={updateField} hideTimezone />;
}
