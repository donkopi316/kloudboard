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
import { ScrollArea } from "@/components/ui/scroll-area";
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

  // Warm Next.js for every settings section URL once (same RSC payload; avoids depending on `can` identity).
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
    <div className="flex flex-col md:flex-row h-full overflow-hidden bg-[#fbfbfb]">
      {/* Sidebar — mirrors DriveSidebar structure */}
      <aside className="w-full md:w-[280px] md:h-full flex-shrink-0 p-3 md:pr-0 bg-[#fbfbfb]">
        <div className="max-h-[200px] md:max-h-none md:h-full min-h-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <ScrollArea className="flex-1 min-h-0">
            <div className="px-3 pt-3 pb-4">
              {settingsSections.map((section) => {
                const visibleItems = section.items.filter(
                  (item) => !item.requiredPermission || can(item.requiredPermission)
                );
                if (visibleItems.length === 0) return null;

                return (
                  <div key={section.id} className="mb-3">
                    <div className="px-2 py-1.5">
                      <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">
                        {section.label}
                      </span>
                    </div>
                    <div className="space-y-px">
                      {visibleItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = currentSection === item.id;
                        return (
                          <Link
                            key={item.id}
                            href={item.href || `/settings?section=${item.id}`}
                            className={cn(
                              "w-full flex items-center gap-3 py-2.5 px-3 rounded-xl text-left transition-all duration-150",
                              isActive
                                ? "bg-gray-100"
                                : "hover:bg-gray-50"
                            )}
                          >
                            <Icon size={16} className={cn("flex-shrink-0", isActive ? "text-gray-700" : "text-gray-400")} />
                            <span className={cn(
                              "text-[13px]",
                              isActive ? "font-medium text-gray-900" : "text-gray-700"
                            )}>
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
          </ScrollArea>
        </div>
      </aside>

      {/* Main content — scrollable */}
      <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto px-4 md:px-8 py-5">
          {children}
        </div>
      </main>
    </div>
  );
}
