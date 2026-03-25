import type { ProfileOnboardingFormData } from "./types";
import type { OnboardingFormData } from "@/components/onboarding/types";

export function isProfileStepValid(
  step: number,
  profileData: ProfileOnboardingFormData,
  projectData: OnboardingFormData | null,
  isInvitedUser: boolean,
): boolean {
  if (isInvitedUser) {
    // Invited: 1=name, 2=timezone+availability, 3=bank details (skippable)
    switch (step) {
      case 1:
        return !!profileData.firstName.trim() && !!profileData.lastName.trim();
      case 2:
        return !!profileData.timezone;
      case 3: {
        const method = profileData.payoutMethod;
        if (!method) return true; // skip allowed
        const d = profileData.payoutDetails;
        switch (method) {
          case "ach":
            return !!(
              d.accountHolderName?.trim() &&
              d.routingNumber?.trim()?.length === 9 &&
              d.accountNumber?.trim() &&
              d.confirmAccountNumber?.trim() &&
              d.accountNumber === d.confirmAccountNumber
            );
          case "paypal":
            return !!(d.paypalEmail?.trim() && d.paypalEmail.includes("@"));
          case "venmo":
            return !!d.venmoPhone?.trim();
          case "cashapp":
            return !!d.cashTag?.trim();
          default:
            return false;
        }
      }
      default:
        return false;
    }
  }

  // Direct signup: 1=name, 2=timezone/availability, 3-9=project steps
  if (!projectData) return false;

  switch (step) {
    case 1:
      return !!profileData.firstName.trim() && !!profileData.lastName.trim();
    case 2:
      return !!profileData.timezone;
    case 3:
      return !!projectData.projectName.trim();
    case 4:
      return !!projectData.usageType;
    case 5:
      return !!projectData.teamSize;
    case 6:
      return projectData.selectedTools.length > 0;
    case 7:
      return projectData.selectedPlatforms.length > 0;
    case 8:
      return projectData.selectedFormats.length > 0;
    case 9:
      return !!projectData.paymentMethod;
    default:
      return false;
  }
}
