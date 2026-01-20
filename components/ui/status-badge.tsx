import React from 'react';
import { cn } from '@/lib/utils';

export type StatusType = 'on-track' | 'at-risk' | 'off-track' | 'complete' | 'pending' | 'in-progress';

interface StatusBadgeProps {
  status: StatusType;
  children?: React.ReactNode;
  className?: string;
  showDot?: boolean;
}

const statusConfig = {
  'on-track': {
    label: 'On Track',
    className: 'status-on-track',
    dotColor: 'bg-[hsl(var(--status-on-track))]',
  },
  'at-risk': {
    label: 'At Risk',
    className: 'status-at-risk',
    dotColor: 'bg-[hsl(var(--status-at-risk))]',
  },
  'off-track': {
    label: 'Off Track',
    className: 'status-off-track',
    dotColor: 'bg-[hsl(var(--status-off-track))]',
  },
  'complete': {
    label: 'Complete',
    className: 'status-complete',
    dotColor: 'bg-[hsl(var(--status-complete))]',
  },
  'pending': {
    label: 'Pending',
    className: 'bg-muted text-muted-foreground border border-border',
    dotColor: 'bg-muted-foreground',
  },
  'in-progress': {
    label: 'In Progress',
    className: 'bg-[hsl(var(--primary)/.15)] text-primary border border-[hsl(var(--primary)/.3)]',
    dotColor: 'bg-primary',
  },
};

export function StatusBadge({ status, children, className, showDot = true }: StatusBadgeProps) {
  const config = statusConfig[status];
  
  return (
    <span className={cn('status-badge', config.className, className)}>
      {showDot && (
        <span className={cn('w-1.5 h-1.5 rounded-full', config.dotColor)} />
      )}
      {children || config.label}
    </span>
  );
}
