"use client";

import { useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateOnboardingChecklist } from "@/components/onboarding-checklist/use-onboarding-checklist";
import { X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useOnboardingForm } from "./use-onboarding-form";
import { OnboardingService } from "./onboarding-service";
import { ProjectNameStep } from "./steps/project-name-step";
import { AboutYouStep } from "./steps/about-you-step";
import { ScheduleStep } from "./steps/schedule-step";
import { ProjectSetupStep } from "./steps/project-setup-step";
import { WorkflowStep } from "./steps/workflow-step";
import { isStepValid } from "./utils";
import { FIRST_PROJECT_TOTAL_STEPS } from "./config";
import { useProfileOnboardingForm } from "@/components/profile-onboarding/use-profile-onboarding-form";
import { ProfileOnboardingService } from "@/components/profile-onboarding/profile-onboarding-service";
import { useOnboardingUrlSync } from "./use-onboarding-url-sync";
import { OnboardingProgressBar } from "./onboarding-progress-bar";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import type { OnboardingModalProps } from "./types";
import posthog from "posthog-js";

// Module-level lock so only one submit runs (handles Strict Mode double-invoke / double-mount)
let onboardingSubmitLock = false;

const STEP_CONFIG: Record<number, { title: string; subtitle: string }> = {
  1: { title: "About you", subtitle: "Tell us a bit about yourself" },
  2: { title: "Your schedule", subtitle: "Set your working hours" },
  3: { title: "Your project", subtitle: "Set up your workspace" },
  4: { title: "Your workflow", subtitle: "Tell us about your tools and platforms" },
};

export function OnboardingModal({
  open,
  onClose,
  onComplete,
  isFirstProject,
}: OnboardingModalProps) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { formData, updateField, toggleArrayItem } = useOnboardingForm();
  const { formData: profileData, updateField: updateProfileField } =
    useProfileOnboardingForm();
  const onboardingService = new OnboardingService();
  const { clearParam } = useOnboardingUrlSync(step, open);

  const totalSteps = isFirstProject ? FIRST_PROJECT_TOTAL_STEPS : 1;
  const stepInfo = isFirstProject ? STEP_CONFIG[step] : undefined;
  const headerTitle = stepInfo?.title ?? (isFirstProject ? "Create Your First Project" : "Create New Project");
  const headerSubtitle = stepInfo?.subtitle ?? (isFirstProject
    ? "Let's get started with setting up your workspace"
    : "Add a new project to your workspace");

  const handleNext = async () => {
    const isLastStep = step === totalSteps || (step === 1 && !isFirstProject);

    if (isLastStep) {
      if (submittingRef.current || onboardingSubmitLock) return;
      submittingRef.current = true;
      onboardingSubmitLock = true;
      setLoading(true);
      try {
        await handleComplete();
      } finally {
        submittingRef.current = false;
        onboardingSubmitLock = false;
      }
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
    try {
      if (isFirstProject) {
        const profileService = new ProfileOnboardingService();
        await profileService.saveProfileOnboarding(profileData, false);
        await invalidateOnboardingChecklist(queryClient);
      }
      const projectId = await onboardingService.createProject(
        formData,
        isFirstProject
      );

      posthog.capture("project_created", {
        project_id: projectId,
        source: "onboarding",
      });
      if (isFirstProject) {
        posthog.capture("onboarding_completed", { project_id: projectId });
      }

      toast({
        title: "Project Created!",
        description: "Your project is ready. You can now start working.",
      });

      clearParam();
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

  const handleClose = () => {
    if (onClose) {
      clearParam();
      onClose();
    }
  };

  const renderStep = () => {
    if (!isFirstProject) {
      return (
        <ProjectNameStep
          value={formData.projectName}
          onChange={(value) => updateField("projectName", value)}
        />
      );
    }

    switch (step) {
      case 1:
        return <AboutYouStep formData={profileData} updateField={updateProfileField} />;
      case 2:
        return <ScheduleStep formData={profileData} updateField={updateProfileField} />;
      case 3:
        return <ProjectSetupStep formData={formData} updateField={updateField} />;
      case 4:
        return <WorkflowStep formData={formData} updateField={updateField} toggleArrayItem={toggleArrayItem} />;
      default:
        return null;
    }
  };

  if (!open) return null;

  const currentStepValid = (() => {
    if (!isFirstProject) return !!formData.projectName.trim();
    if (step === 1) return !!(profileData.firstName.trim() && profileData.lastName.trim() && profileData.timezone);
    if (step === 2) return !!profileData.timezone;
    return isStepValid(step, formData);
  })();

  const isLastStep = step === totalSteps || (step === 1 && !isFirstProject);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[6px] animate-onboarding-backdrop"
        onClick={onClose ? handleClose : undefined}
      />

      {/* Close button */}
      {onClose && (
        <button
          onClick={handleClose}
          className="absolute top-5 right-5 z-10 p-2 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-all"
          title="Close"
        >
          <X className="h-5 w-5" />
        </button>
      )}

      {/* Card */}
      <div
        className="relative w-full max-w-lg mx-4 animate-onboarding-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-white rounded-2xl overflow-hidden" style={{
          boxShadow: "rgba(0,0,0,0.08) 0px 0px 0px 1px, rgba(0,0,0,0.06) 0px 4px 8px, rgba(0,0,0,0.04) 0px 12px 40px, rgba(0,0,0,0.02) 0px 24px 80px",
        }}>
          {/* Header */}
          <div className="px-7 pt-7 pb-1">
            <h2 className="text-xl font-semibold text-gray-900 tracking-tight">
              {headerTitle}
            </h2>
            <p className="text-sm text-gray-500 mt-0.5">{headerSubtitle}</p>
          </div>

          {/* Content */}
          <div
            className={`px-7 py-5 ${
              isFirstProject && step === 4 ? "max-h-[55vh] overflow-y-auto" : ""
            }`}
          >
            {renderStep()}
          </div>

          {/* Footer */}
          <div className="px-7 pb-6">
            {/* Progress bar */}
            {isFirstProject && totalSteps > 1 && (
              <OnboardingProgressBar currentStep={step} totalSteps={totalSteps} />
            )}

            {/* Actions */}
            <div className="flex items-center justify-between mt-4">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  disabled={loading}
                  className="text-sm text-gray-400 hover:text-gray-600 transition-colors"
                >
                  Back
                </button>
              ) : onClose ? (
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={loading}
                  className="text-sm text-gray-400 hover:text-gray-600 transition-colors"
                >
                  Cancel
                </button>
              ) : (
                <div />
              )}

              <Button
                onClick={handleNext}
                disabled={loading || !currentStepValid}
                className="min-w-[130px] h-10 rounded-lg bg-gray-900 text-white hover:bg-gray-800 text-sm font-medium transition-all active:opacity-80"
                style={{
                  boxShadow: "rgba(255,255,255,0.15) 0px 0.5px 0px 0px inset, rgba(0,0,0,0.2) 0px 0px 0px 0.5px inset, rgba(0,0,0,0.08) 0px 2px 4px",
                }}
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isLastStep ? (
                  "Create Project"
                ) : (
                  <>Continue<span className="ml-1.5 text-white/40">&rarr;</span></>
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

