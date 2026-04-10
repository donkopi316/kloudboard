import { CUSTOM_ICONS } from "./config";
import type { IconData } from "./types";
import { getBrandIcon } from "@/lib/brand-icons";

export function getIcon(iconName: string | null, customIcon?: boolean): IconData | null {
  if (!iconName) return null;

  if (customIcon && CUSTOM_ICONS[iconName]) {
    return { path: CUSTOM_ICONS[iconName], hex: "000000" };
  }
  if (iconName === "mondaydotcom" && CUSTOM_ICONS.monday) {
    return { path: CUSTOM_ICONS.monday, hex: "ff3d57" };
  }

  return getBrandIcon(iconName) ?? null;
}

/**
 * Validates a step in the consolidated 4-step owner onboarding flow.
 * Step 1 (About you) validation is handled separately since it uses profile data.
 */
export function isStepValid(
  step: number,
  formData: {
    projectName: string;
    usageType: string;
    teamSize: string;
    selectedTools: string[];
    otherToolText: string;
    selectedPlatforms: string[];
    otherPlatformText: string;
    selectedFormats: string[];
  }
): boolean {
  switch (step) {
    // Step 1 (about you) and Step 2 (schedule) use profile data — validated in the modal
    case 1:
    case 2:
      return true;
    // Step 3: project name + usage type + team size
    case 3:
      return !!(formData.projectName.trim() && formData.usageType && formData.teamSize);
    // Step 4: tools + platforms + content formats
    case 4:
      return (
        formData.selectedTools.length > 0 &&
        (!formData.selectedTools.includes("other") || !!formData.otherToolText.trim()) &&
        formData.selectedPlatforms.length > 0 &&
        (!formData.selectedPlatforms.includes("other") || !!formData.otherPlatformText.trim()) &&
        formData.selectedFormats.length > 0
      );
    default:
      return false;
  }
}
