import React from 'react';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

interface ProjectCardProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  iconColor?: string;
  onClick?: () => void;
  children?: React.ReactNode;
  className?: string;
  variant?: 'elevated' | 'flat';
}

export function ProjectCard({
  title,
  description,
  icon: Icon,
  iconColor = 'text-primary',
  onClick,
  children,
  className,
  variant = 'elevated',
}: ProjectCardProps) {
  const baseClasses = variant === 'elevated' ? 'card-elevated' : 'card-flat';

  return (
    <div
      className={cn(
        baseClasses,
        'p-6 cursor-pointer animate-float-subtle',
        onClick && 'hover:border-primary/50',
        className
      )}
      onClick={onClick}
    >
      <div className="flex items-start gap-4">
        {Icon && (
          <div className={cn('p-2 rounded-lg bg-secondary', iconColor)}>
            <Icon className="w-5 h-5" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-base mb-1 truncate">{title}</h3>
          {description && (
            <p className="text-sm text-muted-foreground line-clamp-2">{description}</p>
          )}
          {children && <div className="mt-4">{children}</div>}
        </div>
      </div>
    </div>
  );
}
