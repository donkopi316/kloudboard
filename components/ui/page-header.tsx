import React from 'react';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  breadcrumbs?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  icon: Icon,
  actions,
  breadcrumbs,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn('border-b border-border bg-background', className)}>
      <div className="page-container">
        {breadcrumbs && <div className="mb-4">{breadcrumbs}</div>}
        
        <div className="flex items-start justify-between gap-4 pb-6">
          <div className="flex items-start gap-4 flex-1 min-w-0">
            {Icon && (
              <div className="p-3 rounded-lg bg-primary/10 text-primary">
                <Icon className="w-6 h-6" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <h1 className="text-3xl font-bold tracking-tight mb-2">{title}</h1>
              {description && (
                <p className="text-muted-foreground text-base">{description}</p>
              )}
            </div>
          </div>
          
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      </div>
    </div>
  );
}
