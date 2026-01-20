export interface OnboardingModalProps {
  open: boolean;
  onClose?: () => void;
  onComplete: (projectId: string) => void;
  isFirstProject: boolean;
}

export interface OnboardingStepProps {
  value: any;
  onChange: (value: any) => void;
}

export interface OptionItem {
  id: string;
  name: string;
  description?: string;
}

export interface ToolItem extends OptionItem {
  iconName: string | null;
  customIcon?: boolean;
}

export interface PlatformItem extends ToolItem {}

export interface PaymentAppItem extends ToolItem {}

export interface OnboardingFormData {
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
  automationDescription: string;
}

export interface IconData {
  path: string;
  hex: string;
}
