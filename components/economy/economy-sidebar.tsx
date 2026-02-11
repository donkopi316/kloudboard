"use client";

import { LayoutDashboard, DollarSign, Wallet, TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type EconomySection = "dashboard" | "income" | "expenses" | "payouts" | "wallet";

interface EconomySidebarProps {
  activeSection: EconomySection;
  onSectionChange: (section: EconomySection) => void;
  showWallet?: boolean;
  showAdminSections?: boolean;
  pendingApprovalsCount?: number;
  pendingPayoutsCount?: number;
  can?: (permission: string) => boolean;
}

interface NavItem {
  id: EconomySection;
  icon: typeof LayoutDashboard;
  label: string;
  badge?: number;
}

export function EconomySidebar({
  activeSection,
  onSectionChange,
  showWallet = true,
  showAdminSections = true,
  pendingApprovalsCount = 0,
  pendingPayoutsCount = 0,
  can = () => true,
}: EconomySidebarProps) {
  // Define all admin items with their required permissions
  const allAdminItems: Array<NavItem & { permission?: string }> = [
    { id: "dashboard", icon: LayoutDashboard, label: "Overview", permission: "economy_view_overview" },
    { id: "income", icon: TrendingUp, label: "Income", permission: "economy_view_income" },
    { id: "expenses", icon: TrendingDown, label: "Expenses", permission: "economy_view_expenses" },
    { id: "payouts", icon: DollarSign, label: "Payouts", badge: pendingApprovalsCount + pendingPayoutsCount, permission: "economy_view_payouts" },
  ];

  // Filter admin items based on permissions
  const adminItems = showAdminSections 
    ? allAdminItems.filter(item => !item.permission || can(item.permission))
    : [];

  // Build final items list
  const walletItem: NavItem = { id: "wallet" as const, icon: Wallet, label: "My Wallet" };
  const items: NavItem[] = showWallet && can("economy_view_wallet")
    ? [...adminItems, walletItem]
    : adminItems;

  return (
    <aside className="w-52 flex flex-col overflow-hidden flex-shrink-0 bg-white border-r border-gray-200/50">
      <div className="flex-1 overflow-y-auto">
        <nav className="space-y-1 px-3 py-4">
          {items.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSectionChange(item.id)}
                className={cn(
                  "w-full flex items-center h-10 rounded-lg transition-all duration-150",
                  isActive
                    ? "bg-primary text-white shadow-sm shadow-primary/20"
                    : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                )}
              >
                <div className="w-10 h-10 flex items-center justify-center flex-shrink-0">
                  <item.icon className={cn("h-5 w-5", isActive ? "text-white" : "text-gray-500")} />
                </div>
                <span className="text-sm font-medium pr-3">{item.label}</span>
                {item.badge && item.badge > 0 && (
                  <span className={cn(
                    "ml-auto mr-3 text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1.5 flex items-center justify-center",
                    isActive ? "bg-white/20 text-white" : "bg-primary text-white"
                  )}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
