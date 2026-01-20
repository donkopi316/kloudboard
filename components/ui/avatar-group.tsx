import React from 'react';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from './avatar';

interface User {
  id: string;
  name: string;
  avatar?: string;
}

interface AvatarGroupProps {
  users: User[];
  max?: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeClasses = {
  sm: 'w-6 h-6 text-xs',
  md: 'w-8 h-8 text-sm',
  lg: 'w-10 h-10 text-base',
};

export function AvatarGroup({ users, max = 3, size = 'md', className }: AvatarGroupProps) {
  const displayUsers = users.slice(0, max);
  const remaining = users.length - max;
  
  return (
    <div className={cn('flex items-center -space-x-2', className)}>
      {displayUsers.map((user) => (
        <Avatar key={user.id} className={cn(sizeClasses[size], 'border-2 border-background')}>
          <AvatarImage src={user.avatar} alt={user.name} />
          <AvatarFallback className="text-xs">
            {user.name
              .split(' ')
              .map((n) => n[0])
              .join('')
              .toUpperCase()
              .slice(0, 2)}
          </AvatarFallback>
        </Avatar>
      ))}
      {remaining > 0 && (
        <div
          className={cn(
            'flex items-center justify-center rounded-full bg-secondary border-2 border-background text-muted-foreground font-medium',
            sizeClasses[size]
          )}
        >
          +{remaining}
        </div>
      )}
    </div>
  );
}
