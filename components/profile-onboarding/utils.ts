import type { ProfileOnboardingFormData } from "./types";

export function isProfileStepValid(
  step: number,
  formData: ProfileOnboardingFormData,
): boolean {
  switch (step) {
    case 1:
      return !!formData.fullName.trim();
    case 2:
      return !!formData.timezone;
    case 3: {
      const method = formData.payoutMethod;
      if (!method) return true; // skip allowed
      const d = formData.payoutDetails;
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
