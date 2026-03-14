"use client";

import { ArrowRight } from "lucide-react";

interface PlaygroundWelcomeProps {
  onSelectPrompt: (prompt: string) => void;
}

const suggestions = [
  "Help me write a product brief",
  "Analyze my project timeline",
  "Debug a TypeScript error",
  "Draft a client update email",
];

export function PlaygroundWelcome({ onSelectPrompt }: PlaygroundWelcomeProps) {
  return (
    <div className="flex flex-col items-center justify-center h-full px-6">
      <div className="w-full max-w-2xl -mt-16">
        {/* Big heading */}
        <h1 className="text-3xl font-semibold text-gray-900 text-center mb-10">
          What can I help with?
        </h1>

        {/* Suggestion chips */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {suggestions.map((s) => (
            <button
              key={s}
              onClick={() => onSelectPrompt(s)}
              className="flex items-center gap-2 px-4 py-2 rounded-full border border-[#E4E7EB] bg-white text-sm text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-all group"
            >
              <span>{s}</span>
              <ArrowRight className="h-3 w-3 text-gray-300 group-hover:text-gray-500 transition-colors" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
