"use client";

import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/contexts/sidebar-context";
import { ClientOnly } from "@/components/ui/client-only";
import { GlobalInbox } from "@/components/notifications/global-inbox";
import { WorkspaceUsageButton } from "@/components/dashboard/workspace-usage-button";

interface PageLayoutProps {
  children: ReactNode;
  className?: string;
}

interface PageNavbarProps {
  title: string | ReactNode;
  description?: string;
  breadcrumbs?: Array<{ label: string; href?: string }>;
  actions?: ReactNode;
  /** Actions rendered after Usage button (e.g. custom inbox). */
  endActions?: ReactNode;
  /** When true, do not render the default GlobalInbox icon (e.g. when the page provides its own inbox toggle). */
  hideDefaultInbox?: boolean;
  className?: string;
}

interface PageToolbarProps {
  children: ReactNode;
  className?: string;
}

interface PageContentProps {
  children: ReactNode;
  className?: string;
  scrollable?: boolean;
}

export function PageLayout({ children, className = "" }: PageLayoutProps) {
  return (
    <div
      className={`h-full w-full flex flex-col overflow-hidden bg-[#fafbfc] ${className}`}
    >
      {children}
    </div>
  );
}

export function PageNavbar({
  title,
  description,
  breadcrumbs,
  actions,
  endActions,
  hideDefaultInbox = false,
  className = "",
}: PageNavbarProps) {
  const { mode, setMobileOpen } = useSidebar();
  return (
    <header
      className={cn(
        "flex-shrink-0 py-2 pr-4 md:pr-6 pl-4 md:pl-12 bg-white flex items-center border-b border-gray-100",
        mode === "hidden" ? "lg:pl-12" : "lg:pl-6",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-6 w-full">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden h-8 w-8 shrink-0"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-4 w-4" />
          </Button>
          {breadcrumbs && breadcrumbs.length > 0 ? (
            <div className="flex items-center gap-2">
              {breadcrumbs.map((crumb, index) => (
                <div key={index} className="flex items-center gap-2">
                  {crumb.href ? (
                    <a
                      href={crumb.href}
                      className="text-[13px] text-gray-500 hover:text-gray-700 transition-colors"
                    >
                      {crumb.label}
                    </a>
                  ) : (
                    <span className="text-[13px] font-semibold text-gray-900">
                      {crumb.label}
                    </span>
                  )}
                  {index < breadcrumbs.length - 1 && (
                    <span className="text-gray-300">/</span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <h1 className="font-semibold text-gray-900 flex items-center gap-2 text-[13px] tracking-[-0.01em]">
              {title}
            </h1>
          )}
          {description && (
            <p className="text-sm text-gray-500 truncate leading-none">
              {description}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {actions}
          <div className="flex items-center gap-0.5">
            <ClientOnly fallback={null}>
              <WorkspaceUsageButton />
            </ClientOnly>
            {!hideDefaultInbox && (
              <ClientOnly fallback={<div className="h-8 w-8" />}>
                <GlobalInbox />
              </ClientOnly>
            )}
            {endActions}
          </div>
        </div>
      </div>
    </header>
  );
}

export function PageToolbar({ children, className = "" }: PageToolbarProps) {
  return (
    <div
      className={`flex-shrink-0 h-10 pl-4 md:pl-6 pr-4 md:pr-6 bg-[#fafbfc] flex items-center ${className}`}
    >
      {children}
    </div>
  );
}

export function PageContent({
  children,
  className = "",
  scrollable = true,
}: PageContentProps) {
  // scrollable=false: no scroll on desktop (content should fit), allow scroll on small screens
  const overflowClass = scrollable
    ? "overflow-auto"
    : "overflow-y-auto lg:overflow-hidden";

  return (
    <div className={cn("flex-1 px-4 md:px-6 pt-3 pb-4", overflowClass, className)}>
      <div className={cn("max-w-[1200px]", !scrollable && "h-full")}>
        {children}
      </div>
    </div>
  );
}

export function PageContentWithSidebar({
  children,
  className = "",
}: PageContentProps) {
  return (
    <div className={`flex-1 overflow-hidden ${className}`}>
      <div className="w-full h-full bg-[#fafbfc] overflow-hidden">{children}</div>
    </div>
  );
}

export function PageContentFullHeight({
  children,
  className = "",
}: PageContentProps) {
  return (
    <div
      className={`h-0 flex-1 flex flex-col min-h-0 overflow-hidden ${className}`}
    >
      {children}
    </div>
  );
}

export function PageContentNoScroll({
  children,
  className = "",
}: PageContentProps) {
  return (
    <div className={cn("flex-1 px-4 md:px-6 pt-2 pb-4 overflow-hidden", className)}>
      <div className="w-full h-full">{children}</div>
    </div>
  );
}
