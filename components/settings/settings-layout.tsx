"use client";

import { ReactNode, useEffect } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import Link from "next/link";
import {
  Users,
  Info,
  CreditCard,
} from "lucide-react";
import { PermissionKey } from "@/lib/permissions";

interface SettingsSection {
  id: string;
  label: string;
  items: SettingItem[];
}

interface SettingItem {
  id: string;
  label: string;
  icon: any;
  /** Permission key required to see this item. If omitted, always visible. */
  requiredPermission?: PermissionKey;
  href?: string;
}

const settingsSections: SettingsSection[] = [
  {
    id: "project",
    label: "PROJECT",
    items: [
      {
        id: "general",
        label: "General",
        icon: Info,
      },
    ],
  },
  {
    id: "team",
    label: "TEAM",
    items: [
      {
        id: "members",
        label: "Project Members",
        icon: Users,
        requiredPermission: "team_view_members",
      },
      {
        id: "billing",
        label: "Billing",
        icon: CreditCard,
        requiredPermission: "settings_manage_billing",
      },
    ],
  },
];

interface SettingsLayoutProps {
  children: ReactNode;
  currentSection: string;
  isOwner: boolean;
  can: (key: PermissionKey) => boolean;
}

export function SettingsLayout({ children, currentSection, isOwner, can }: SettingsLayoutProps) {
  const router = useRouter();

  useEffect(() => {
    const hrefs = new Set<string>();
    settingsSections.forEach((section) => {
      section.items.forEach((item) => {
        hrefs.add(item.href || `/settings?section=${item.id}`);
      });
    });
    hrefs.forEach((href) => router.prefetch(href));
  }, [router]);

  return (
    <div className="flex h-full overflow-hidden">
      {/* Settings nav */}
      <aside className="w-[220px] h-full flex-shrink-0 border-r border-gray-200 py-4 px-3">
        <div className="space-y-4">
          {settingsSections.map((section) => {
            const visibleItems = section.items.filter(
              (item) => !item.requiredPermission || can(item.requiredPermission)
            );
            if (visibleItems.length === 0) return null;

            return (
              <div key={section.id}>
                <div className="px-2.5 pb-1.5">
                  <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">
                    {section.label}
                  </span>
                </div>
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentSection === item.id;
                    return (
                      <Link
                        key={item.id}
                        href={item.href || `/settings?section=${item.id}`}
                        className={cn(
                          "w-full flex items-center gap-2.5 py-2 px-2.5 rounded-lg text-left transition-colors duration-150",
                          isActive
                            ? "bg-gray-100 text-gray-900"
                            : "text-gray-500 hover:bg-gray-50 hover:text-gray-700"
                        )}
                      >
                        <Icon size={15} className="flex-shrink-0" />
                        <span className={cn("text-[13px]", isActive && "font-medium")}>
                          {item.label}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto px-8 py-5">
          {children}
        </div>
      </main>
    </div>
  );
}
