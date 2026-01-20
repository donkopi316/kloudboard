"use client";

import { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface ListItemProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  value?: string | ReactNode;
  valueColor?: "default" | "success" | "danger" | "muted";
  badge?: ReactNode;
  onClick?: () => void;
  showChevron?: boolean;
  className?: string;
}


export function ListItem({
  icon,
  title,
  description,
  value,
  valueColor = "default",
  badge,
  onClick,
  showChevron = true,
  className,
}: ListItemProps) {
  const isClickable = !!onClick;

  const valueColorClasses = {
    default: "text-gray-900",
    success: "text-green-600",
    danger: "text-red-600",
    muted: "text-gray-500",
  };

  return (
    <div
      onClick={onClick}
      className={cn(
        "flex items-center gap-4 py-4 px-4 -mx-4 rounded-lg transition-colors",
        isClickable && "cursor-pointer hover:bg-gray-50",
        className
      )}
    >
      {icon && (
        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-600">
          {icon}
        </div>
      )}

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 truncate">{title}</p>
        {description && (
          <p className="text-sm text-gray-500 truncate">{description}</p>
        )}
      </div>

      {badge && <div className="flex-shrink-0">{badge}</div>}

      {value && (
        <div className={cn("flex-shrink-0 text-sm font-medium", valueColorClasses[valueColor])}>
          {value}
        </div>
      )}

      {isClickable && showChevron && (
        <ChevronRight className="flex-shrink-0 w-5 h-5 text-gray-400" />
      )}
    </div>
  );
}

interface ListGroupProps {
  title?: string;
  children: ReactNode;
  className?: string;
}

export function ListGroup({ title, children, className }: ListGroupProps) {
  return (
    <div className={cn("", className)}>
      {title && (
        <h3 className="text-sm font-medium text-gray-500 mb-2 px-4">{title}</h3>
      )}
      <div className="divide-y divide-gray-100">{children}</div>
    </div>
  );
}

interface ListCardProps {
  children: ReactNode;
  className?: string;
}

export function ListCard({ children, className }: ListCardProps) {
  return (
    <div
      className={cn(
        "bg-white rounded-xl border border-gray-100 overflow-hidden",
        className
      )}
    >
      <div className="px-4">{children}</div>
    </div>
  );
}
