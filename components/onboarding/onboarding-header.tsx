import { CardHeader, CardTitle } from "@/components/ui/card";

interface OnboardingHeaderProps {
  isFirstProject: boolean;
  currentStep: number;
  totalSteps?: number;
  title?: string;
  subtitle?: string;
}

export function OnboardingHeader({
  isFirstProject,
  currentStep,
  totalSteps,
  title: titleProp,
  subtitle: subtitleProp,
}: OnboardingHeaderProps) {
  const title =
    titleProp ??
    (isFirstProject ? "Create Your First Project" : "Create New Project");
  const subtitle =
    subtitleProp ??
    (isFirstProject
      ? "Let's get started with setting up your workspace"
      : "Add a new project to your workspace");

  return (
    <CardHeader className="space-y-1 pb-6">
      <CardTitle className="text-2xl font-bold tracking-tight text-gray-900">
        {title}
      </CardTitle>
      <p className="text-sm text-gray-500">{subtitle}</p>
    </CardHeader>
  );
}
