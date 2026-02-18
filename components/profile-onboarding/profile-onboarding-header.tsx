interface ProfileOnboardingHeaderProps {
  currentStep: number;
  totalSteps: number;
  title?: string;
}

export function ProfileOnboardingHeader({
  currentStep,
  totalSteps,
  title = "Set up your profile",
}: ProfileOnboardingHeaderProps) {
  const progress = (currentStep / totalSteps) * 100;

  return (
    <div className="px-6 pt-6 pb-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-gray-900">
          {title}
        </h2>
        <span className="text-xs text-gray-400">
          {currentStep}/{totalSteps}
        </span>
      </div>
      <div className="w-full h-1 bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-gray-900 rounded-full transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
