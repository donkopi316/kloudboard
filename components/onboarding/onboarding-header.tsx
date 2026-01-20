import { CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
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
          <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 rounded-full">
            <span className="text-xs font-medium text-[#2463EB]">
              Step {currentStep} of {TOTAL_STEPS}
            </span>
          </div>
        )}
      </div>
      {isFirstProject && (
        <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#2463EB] rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </CardHeader>
  );
}
