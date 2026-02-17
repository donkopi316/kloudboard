"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { useProfileOnboardingForm } from "./use-profile-onboarding-form";
import { ProfileOnboardingHeader } from "./profile-onboarding-header";
import { ProfileOnboardingFooter } from "./profile-onboarding-footer";
import { ProfileStep } from "./steps/profile-step";
import { AvailabilityStep } from "./steps/availability-step";
import { BankDetailsStep } from "./steps/bank-details-step";
import { isProfileStepValid } from "./utils";
import type { ProfileOnboardingModalProps } from "./types";

export function ProfileOnboardingModal({
  open,
  onComplete,
}: ProfileOnboardingModalProps) {
  const [step, setStep] = useState(1);
  const { formData, updateField } = useProfileOnboardingForm();

  const handleNext = () => {
    if (step < 3) {
      setStep((prev) => prev + 1);
    } else {
      onComplete();
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep((prev) => prev - 1);
    }
  };

  const renderStep = () => {
    switch (step) {
      case 1:
        return <ProfileStep formData={formData} updateField={updateField} />;
      case 2:
        return (
          <AvailabilityStep formData={formData} updateField={updateField} />
        );
      case 3:
        return <BankDetailsStep formData={formData} updateField={updateField} />;
      default:
        return null;
    }
  };

  if (!open) return null;

  const currentStepValid = isProfileStepValid(step, formData);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70" />

      <div
        className="relative w-full max-w-md mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <Card className="shadow-xl border-0 bg-white rounded-2xl overflow-hidden">
          <ProfileOnboardingHeader currentStep={step} />

          <CardContent className="px-6 pb-6">
            {renderStep()}
          </CardContent>

          <ProfileOnboardingFooter
            currentStep={step}
            loading={false}
            isStepValid={currentStepValid}
            onBack={handleBack}
            onNext={handleNext}
            onSkip={step === 3 ? onComplete : undefined}
          />
        </Card>
      </div>
    </div>
  );
}
