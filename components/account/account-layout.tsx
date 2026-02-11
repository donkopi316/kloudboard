"use client";

import { ReactNode, useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LucideIcon } from "lucide-react";
import {
  User,
  Bell,
  CreditCard,
  Users
} from "lucide-react";
import { AccountSkeleton, BillingSkeleton, MembersSkeleton, NotificationsSkeleton } from "@/components/skeletons/account-skeleton";

interface AccountItem {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  href: string;
}

interface AccountLayoutProps {
  children: ReactNode;
}

const accountItems: AccountItem[] = [
  {
    id: "profile",
    label: "Profile",
    description: "Your personal info",
    icon: User,
    href: "/dashboard/account",
  },
  {
    id: "billing",
    label: "Billing",
    description: "Plans & payments",
    icon: CreditCard,
    href: "/dashboard/account/billing",
  },
  {
    id: "members",
    label: "Organization",
    description: "Team & members",
    icon: Users,
    href: "/dashboard/account/members",
  },
  {
    id: "notifications",
    label: "Notifications",
    description: "Alerts & sounds",
    icon: Bell,
    href: "/dashboard/account/notifications",
  },
];

function AccountSidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="p-2">
      <div className="space-y-0.5">
        {accountItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;

          return (
            <Link
              key={item.id}
              href={item.href}
              className={cn(
                "w-full flex items-center gap-3 py-2.5 px-3 rounded-xl text-left transition-all duration-150",
                isActive
                  ? "bg-gray-100"
                  : "hover:bg-gray-50"
              )}
            >
              <Icon
                size={16}
                className={cn(
                  "flex-shrink-0 transition-colors",
                  isActive ? "text-gray-700" : "text-gray-400"
                )}
              />
              <div className="flex-1 min-w-0">
                <span className={cn(
                  "text-[13px] block leading-tight",
                  isActive ? "font-medium text-gray-900" : "text-gray-700"
                )}>
                  {item.label}
                </span>
                <span className={cn(
                  "text-[11px] block leading-tight mt-0.5",
                  isActive ? "text-gray-500" : "text-gray-400"
                )}>
                  {item.description}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function getSkeletonForPath(pathname: string) {
  if (pathname.endsWith("/billing")) return <BillingSkeleton />;
  if (pathname.endsWith("/members")) return <MembersSkeleton />;
  if (pathname.endsWith("/notifications")) return <NotificationsSkeleton />;
  return <AccountSkeleton />;
}

export function AccountLayout({ children }: AccountLayoutProps) {
  const pathname = usePathname();
  const [isLoading, setIsLoading] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);

  useEffect(() => {
    if (pathname !== prevPathname) {
      setIsLoading(true);
      setPrevPathname(pathname);

      // Show loading skeleton briefly during navigation
      const timer = setTimeout(() => {
        setIsLoading(false);
      }, 200);

      return () => clearTimeout(timer);
    } else {
      setIsLoading(false);
    }
  }, [pathname, prevPathname]);

  return (
    <div className="flex flex-1 min-h-0 bg-[#FAFAFA]">
      <aside className="w-[280px] h-full flex-shrink-0 p-3 pr-0 bg-[#FAFAFA]">
        <div className="h-full min-h-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200/80 overflow-hidden">
          <div className="flex-1 overflow-y-auto">
            <AccountSidebarNav />
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto bg-[#FAFAFA]">
        <div className="px-8 py-5" key={pathname}>
          {isLoading ? getSkeletonForPath(pathname) : children}
        </div>
      </main>
    </div>
  );
}
