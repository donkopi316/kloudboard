import { Lock, Users2, ExternalLink, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BoardVisibility } from "@/lib/types/video.types";

const VISIBILITY_CONFIG: Record<
  BoardVisibility,
  { label: string; icon: typeof Lock; bg: string; text: string }
> = {
  private: {
    label: "Private",
    icon: Lock,
    bg: "bg-gray-100",
    text: "text-gray-600",
  },
  workspace: {
    label: "Workspace",
    icon: Users2,
    bg: "bg-blue-50",
    text: "text-blue-600",
  },
  shared: {
    label: "Shared",
    icon: ExternalLink,
    bg: "bg-amber-50",
    text: "text-amber-600",
  },
  marketplace: {
    label: "Community",
    icon: Globe,
    bg: "bg-emerald-50",
    text: "text-emerald-600",
  },
};

interface VisibilityBadgeProps {
  visibility: BoardVisibility;
  className?: string;
}

export function VisibilityBadge({ visibility, className }: VisibilityBadgeProps) {
  const config = VISIBILITY_CONFIG[visibility] || VISIBILITY_CONFIG.private;
  const Icon = config.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full",
        config.bg,
        config.text,
        className
      )}
    >
      <Icon className="h-3 w-3" />
      {config.label}
    </span>
  );
}
