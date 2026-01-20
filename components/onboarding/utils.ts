import * as simpleIcons from 'simple-icons';
import { CUSTOM_ICONS } from './config';
import type { IconData } from './types';

export function getIcon(iconName: string | null, customIcon?: boolean): IconData | null {
  if (!iconName) return null;
  
  if (customIcon && CUSTOM_ICONS[iconName]) {
    return { path: CUSTOM_ICONS[iconName], hex: "000000" };
  }
  
  const iconKey = `si${iconName.charAt(0).toUpperCase()}${iconName.slice(1)}` as keyof typeof simpleIcons;
  return simpleIcons[iconKey] as IconData | undefined || null;
}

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
    paymentMethod: string;
    selectedPaymentApps: string[];
  }
): boolean {
  switch (step) {
    case 1:
      return !!formData.projectName;
    case 2:
      return !!formData.usageType;
    case 3:
      return !!formData.teamSize;
    case 4:
      return formData.selectedTools.length > 0 && 
             (!formData.selectedTools.includes("other") || !!formData.otherToolText.trim());
    case 5:
      return formData.selectedPlatforms.length > 0 && 
             (!formData.selectedPlatforms.includes("other") || !!formData.otherPlatformText.trim());
    case 6:
      return formData.selectedFormats.length > 0;
    case 7:
      return !!formData.paymentMethod && 
             (formData.paymentMethod !== "manual" || formData.selectedPaymentApps.length > 0);
    default:
      return false;
  }
}
