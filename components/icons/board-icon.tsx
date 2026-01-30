"use client";

interface BoardIconProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function BoardIcon({ size = 24, strokeWidth = 1.25, className }: BoardIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Left - tall rectangle */}
      <rect x="2" y="2" width="8" height="15" rx="1.5" />
      {/* Top right - square */}
      <rect x="12" y="2" width="8" height="10" rx="1.5" />
      {/* Bottom right - smaller square */}
      <rect x="12" y="14" width="8" height="6" rx="1.5" />
    </svg>
  );
}
