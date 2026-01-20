"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useOnboardingForm } from "./use-onboarding-form";
import { OnboardingService } from "./onboarding-service";
import { OnboardingHeader } from "./onboarding-header";
import { OnboardingFooter } from "./onboarding-footer";
import { ProjectNameStep } from "./steps/project-name-step";
import { UsageTypeStep } from "./steps/usage-type-step";
import { TeamSizeStep } from "./steps/team-size-step";
import { ToolsStep } from "./steps/tools-step";
import { PlatformsStep } from "./steps/platforms-step";
import { ContentFormatsStep } from "./steps/content-formats-step";
import { PaymentMethodStep } from "./steps/payment-method-step";
import { isStepValid } from "./utils";
import type { OnboardingModalProps } from "./types";

export function OnboardingModal({
  open,
  onClose,
  onComplete,
  isFirstProject,
}: OnboardingModalProps) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const { formData, updateField, toggleArrayItem } = useOnboardingForm();
  const onboardingService = new OnboardingService();

  const totalSteps = isFirstProject ? 7 : 1;

  const handleNext = async () => {
    const isLastStep = step === totalSteps || (step === 1 && !isFirstProject);

    if (isLastStep) {
      await handleComplete();
    } else {
      setStep((prev) => prev + 1);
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
      const projectId = await onboardingService.createProject(
        formData,
        isFirstProject
      );

      toast({
        title: "🎉 Project Created!",
        description: "Your project is ready. You can now start working.",
      });

      onComplete(projectId);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    switch (step) {
      case 1:
        return (
          <ProjectNameStep
            value={formData.projectName}
            onChange={(value) => updateField("projectName", value)}
          />
        );
      case 2:
        return (
          <UsageTypeStep
            value={formData.usageType}
            onChange={(value) => updateField("usageType", value)}
          />
        );
      case 3:
        return (
          <TeamSizeStep
            value={formData.teamSize}
            onChange={(value) => updateField("teamSize", value)}
          />
        );
      case 4:
        return (
          <ToolsStep
            selectedTools={formData.selectedTools}
            otherToolText={formData.otherToolText}
            onToggleTool={(toolId) => toggleArrayItem("selectedTools", toolId)}
            onOtherTextChange={(text) => updateField("otherToolText", text)}
          />
        );
      case 5:
        return (
          <PlatformsStep
            selectedPlatforms={formData.selectedPlatforms}
            otherPlatformText={formData.otherPlatformText}
            onTogglePlatform={(platformId) =>
              toggleArrayItem("selectedPlatforms", platformId)
            }
            onOtherTextChange={(text) =>
              updateField("otherPlatformText", text)
            }
          />
        );
      case 6:
        return (
          <ContentFormatsStep
            selectedFormats={formData.selectedFormats}
            onToggleFormat={(formatId) =>
              toggleArrayItem("selectedFormats", formatId)
            }
          />
        );
      case 7:
        return (
          <PaymentMethodStep
            paymentMethod={formData.paymentMethod}
            selectedPaymentApps={formData.selectedPaymentApps}
            automationDescription={formData.automationDescription}
            onPaymentMethodChange={(method) =>
              updateField("paymentMethod", method)
            }
            onTogglePaymentApp={(appId) =>
              toggleArrayItem("selectedPaymentApps", appId)
            }
            onAutomationDescriptionChange={(text) =>
              updateField("automationDescription", text)
            }
          />
        );
      default:
        return null;
    }
  };

  if (!open) return null;

  const currentStepValid = isStepValid(step, formData);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {}
      <div
        className="absolute inset-0 bg-black/70"
        onClick={onClose ? onClose : undefined}
      />

      {}
      {onClose && (
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white hover:bg-gray-100 transition-colors shadow-lg"
          title="Close"
        >
          <X className="h-5 w-5 text-gray-700" />
        </button>
      )}

      {}
      <div
        className="relative w-full max-w-3xl mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <Card className="shadow-xl border-0 bg-white rounded-2xl overflow-hidden">
          <OnboardingHeader
            isFirstProject={isFirstProject}
            currentStep={step}
          />

          <CardContent className="space-y-6 px-8 pb-8">
            {renderStep()}
          </CardContent>

          <OnboardingFooter
            currentStep={step}
            isFirstProject={isFirstProject}
            loading={loading}
            isStepValid={currentStepValid}
            onBack={handleBack}
            onNext={handleNext}
          />
        </Card>
      </div>
    </div>
  );
}
