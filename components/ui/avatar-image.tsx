"use client";

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { User } from 'lucide-react';
import { cn } from '@/lib/utils';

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
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setImageError(false);
    setIsLoading(Boolean(src));
  }, [src]);

  const getInitials = () => {
    const text = fallbackText || alt || 'U';
    const words = text.trim().split(' ');
    if (words.length >= 2) {
      return `${words[0][0]}${words[1][0]}`.toUpperCase();
    }
    return text.substring(0, 2).toUpperCase();
  };

  const showFallback = !src || imageError;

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
              {getInitials()}
            </span>
          ) : (
            <User size={iconSizes[size]} className="text-[#6366F1]" />
          )}
        </div>
      ) : (
        <>
          { }
          {isLoading && (
            <div className="absolute inset-0 bg-muted animate-pulse" />
          )}

          { }
          <Image
            src={src}
            alt={alt}
            fill
            sizes={`${iconSizes[size] * 2}px`}
            className={cn(
              'object-cover transition-opacity duration-300',
              isLoading ? 'opacity-0' : 'opacity-100'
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
