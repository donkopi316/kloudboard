"use client";

import { Lock, CheckCircle } from "lucide-react";
import { PageLayout, PageContent } from "@/components/page-layout";
import { cn } from "@/lib/utils";

interface PageAccessDeniedProps {
  className?: string;
  showOnboardingSuccess?: boolean;
}

export function PageAccessDenied({ className, showOnboardingSuccess }: PageAccessDeniedProps) {
  return (
    <PageLayout className={cn(className)}>
      <PageContent className="flex items-center justify-center">
        <div className="flex flex-col items-center justify-center gap-6 text-center px-6">
          {showOnboardingSuccess && (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-green-200 bg-green-50 dark:border-green-900/50 dark:bg-green-950/30 px-4 py-3 max-w-sm">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/50">
                <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
              </div>
              <p className="text-sm font-medium text-green-800 dark:text-green-200">
                Bank details connected.
              </p>
              <p className="text-xs text-green-700 dark:text-green-300">
                You&apos;re all set to receive payments for this project.
              </p>
            </div>
          )}
          <div className="flex flex-col items-center justify-center gap-3">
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
        </div>
      </PageContent>
    </PageLayout>
  );
}
