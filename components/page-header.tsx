"use client";

import { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-6 py-3">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 whitespace-nowrap leading-none">{title}</h1>
        {description && (
          <p className="text-sm text-muted-foreground truncate leading-none">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-3 flex-shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
