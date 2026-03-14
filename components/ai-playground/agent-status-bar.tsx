"use client";

import { Globe, Terminal, PenTool, Sparkles } from "lucide-react";

export type AgentStatus = "idle" | "thinking" | "browsing" | "executing" | "writing";

interface AgentStatusBarProps {
  status: AgentStatus;
}

const statusConfig: Record<
  Exclude<AgentStatus, "idle">,
  { icon: typeof Globe; label: string }
> = {
  thinking: { icon: Sparkles, label: "Thinking" },
  browsing: { icon: Globe, label: "Searching the web" },
  executing: { icon: Terminal, label: "Running code" },
  writing: { icon: PenTool, label: "Writing" },
};

export function AgentStatusBar({ status }: AgentStatusBarProps) {
  if (status === "idle") return null;

  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <div className="flex items-center gap-2 py-1">
      <div className="flex items-center gap-2 text-[13px] text-gray-400">
        <Icon className="h-4 w-4 animate-pulse" />
        <span>{config.label}</span>
        <span className="inline-flex gap-[3px]">
          <span className="h-1 w-1 rounded-full bg-gray-300 animate-[ai-pulse_1.4s_ease-in-out_infinite]" />
          <span className="h-1 w-1 rounded-full bg-gray-300 animate-[ai-pulse_1.4s_ease-in-out_0.2s_infinite]" />
          <span className="h-1 w-1 rounded-full bg-gray-300 animate-[ai-pulse_1.4s_ease-in-out_0.4s_infinite]" />
        </span>
      </div>
    </div>
  );
}
