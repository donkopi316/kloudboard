import { HelpCircle } from "lucide-react";
import { getIcon } from "./utils";

interface IconButtonProps {
  id: string;
  name: string;
  iconName: string | null;
  customIcon?: boolean;
  isSelected: boolean;
  onClick: () => void;
  fallbackIcon?: React.ReactNode;
}

export function IconButton({
  id,
  name,
  iconName,
  customIcon,
  isSelected,
  onClick,
  fallbackIcon
}: IconButtonProps) {
  const icon = iconName ? getIcon(iconName, customIcon) : null;
  
  return (
    <button
      onClick={onClick}
      type="button"
      className={`
        h-auto p-4 rounded-lg text-left transition-all flex items-center gap-2
        ${
          isSelected
            ? "bg-gray-900 border-gray-900 text-white"
            : "bg-white border border-gray-200 hover:border-gray-300 text-gray-900"
        }
      `}
    >
      {icon && (
        <svg
          role="img"
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0"
          fill="currentColor"
        >
          <path d={icon.path} />
        </svg>
      )}
      {!icon && fallbackIcon}
      {!icon && !fallbackIcon && id === "other" && (
        <HelpCircle className="h-4 w-4 shrink-0" />
      )}
      <span className="flex-1 text-left truncate text-base font-semibold">{name}</span>
    </button>
  );
}
