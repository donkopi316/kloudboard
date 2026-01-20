import React from 'react';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

interface FeatureCardProps {
  icon: LucideIcon;
  iconColor?: string;
  title: string;
  description: string;
  className?: string;
  onClick?: () => void;
}

export function FeatureCard({
  icon: Icon,
  iconColor = 'text-primary',
  title,
  description,
  className,
  onClick,
}: FeatureCardProps) {
  return (
    <div
      className={cn(
        'card-elevated p-6 group',
        onClick && 'cursor-pointer hover:border-primary/50',
        className
      )}
      onClick={onClick}
    >
      <div className="flex flex-col items-center text-center space-y-4">
        <div
          className={cn(
            'w-12 h-12 rounded-lg bg-secondary flex items-center justify-center group-hover:scale-110 transition-transform',
            iconColor
          )}
        >
          <Icon className="w-6 h-6" />
        </div>
        <div>
          <h3 className="font-semibold text-base mb-2">{title}</h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
    </div>
  );
}
