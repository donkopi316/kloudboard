"use client";

import { useState, useRef, useEffect } from "react";
import { Wrench, Globe, Terminal, FileText, Image, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface Tool {
  id: string;
  name: string;
  icon: typeof Globe;
  description: string;
}

const availableTools: Tool[] = [
  { id: "web-search", name: "Web Search", icon: Globe, description: "Search the internet" },
  { id: "code-interpreter", name: "Code Interpreter", icon: Terminal, description: "Execute code" },
  { id: "file-reader", name: "File Reader", icon: FileText, description: "Read and parse files" },
  { id: "image-gen", name: "Image Generation", icon: Image, description: "Generate images" },
];

export function ToolSelector() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTools, setActiveTools] = useState<Set<string>>(
    new Set(["web-search", "code-interpreter"])
  );
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen]);

  function toggleTool(id: string) {
    setActiveTools((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen((v) => !v)}
        className={cn(
          "flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium transition-all",
          "text-gray-500 hover:text-gray-700 hover:bg-gray-100"
        )}
      >
        <Wrench className="h-3.5 w-3.5" />
        <span>Tools</span>
        {activeTools.size > 0 && (
          <span className="flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-gray-900 text-white text-[10px] font-semibold">
            {activeTools.size}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute bottom-full left-0 mb-2 w-56 bg-white rounded-xl border border-[#E4E7EB] shadow-lg py-1.5 z-50">
          <div className="px-3 py-1.5 border-b border-[#E4E7EB]">
            <p className="text-xs font-medium text-gray-500">Available Tools</p>
          </div>
          {availableTools.map((tool) => {
            const isActive = activeTools.has(tool.id);
            return (
              <button
                key={tool.id}
                onClick={() => toggleTool(tool.id)}
                className="w-full flex items-center gap-3 px-3 py-2 hover:bg-gray-50 transition-colors"
              >
                <div className="h-7 w-7 rounded-lg bg-gray-50 flex items-center justify-center shrink-0">
                  <tool.icon className="h-3.5 w-3.5 text-gray-500" />
                </div>
                <div className="flex-1 text-left min-w-0">
                  <p className="text-[13px] font-medium text-gray-900">{tool.name}</p>
                  <p className="text-[11px] text-gray-400">{tool.description}</p>
                </div>
                <div
                  className={cn(
                    "h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors",
                    isActive
                      ? "bg-gray-900 border-gray-900"
                      : "border-gray-300 bg-white"
                  )}
                >
                  {isActive && <Check className="h-3 w-3 text-white" />}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
