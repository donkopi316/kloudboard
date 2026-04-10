interface OnboardingProgressBarProps {
  currentStep: number;
  totalSteps: number;
}

export function OnboardingProgressBar({ currentStep, totalSteps }: OnboardingProgressBarProps) {
  return (
    <div>
      <div className="flex gap-1.5">
        {Array.from({ length: totalSteps }, (_, i) => (
          <div
            key={i}
            className="h-[3px] flex-1 rounded-full transition-all duration-500 ease-out"
            style={{
              backgroundColor: i < currentStep ? "#1c1c1c" : "rgba(0,0,0,0.06)",
            }}
          />
        ))}
      </div>
      <p className="text-center text-[11px] text-gray-400 mt-2.5 font-medium">
        Step {currentStep} of {totalSteps}
      </p>
    </div>
  );
}
