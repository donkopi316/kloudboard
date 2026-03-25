import { useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { DEFAULT_AVAILABILITY } from "./config";
import type { ProfileOnboardingFormData } from "./types";

export function useProfileOnboardingForm() {
  const { user } = useAuth();

  const [formData, setFormData] = useState<ProfileOnboardingFormData>(() => {
    const existingName = user?.user_metadata?.full_name || "";
    const parts = existingName.trim().split(/\s+/);
    const firstName = parts[0] || "";
    const lastName = parts.slice(1).join(" ") || "";
    return {
      firstName,
      lastName,
      avatarFile: null,
      avatarPreview: null,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      role: "",
      teamSize: "",
      useCase: "",
      availability: { ...DEFAULT_AVAILABILITY },
      payoutMethod: null,
      payoutDetails: {},
    };
  });

  const updateField = <K extends keyof ProfileOnboardingFormData>(
    field: K,
    value: ProfileOnboardingFormData[K],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  return {
    formData,
    updateField,
  };
}
