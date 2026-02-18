export interface ChecklistItem {
  id: string;
  label: string;
  completed: boolean;
  href?: string;
}

export interface OnboardingChecklistProps {
  projectId: string;
  isOwner: boolean;
}
