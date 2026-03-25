"use client";

import { LayoutDashboard, Wallet } from "lucide-react";

export type EconomyView = "admin" | "wallet";

interface EconomyViewToggleProps {
  activeView: EconomyView;
  onChange: (view: EconomyView) => void;
}

export function EconomyViewToggle({ activeView, onChange }: EconomyViewToggleProps) {
  return (
    <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
      <button
        onClick={() => onChange("admin")}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
          activeView === "admin"
            ? "bg-white text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <LayoutDashboard size={14} />
        Overview
      </button>
      <button
        onClick={() => onChange("wallet")}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
          activeView === "wallet"
            ? "bg-white text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <Wallet size={14} />
        My Earnings
      </button>
    </div>
  );
}
