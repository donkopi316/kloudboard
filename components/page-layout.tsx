"use client";

import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ClientOnly } from "@/components/ui/client-only";
import { GlobalInbox } from "@/components/notifications/global-inbox";

interface PageLayoutProps {
  children: ReactNode;
  className?: string;
}

interface PageNavbarProps {
  title: string | ReactNode;
  description?: string;
  actions?: ReactNode;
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
      className={`h-full w-full flex flex-col overflow-hidden bg-[#fbfbfb] ${className}`}
    >
      {children}
    </div>
  );
}

export function PageNavbar({
  title,
  description,
  actions,
  hideDefaultInbox = false,
  className = "",
}: PageNavbarProps) {
  return (
    <header
      className={`flex-shrink-0 pt-1.5 pb-3 px-8 bg-white flex items-center border-b border-[#E4E7EB] ${className}`}
    >
      <div className="flex items-center justify-between gap-6 w-full">
        <div className="flex items-center gap-4 min-w-0">
          <h1
            className="font-semibold text-[#1a2530] flex items-center gap-2"
            style={{ fontSize: "13px" }}
          >
            {title}
          </h1>
          {description && (
            <p className="text-sm text-gray-500 truncate leading-none">
              {description}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          {actions}
          {!hideDefaultInbox && (
            <ClientOnly fallback={<div className="h-10 w-10" />}>
              <GlobalInbox />
            </ClientOnly>
          )}
        </div>
      </div>
    </header>
  );
}

export function PageToolbar({ children, className = "" }: PageToolbarProps) {
  return (
    <div
      className={`flex-shrink-0 h-12 pl-6 pr-8 bg-[#fbfbfb] flex items-center ${className}`}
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
  const overflowClass = scrollable ? "overflow-auto" : "overflow-hidden";

  return (
    <div className={cn("flex-1 px-8 pt-4 pb-6", overflowClass, className)}>
      {children}
    </div>
  );
}

export function PageContentWithSidebar({
  children,
  className = "",
}: PageContentProps) {
  return (
    <div className={`flex-1 overflow-hidden ${className}`}>
      <div className="w-full h-full bg-[#fbfbfb] overflow-hidden">{children}</div>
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
    <div className={`flex-1 px-8 pt-2 pb-6 overflow-hidden ${className}`}>
      <div className="w-full h-full">{children}</div>
    </div>
  );
}
