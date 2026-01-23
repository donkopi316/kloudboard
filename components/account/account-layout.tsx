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
import { AccountSkeleton } from "@/components/skeletons/account-skeleton";

interface AccountSection {
  id: string;
  label: string;
  items: AccountItem[];
}

interface AccountItem {
  id: string;
  label: string;
  icon: LucideIcon;
  href: string;
}

interface AccountLayoutProps {
  children: ReactNode;
}

const accountSections: AccountSection[] = [
  {
    id: "account",
    label: "ACCOUNT",
    items: [
      {
        id: "profile",
        label: "Profile",
        icon: User,
        href: "/dashboard/account",
      },
      {
        id: "billing",
        label: "Billing",
        icon: CreditCard,
        href: "/dashboard/account/billing",
      },
      {
        id: "members",
        label: "Organization",
        icon: Users,
        href: "/dashboard/account/members",
      },
      {
        id: "notifications",
        label: "Notifications",
        icon: Bell,
        href: "/dashboard/account/notifications",
      },
    ],
  },
];

function AccountSidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="space-y-6 px-4 pt-6 pb-4">
      <div className="px-3 mb-4">
        <h2 className="text-xl font-bold text-gray-900">Account Settings</h2>
      </div>
      {accountSections.map((section) => (
        <div key={section.id} className="space-y-1">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 px-3">
            {section.label}
          </p>
          <div className="space-y-1">
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    "group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-200 h-10",
                    isActive
                      ? "text-[#1D4ED8] font-medium"
                      : "text-gray-700 hover:bg-gray-100 hover:text-gray-900"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors duration-200",
                      isActive ? "text-[#1D4ED8]" : "text-gray-500 group-hover:text-gray-900"
                    )}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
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
      <aside className="w-56 flex flex-col border-r border-[#e2e5e9] shrink-0 bg-white">
        <div className="flex-1 overflow-y-auto">
          <AccountSidebarNav />
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto bg-[#FAFAFA]">
        <div className="p-8" key={pathname}>
          {isLoading ? <AccountSkeleton /> : children}
        </div>
      </main>
    </div>
  );
}
