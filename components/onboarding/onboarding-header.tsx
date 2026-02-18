import { CardHeader, CardTitle } from "@/components/ui/card";
import { TOTAL_STEPS } from "./config";

interface OnboardingHeaderProps {
  isFirstProject: boolean;
  currentStep: number;
}

export function OnboardingHeader({
  isFirstProject,
  currentStep,
}: OnboardingHeaderProps) {
  const progress = (currentStep / TOTAL_STEPS) * 100;

  return (
    <CardHeader className="space-y-6 pb-8">
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <CardTitle className="text-2xl font-bold tracking-tight text-gray-900">
            {isFirstProject ? "Create Your First Project" : "Create New Project"}
          </CardTitle>
          <p className="text-sm text-gray-500">
            {isFirstProject
              ? "Let's get started with setting up your workspace"
              : "Add a new project to your workspace"}
          </p>
        </div>
        {isFirstProject && (
          <span className="text-xs text-gray-400">
            {currentStep}/{TOTAL_STEPS}
          </span>
        )}
      </div>
      {isFirstProject && (
        <div className="w-full h-1 bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-gray-900 rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </CardHeader>
  );
}
