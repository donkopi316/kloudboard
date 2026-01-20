"use client";

import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import {
  Users,
  Shield,
  Info,
  CreditCard,
} from "lucide-react";

interface SettingsSection {
  id: string;
  label: string;
  items: SettingItem[];
}

interface SettingItem {
  id: string;
  label: string;
  icon: any;
  ownerOnly?: boolean;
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
        ownerOnly: false,
      },
      {
        id: "roles",
        label: "Permission Templates",
        icon: Shield,
        ownerOnly: true,
      },
      {
        id: "billing",
        label: "Billing",
        icon: CreditCard,
        ownerOnly: true,
      },
    ],
  },

];

interface SettingsLayoutProps {
  children: ReactNode;
  currentSection: string;
  isOwner: boolean;
}

export function SettingsLayout({ children, currentSection, isOwner }: SettingsLayoutProps) {
  return (
    <div className="flex flex-1 min-h-0 bg-[#FAFAFA]">
      <aside className="w-56 flex flex-col border-r border-[#e2e5e9] shrink-0 bg-white">
        <div className="flex-1 overflow-y-auto">
          <nav className="space-y-6 px-4 pt-6 pb-4">
            {settingsSections.map((section) => {
              const visibleItems = section.items.filter(
                (item) => !item.ownerOnly || isOwner
              );
              if (visibleItems.length === 0) return null;

              return (
                <div key={section.id} className="space-y-1">
                  <p className="text-[11px] font-bold text-gray-900 uppercase tracking-wider mb-3 px-3">
                    {section.label}
                  </p>
                  <div className="space-y-1">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = currentSection === item.id;
                      return (
                        <Link
                          key={item.id}
                          href={item.href || `/dashboard/settings?section=${item.id}`}
                          className={cn(
                            "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-200 h-10",
                            isActive
                              ? "bg-[#2463EB] text-white font-medium"
                              : "text-gray-700 hover:bg-gray-100 hover:text-gray-900"
                          )}
                        >
                          <Icon className={cn(
                            "h-4 w-4 shrink-0",
                            isActive ? "text-white" : "text-gray-500"
                          )} />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto bg-[#FAFAFA]">
        <div className="p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
