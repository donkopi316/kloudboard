"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { invalidateOnboardingChecklist } from "@/components/onboarding-checklist/use-onboarding-checklist";
import { useProfileOnboardingForm } from "./use-profile-onboarding-form";
import { ProfileOnboardingHeader } from "./profile-onboarding-header";
import { ProfileOnboardingFooter } from "./profile-onboarding-footer";
import { ProfileOnboardingService } from "./profile-onboarding-service";
import { ProfileStep } from "./steps/profile-step";
import { AvailabilityStep } from "./steps/availability-step";
import { BankDetailsStep } from "./steps/bank-details-step";
import { isProfileStepValid } from "./utils";
import { DIRECT_SIGNUP_STEPS, INVITED_USER_STEPS } from "./config";
// Project onboarding steps (for direct signup merged flow)
import { ProjectNameStep } from "@/components/onboarding/steps/project-name-step";
import { UsageTypeStep } from "@/components/onboarding/steps/usage-type-step";
import { TeamSizeStep as ProjectTeamSizeStep } from "@/components/onboarding/steps/team-size-step";
import { ToolsStep } from "@/components/onboarding/steps/tools-step";
import { PlatformsStep } from "@/components/onboarding/steps/platforms-step";
import { ContentFormatsStep } from "@/components/onboarding/steps/content-formats-step";
import { PaymentMethodStep } from "@/components/onboarding/steps/payment-method-step";
import { OnboardingService } from "@/components/onboarding/onboarding-service";
import { useOnboardingForm } from "@/components/onboarding/use-onboarding-form";
import type { ProfileOnboardingModalProps } from "./types";

export function ProfileOnboardingModal({
  open,
  onComplete,
  isInvitedUser,
}: ProfileOnboardingModalProps) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const { formData: profileData, updateField: updateProfileField } = useProfileOnboardingForm();
  const { formData: projectData, updateField: updateProjectField, toggleArrayItem } = useOnboardingForm();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const totalSteps = isInvitedUser ? INVITED_USER_STEPS : DIRECT_SIGNUP_STEPS;

  // For direct signup: steps 1-2 are profile, steps 3-9 are project
  const isProjectSection = !isInvitedUser && step > 2;

  const headerTitle = isProjectSection ? "Create your first project" : "Set up your profile";

  const handleNext = async () => {
    if (step < totalSteps) {
      setStep((prev) => prev + 1);
    } else {
      await handleComplete();
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep((prev) => prev - 1);
    }
  };

  const handleComplete = async () => {
    setLoading(true);
    try {
      // Save profile data
      const profileService = new ProfileOnboardingService();
      await profileService.saveProfileOnboarding(profileData, isInvitedUser);
      await invalidateOnboardingChecklist(queryClient);

      if (isInvitedUser) {
        onComplete();
      } else {
        // Direct signup: also create project
        const onboardingService = new OnboardingService();
        const projectId = await onboardingService.createProject(projectData, true);
        toast({
          title: "You're all set!",
          description: "Your profile and project are ready.",
        });
        onComplete(projectId);
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    if (isInvitedUser) {
      // Invited: 1=name+avatar, 2=timezone+availability, 3=bank details
      switch (step) {
        case 1:
          return <ProfileStep formData={profileData} updateField={updateProfileField} />;
        case 2:
          return <AvailabilityStep formData={profileData} updateField={updateProfileField} />;
        case 3:
          return <BankDetailsStep formData={profileData} updateField={updateProfileField} />;
        default:
          return null;
      }
    }

    // Direct signup: 1=name, 2=timezone/availability, 3-9=project steps
    switch (step) {
      case 1:
        return <ProfileStep formData={profileData} updateField={updateProfileField} />;
      case 2:
        return <AvailabilityStep formData={profileData} updateField={updateProfileField} />;
      case 3:
        return (
          <ProjectNameStep
            value={projectData.projectName}
            onChange={(value: string) => updateProjectField("projectName", value)}
          />
        );
      case 4:
        return (
          <UsageTypeStep
            value={projectData.usageType}
            onChange={(value: string) => updateProjectField("usageType", value)}
          />
        );
      case 5:
        return (
          <ProjectTeamSizeStep
            value={projectData.teamSize}
            onChange={(value: string) => updateProjectField("teamSize", value)}
          />
        );
      case 6:
        return (
          <ToolsStep
            selectedTools={projectData.selectedTools}
            otherToolText={projectData.otherToolText}
            onToggleTool={(toolId: string) => toggleArrayItem("selectedTools", toolId)}
            onOtherTextChange={(text: string) => updateProjectField("otherToolText", text)}
          />
        );
      case 7:
        return (
          <PlatformsStep
            selectedPlatforms={projectData.selectedPlatforms}
            otherPlatformText={projectData.otherPlatformText}
            onTogglePlatform={(platformId: string) => toggleArrayItem("selectedPlatforms", platformId)}
            onOtherTextChange={(text: string) => updateProjectField("otherPlatformText", text)}
          />
        );
      case 8:
        return (
          <ContentFormatsStep
            selectedFormats={projectData.selectedFormats}
            onToggleFormat={(formatId: string) => toggleArrayItem("selectedFormats", formatId)}
          />
        );
      case 9:
        return (
          <PaymentMethodStep
            paymentMethod={projectData.paymentMethod}
            selectedPaymentApps={projectData.selectedPaymentApps}
            automationDescription={projectData.automationDescription}
            onPaymentMethodChange={(method: string) => updateProjectField("paymentMethod", method)}
            onTogglePaymentApp={(appId: string) => toggleArrayItem("selectedPaymentApps", appId)}
            onAutomationDescriptionChange={(text: string) => updateProjectField("automationDescription", text)}
          />
        );
      default:
        return null;
    }
  };

  if (!open) return null;

  const currentStepValid = isProfileStepValid(step, profileData, projectData, isInvitedUser);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70" />

      <div
        className="relative w-full max-w-3xl mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <Card className="shadow-xl border-0 bg-white rounded-2xl overflow-hidden">
          <ProfileOnboardingHeader
            currentStep={step}
            totalSteps={totalSteps}
            title={headerTitle}
          />

          <CardContent className="px-6 pb-6">
            {renderStep()}
          </CardContent>

          <ProfileOnboardingFooter
            currentStep={step}
            totalSteps={totalSteps}
            loading={loading}
            isStepValid={currentStepValid}
            onBack={handleBack}
            onNext={handleNext}
            onSkip={isInvitedUser && step === totalSteps ? () => handleComplete() : undefined}
            lastStepLabel={isInvitedUser ? "Complete" : "Create Project"}
          />
        </Card>
      </div>
    </div>
  );
}
