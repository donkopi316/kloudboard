"use client";

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getAvatarInitials } from '@/lib/utils/user';

interface AvatarImageProps {
  src?: string | null;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  fallbackText?: string;
  className?: string;
}

const sizeClasses = {
  xs: 'h-6 w-6 text-xs',
  sm: 'h-8 w-8 text-sm',
  md: 'h-10 w-10 text-base',
  lg: 'h-12 w-12 text-lg',
  xl: 'h-16 w-16 text-xl',
};

const iconSizes = {
  xs: 12,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
};

export function AvatarImage({
  src,
  alt = 'User avatar',
  size = 'md',
  fallbackText,
  className,
}: AvatarImageProps) {
  const [imageError, setImageError] = useState(false);
  const [isLoading, setIsLoading] = useState(() => Boolean(src));

  /** Tiny avatars (comments, lists): skip pulse + fade-in so profiles feel instant. */
  const compact = size === 'xs' || size === 'sm';

  useEffect(() => {
    setImageError(false);
    setIsLoading(Boolean(src));
  }, [src]);

  const showFallback = !src || imageError;
  const initialsText = (fallbackText || alt || 'U').trim() || 'U';

  return (
    <div
      className={cn(
        'relative rounded-full overflow-hidden flex items-center justify-center shrink-0',
        showFallback ? 'bg-[#E0E7FF]' : 'bg-gradient-to-br from-primary/20 to-primary/10',
        sizeClasses[size],
        className
      )}
    >
      {showFallback ? (
        <div className="flex items-center justify-center w-full h-full">
          {fallbackText ? (
            <span className="font-semibold text-[#6366F1]">
              {getAvatarInitials(initialsText)}
            </span>
          ) : (
            <User size={iconSizes[size]} className="text-[#6366F1]" />
          )}
        </div>
      ) : (
        <>
          {isLoading && !compact && (
            <div className="absolute inset-0 bg-muted animate-pulse" />
          )}

          <Image
            src={src}
            alt={alt}
            fill
            unoptimized
            sizes={`${iconSizes[size] * 2}px`}
            className={cn(
              'object-cover',
              compact ? 'opacity-100' : 'transition-opacity duration-300',
              !compact && isLoading ? 'opacity-0' : 'opacity-100'
            )}
            onError={() => {
              setImageError(true);
              setIsLoading(false);
            }}
            onLoad={() => setIsLoading(false)}
            priority={size === 'xl' || size === 'lg'}
          />
        </>
      )}
    </div>
  );
}
