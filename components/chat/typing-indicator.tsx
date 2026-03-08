"use client";

import { cn } from "@/lib/utils";

interface TypingIndicatorProps {
  users: Array<{ name: string; id: string }>;
  className?: string;
}

export function TypingIndicator({ users, className }: TypingIndicatorProps) {
  if (users.length === 0) return null;

  const getTypingText = () => {
    if (users.length === 1) {
      return (
        <>
          <span className="font-medium text-gray-700">{users[0].name}</span>
          {" is typing"}
        </>
      );
    } else if (users.length === 2) {
      return (
        <>
          <span className="font-medium text-gray-700">{users[0].name}</span>
          {" and "}
          <span className="font-medium text-gray-700">{users[1].name}</span>
          {" are typing"}
        </>
      );
    } else {
      return (
        <>
          <span className="font-medium text-gray-700">{users[0].name}</span>
          {` and ${users.length - 1} others are typing`}
        </>
      );
    }
  };

  return (
    <div className={cn("flex items-center gap-2.5 px-5 py-1.5 h-7", className)}>
      <div className="flex items-center gap-[3px]">
        <span className="w-[5px] h-[5px] bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0ms", animationDuration: "1.2s" }} />
        <span className="w-[5px] h-[5px] bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "200ms", animationDuration: "1.2s" }} />
        <span className="w-[5px] h-[5px] bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "400ms", animationDuration: "1.2s" }} />
      </div>
      <span className="text-[12px] text-gray-500">{getTypingText()}</span>
    </div>
  );
}
