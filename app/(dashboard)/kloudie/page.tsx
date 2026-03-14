"use client";

import { useState } from "react";
import { MessageSquare, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageLayout, PageNavbar, PageContentFullHeight } from "@/components/page-layout";
import { PlaygroundLayout } from "@/components/ai-playground/playground-layout";
import { KloudieCreations } from "@/components/ai-playground/kloudie-creations";

type KloudieTab = "agent" | "creations";

function TabToggle({ activeTab, onTabChange }: { activeTab: KloudieTab; onTabChange: (tab: KloudieTab) => void }) {
  return (
    <div className="flex items-center gap-0.5 rounded-lg bg-gray-100 p-0.5">
      <button
        onClick={() => onTabChange("agent")}
        className={cn(
          "flex items-center gap-1.5 h-7 px-3 rounded-md text-[12px] font-medium transition-all",
          activeTab === "agent"
            ? "bg-white text-gray-900 shadow-sm"
            : "text-gray-500 hover:text-gray-700"
        )}
      >
        <MessageSquare className="h-3.5 w-3.5" />
        Agent
      </button>
      <button
        onClick={() => onTabChange("creations")}
        className={cn(
          "flex items-center gap-1.5 h-7 px-3 rounded-md text-[12px] font-medium transition-all",
          activeTab === "creations"
            ? "bg-white text-gray-900 shadow-sm"
            : "text-gray-500 hover:text-gray-700"
        )}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
        Creations
      </button>
    </div>
  );
}

export default function KloudiePage() {
  const [activeTab, setActiveTab] = useState<KloudieTab>("agent");

  return (
    <PageLayout>
      <PageNavbar
        title={
          <span className="flex items-center gap-2">
            Kloudie
            <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-500">
              Coming Soon
            </span>
          </span>
        }
        actions={<TabToggle activeTab={activeTab} onTabChange={setActiveTab} />}
      />
      <PageContentFullHeight>
        {activeTab === "agent" ? <PlaygroundLayout /> : <KloudieCreations />}
      </PageContentFullHeight>
    </PageLayout>
  );
}
