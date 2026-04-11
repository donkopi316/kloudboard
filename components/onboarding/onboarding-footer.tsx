import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { OnboardingProgressBar } from "./onboarding-progress-bar";

interface OnboardingFooterProps {
  currentStep: number;
  isFirstProject: boolean;
  loading: boolean;
  isStepValid: boolean;
  onBack: () => void;
  onNext: () => void;
  totalSteps?: number;
}

export function OnboardingFooter({
  currentStep,
  isFirstProject,
  loading,
  isStepValid,
  onBack,
  onNext,
  totalSteps,
}: OnboardingFooterProps) {
  const total = totalSteps ?? 1;
  const isLastStep = currentStep === total || (currentStep === 1 && !isFirstProject);

  return (
    <div className="border-t border-[#E4E7EB]">
      {isFirstProject && totalSteps && totalSteps > 1 && (
        <OnboardingProgressBar currentStep={currentStep} totalSteps={totalSteps} />
      )}

      <div className="flex items-center justify-between px-8 py-4">
        {currentStep > 1 ? (
          <button
            type="button"
            onClick={onBack}
            disabled={loading}
            className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
          >
            Back
          </button>
        ) : (
          <div />
        )}

        <Button
          onClick={onNext}
          disabled={loading || !isStepValid}
          size="sm"
          className="min-w-[120px] rounded-lg bg-gray-900 text-white hover:bg-gray-800 text-sm font-medium"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : isLastStep ? (
            "Create Project"
          ) : (
            "Continue"
          )}
        </Button>
      </div>
    </div>
  );
}
