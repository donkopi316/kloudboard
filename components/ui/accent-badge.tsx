import React from 'react';
import { cn } from '@/lib/utils';

export type AccentColor = 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'sky' | 'purple' | 'pink';

interface AccentBadgeProps {
  color: AccentColor;
  children: React.ReactNode;
  className?: string;
  variant?: 'solid' | 'outline' | 'subtle';
}

const colorConfig = {
  red: {
    subtle: 'bg-accent-red text-[hsl(var(--accent-red))]',
    outline: 'border-2 border-[hsl(var(--accent-red))] text-[hsl(var(--accent-red))]',
    solid: 'bg-[hsl(var(--accent-red))] text-white',
  },
  orange: {
    subtle: 'bg-accent-orange text-[hsl(var(--accent-orange))]',
    outline: 'border-2 border-[hsl(var(--accent-orange))] text-[hsl(var(--accent-orange))]',
    solid: 'bg-[hsl(var(--accent-orange))] text-white',
  },
  yellow: {
    subtle: 'bg-accent-yellow text-[hsl(var(--accent-yellow))]',
    outline: 'border-2 border-[hsl(var(--accent-yellow))] text-[hsl(var(--accent-yellow))]',
    solid: 'bg-[hsl(var(--accent-yellow))] text-white',
  },
  green: {
    subtle: 'bg-accent-green text-[hsl(var(--accent-green))]',
    outline: 'border-2 border-[hsl(var(--accent-green))] text-[hsl(var(--accent-green))]',
    solid: 'bg-[hsl(var(--accent-green))] text-white',
  },
  teal: {
    subtle: 'bg-accent-teal text-[hsl(var(--accent-teal))]',
    outline: 'border-2 border-[hsl(var(--accent-teal))] text-[hsl(var(--accent-teal))]',
    solid: 'bg-[hsl(var(--accent-teal))] text-white',
  },
  sky: {
    subtle: 'bg-accent-sky text-[hsl(var(--accent-sky))]',
    outline: 'border-2 border-[hsl(var(--accent-sky))] text-[hsl(var(--accent-sky))]',
    solid: 'bg-[hsl(var(--accent-sky))] text-white',
  },
  purple: {
    subtle: 'bg-accent-purple text-[hsl(var(--accent-purple))]',
    outline: 'border-2 border-[hsl(var(--accent-purple))] text-[hsl(var(--accent-purple))]',
    solid: 'bg-[hsl(var(--accent-purple))] text-white',
  },
  pink: {
    subtle: 'bg-accent-pink text-[hsl(var(--accent-pink))]',
    outline: 'border-2 border-[hsl(var(--accent-pink))] text-[hsl(var(--accent-pink))]',
    solid: 'bg-[hsl(var(--accent-pink))] text-white',
  },
};

export function AccentBadge({ color, children, className, variant = 'subtle' }: AccentBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium',
        colorConfig[color][variant],
        className
      )}
    >
      {children}
    </span>
  );
}
