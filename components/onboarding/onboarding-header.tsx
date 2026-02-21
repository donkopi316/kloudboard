import { CardHeader, CardTitle } from "@/components/ui/card";
import { TOTAL_STEPS } from "./config";

interface OnboardingHeaderProps {
  isFirstProject: boolean;
  currentStep: number;
  /** When set (e.g. 9 for profile+schedule+project), used for progress and step counter */
  totalSteps?: number;
  /** Override title (e.g. "Set up your profile" for steps 1–2) */
  title?: string;
  /** Override subtitle */
  subtitle?: string;
}

export function OnboardingHeader({
  isFirstProject,
  currentStep,
  totalSteps: totalStepsProp,
  title: titleProp,
  subtitle: subtitleProp,
}: OnboardingHeaderProps) {
  const totalSteps = totalStepsProp ?? (isFirstProject ? TOTAL_STEPS : 1);
  const progress = (currentStep / totalSteps) * 100;
  const title =
    titleProp ??
    (isFirstProject ? "Create Your First Project" : "Create New Project");
  const subtitle =
    subtitleProp ??
    (isFirstProject
      ? "Let's get started with setting up your workspace"
      : "Add a new project to your workspace");

  return (
    <CardHeader className="space-y-6 pb-8">
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <CardTitle className="text-2xl font-bold tracking-tight text-gray-900">
            {title}
          </CardTitle>
          <p className="text-sm text-gray-500">{subtitle}</p>
        </div>
        {isFirstProject && (
          <span className="text-xs text-gray-400">
            {currentStep}/{totalSteps}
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
