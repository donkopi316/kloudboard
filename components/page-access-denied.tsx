"use client";

import { Lock } from "lucide-react";
import { PageLayout, PageContent } from "@/components/page-layout";
import { cn } from "@/lib/utils";

interface PageAccessDeniedProps {
  className?: string;
}

export function PageAccessDenied({ className }: PageAccessDeniedProps) {
  return (
    <PageLayout className={cn(className)}>
      <PageContent className="flex items-center justify-center">
        <div className="flex flex-col items-center justify-center gap-3 text-center px-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Lock className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="text-base font-medium text-foreground">
            This page cannot be accessed.
          </p>
          <p className="text-sm text-muted-foreground max-w-sm">
            You don&apos;t have permission to view this page.
          </p>
        </div>
      </PageContent>
    </PageLayout>
  );
}
