import { useState } from "react";
import type { OnboardingFormData } from "./types";

export function useOnboardingForm() {
  const [formData, setFormData] = useState<OnboardingFormData>({
    projectName: "",
    usageType: "",
    teamSize: "",
    selectedTools: [],
    otherToolText: "",
    selectedPlatforms: [],
    otherPlatformText: "",
    selectedFormats: [],
    paymentMethod: "",
    selectedPaymentApps: [],
    automationDescription: "",
  });

  const updateField = <K extends keyof OnboardingFormData>(
    field: K,
    value: OnboardingFormData[K]
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const toggleArrayItem = (field: keyof OnboardingFormData, itemId: string) => {
    setFormData((prev) => {
      const currentArray = prev[field] as string[];
      const newArray = currentArray.includes(itemId)
        ? currentArray.filter((id) => id !== itemId)
        : [...currentArray, itemId];
      return { ...prev, [field]: newArray };
    });
  };

  return {
    formData,
    updateField,
    toggleArrayItem,
  };
}
