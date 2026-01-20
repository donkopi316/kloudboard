"use client";

import { HardDrive } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DriveSidebar() {
  return (
    <aside className="w-56 flex flex-col border-r border-gray-200/50 overflow-hidden flex-shrink-0 bg-white">
      <div className="flex-1 overflow-y-auto">
        <nav className="px-3 pt-4 pb-2">
          <Button
            variant="default"
            className="w-full justify-start gap-3 h-10 shadow-sm shadow-primary/20"
          >
            <HardDrive className="h-4 w-4" />
            <span className="text-sm font-medium">My Drive</span>
          </Button>
        </nav>
      </div>
    </aside>
  );
}
