import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

interface ProfileOnboardingFooterProps {
  currentStep: number;
  totalSteps: number;
  loading: boolean;
  isStepValid: boolean;
  onBack: () => void;
  onNext: () => void;
  onSkip?: () => void;
  lastStepLabel?: string;
}

export function ProfileOnboardingFooter({
  currentStep,
  totalSteps,
  loading,
  isStepValid,
  onBack,
  onNext,
  onSkip,
  lastStepLabel = "Complete",
}: ProfileOnboardingFooterProps) {
  const isLastStep = currentStep === totalSteps;

  return (
    <div className="flex items-center justify-between px-6 py-4 border-t border-[#E4E7EB]">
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

      <div className="flex items-center gap-3">
        {onSkip && (
          <button
            type="button"
            onClick={onSkip}
            disabled={loading}
            className="text-sm text-gray-400 hover:text-gray-600 transition-colors"
          >
            Skip
          </button>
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
            lastStepLabel
          ) : (
            "Continue"
          )}
        </Button>
      </div>
    </div>
  );
}
