import { useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { DEFAULT_AVAILABILITY } from "./config";
import type { ProfileOnboardingFormData } from "./types";

export function useProfileOnboardingForm() {
  const { user } = useAuth();

  const [formData, setFormData] = useState<ProfileOnboardingFormData>(() => ({
    fullName: user?.user_metadata?.full_name || "",
    avatarFile: null,
    avatarPreview: null,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    role: "",
    teamSize: "",
    useCase: "",
    availability: { ...DEFAULT_AVAILABILITY },
    payoutMethod: null,
    payoutDetails: {},
  }));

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
