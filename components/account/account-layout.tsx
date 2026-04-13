"use client";

import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LucideIcon } from "lucide-react";
import { User, Bell, CreditCard, Users } from "lucide-react";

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
    href: "/account",
  },
  {
    id: "billing",
    label: "Billing",
    description: "Plans & payments",
    icon: CreditCard,
    href: "/account/billing",
  },
  {
    id: "members",
    label: "Organization",
    description: "Team & members",
    icon: Users,
    href: "/account/members",
  },
  {
    id: "notifications",
    label: "Notifications",
    description: "Alerts & sounds",
    icon: Bell,
    href: "/account/notifications",
  },
];

function AccountSidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="p-3">
      <div className="space-y-1">
        {accountItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;

          return (
            <Link
              key={item.id}
              href={item.href}
              className={cn(
                "w-full flex items-center gap-3 py-2.5 px-3.5 rounded-xl text-left transition-all duration-200",
                isActive
                  ? "bg-gray-900 text-white shadow-sm"
                  : "text-gray-600 hover:bg-gray-100/80 hover:text-gray-900",
              )}
            >
              <Icon
                size={16}
                strokeWidth={1.5}
                className={cn(
                  "flex-shrink-0 transition-colors",
                  isActive ? "text-white" : "text-gray-400",
                )}
              />
              <div className="flex-1 min-w-0">
                <span
                  className={cn(
                    "text-[13px] block leading-tight font-medium",
                    isActive ? "text-white" : "text-gray-800",
                  )}
                >
                  {item.label}
                </span>
                <span
                  className={cn(
                    "text-[11px] block leading-tight mt-0.5",
                    isActive ? "text-gray-400" : "text-gray-400",
                  )}
                >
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

export function AccountLayout({ children }: AccountLayoutProps) {
  const pathname = usePathname();

  return (
    <div className="flex flex-1 min-h-0 bg-[#f8f9fb]">
      <aside className="w-[260px] h-full flex-shrink-0 p-4 pr-0 bg-[#f8f9fb]">
        <div className="h-full min-h-0 flex flex-col bg-white rounded-2xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)]/50 overflow-hidden">
          <div className="flex-1 overflow-y-auto">
            <AccountSidebarNav />
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto bg-[#f8f9fb]">
        <div className="px-10 py-8 max-w-3xl animate-premium-in" key={pathname}>
          {children}
        </div>
      </main>
    </div>
  );
}

