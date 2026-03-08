"use client";

import { Workflow } from "lucide-react";

export default function AutomationsPage() {
  return (
    <div className="flex-1 flex items-center justify-center p-8" style={{ paddingBottom: "10vh" }}>
      <div className="text-center max-w-sm">
        <div className="h-14 w-14 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-5">
          <Workflow className="h-7 w-7 text-gray-400" />
        </div>
        <h2 className="text-lg font-semibold text-gray-900 mb-2">Automations</h2>
        <p className="text-sm text-gray-500 mb-4">
          Automate repetitive tasks and create custom workflows to save time across your projects.
        </p>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] bg-[#2563EB]/10 px-3 py-1.5 rounded-full">
          Coming soon
        </span>
      </div>
    </div>
  );
}
