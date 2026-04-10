"use client";

import { ToolsStep } from "./tools-step";
import { PlatformsStep } from "./platforms-step";
import { ContentFormatsStep } from "./content-formats-step";
import type { OnboardingFormData } from "../types";

interface WorkflowStepProps {
  formData: OnboardingFormData;
  toggleArrayItem: (field: keyof OnboardingFormData, itemId: string) => void;
  updateField: <K extends keyof OnboardingFormData>(
    field: K,
    value: OnboardingFormData[K]
  ) => void;
}

export function WorkflowStep({ formData, toggleArrayItem, updateField }: WorkflowStepProps) {
  return (
    <div className="space-y-6">
      <ToolsStep
        selectedTools={formData.selectedTools}
        otherToolText={formData.otherToolText}
        onToggleTool={(toolId) => toggleArrayItem("selectedTools", toolId)}
        onOtherTextChange={(text) => updateField("otherToolText", text)}
      />

      <div className="border-t border-[#E4E7EB]" />

      <PlatformsStep
        selectedPlatforms={formData.selectedPlatforms}
        otherPlatformText={formData.otherPlatformText}
        onTogglePlatform={(platformId) => toggleArrayItem("selectedPlatforms", platformId)}
        onOtherTextChange={(text) => updateField("otherPlatformText", text)}
      />

      <div className="border-t border-[#E4E7EB]" />

      <ContentFormatsStep
        selectedFormats={formData.selectedFormats}
        onToggleFormat={(formatId) => toggleArrayItem("selectedFormats", formatId)}
      />
    </div>
  );
}
