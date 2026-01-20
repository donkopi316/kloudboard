import React from 'react';
import { cn } from '@/lib/utils';

interface SectionProps {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  headerClassName?: string;
}

export function Section({
  title,
  description,
  actions,
  children,
  className,
  headerClassName,
}: SectionProps) {
  return (
    <section className={cn('space-y-6', className)}>
      {(title || actions) && (
        <div className={cn('section-header', headerClassName)}>
          <div className="flex-1 min-w-0">
            {title && <h2 className="section-title">{title}</h2>}
            {description && (
              <p className="text-sm text-muted-foreground mt-1">{description}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
