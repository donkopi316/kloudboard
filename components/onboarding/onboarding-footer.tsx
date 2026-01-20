import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { TOTAL_STEPS } from "./config";

interface OnboardingFooterProps {
  currentStep: number;
  isFirstProject: boolean;
  loading: boolean;
  isStepValid: boolean;
  onBack: () => void;
  onNext: () => void;
}

export function OnboardingFooter({
  currentStep,
  isFirstProject,
  loading,
  isStepValid,
  onBack,
  onNext,
}: OnboardingFooterProps) {
  const totalSteps = isFirstProject ? TOTAL_STEPS : 1;
  const isLastStep = currentStep === totalSteps || (currentStep === 1 && !isFirstProject);

  return (
    <div className="flex items-center justify-between gap-3 px-8 pb-8 pt-6">
      {}
      {currentStep > 1 && (
        <Button
          variant="ghost"
          onClick={onBack}
          size="lg"
          className="gap-2 text-[#2463EB] hover:text-[#1d4fd8] hover:bg-transparent"
          disabled={loading}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
      )}

      {}
      <div className="flex-1" />

      {}
      <Button
        onClick={onNext}
        disabled={loading || !isStepValid}
        size="lg"
        className="min-w-[140px] gap-2 rounded-full bg-[#2463EB] text-white hover:bg-[#1D4ED8] active:bg-[#1E40AF] shadow-sm font-medium"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Creating...
          </>
        ) : isLastStep ? (
          "Create Project"
        ) : (
          <>
            Continue
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </Button>
    </div>
  );
}
