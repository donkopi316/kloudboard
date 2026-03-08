export interface ProfileOnboardingModalProps {
  open: boolean;
  onComplete: (projectId?: string) => void;
  isInvitedUser: boolean;
}

export interface DayAvailability {
  enabled: boolean;
  start: string;
  end: string;
}

export type PayoutMethod = "ach" | "paypal" | "venmo" | "cashapp";

export interface PayoutDetails {
  accountHolderName?: string;
  routingNumber?: string;
  accountNumber?: string;
  confirmAccountNumber?: string;
  paypalEmail?: string;
  venmoPhone?: string;
  cashTag?: string;
}

export interface ProfileOnboardingFormData {
  firstName: string;
  lastName: string;
  avatarFile: File | null;
  avatarPreview: string | null;
  timezone: string;
  role: string;
  teamSize: string;
  useCase: string;
  availability: Record<string, DayAvailability>;
  payoutMethod: PayoutMethod | null;
  payoutDetails: PayoutDetails;
}

export interface ProfileStepProps {
  formData: ProfileOnboardingFormData;
  updateField: <K extends keyof ProfileOnboardingFormData>(
    field: K,
    value: ProfileOnboardingFormData[K],
  ) => void;
}
