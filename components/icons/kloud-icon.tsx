"use client";

interface KloudIconProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function KloudIcon({ size = 24, strokeWidth = 1.25, className }: KloudIconProps) {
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
      {/* Kloudboard logo cloud silhouette — asymmetric: big right dome, smaller left bump, flat base */}
      <path d="M5.5 18h13a4 4 0 0 0 .5-7.97 6.5 6.5 0 0 0-12.44-1.5A4 4 0 0 0 5.5 18Z" />
    </svg>
  );
}
