"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Check } from "lucide-react";

const PRESET_COLORS = [
  { name: "Slate", value: "#64748b" },
  { name: "Gray", value: "#6b7280" },
  { name: "Red", value: "#ef4444" },
  { name: "Orange", value: "#f97316" },
  { name: "Amber", value: "#f59e0b" },
  { name: "Yellow", value: "#eab308" },
  { name: "Lime", value: "#84cc16" },
  { name: "Green", value: "#22c55e" },
  { name: "Emerald", value: "#10b981" },
  { name: "Teal", value: "#14b8a6" },
  { name: "Cyan", value: "#06b6d4" },
  { name: "Sky", value: "#0ea5e9" },
  { name: "Blue", value: "#3b82f6" },
  { name: "Indigo", value: "#6366f1" },
  { name: "Violet", value: "#8b5cf6" },
  { name: "Purple", value: "#a855f7" },
  { name: "Fuchsia", value: "#d946ef" },
  { name: "Pink", value: "#ec4899" },
  { name: "Rose", value: "#f43f5e" },
];

interface ColumnColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  label?: string;
}

export function ColumnColorPicker({ value, onChange, label }: ColumnColorPickerProps) {
  const [customColor, setCustomColor] = useState(value);
  const [isCustom, setIsCustom] = useState(
    !PRESET_COLORS.some(c => c.value === value)
  );

  const handlePresetClick = (color: string) => {
    setIsCustom(false);
    onChange(color);
  };

  const handleCustomColorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const color = e.target.value;
    setCustomColor(color);
    setIsCustom(true);
    onChange(color);
  };

  return (
    <div className="space-y-3">
      {label && <Label className="text-base font-semibold text-gray-900">{label}</Label>}
      
      <div className="grid grid-cols-7 gap-2">
        {PRESET_COLORS.map((color) => (
          <button
            key={color.value}
            type="button"
            onClick={() => handlePresetClick(color.value)}
            className="relative group w-full aspect-square rounded-[5px] border-2 transition-all hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
            style={{
              backgroundColor: color.value,
              borderColor: value === color.value && !isCustom ? "#000000" : "transparent",
            }}
            title={color.name}
          >
            {value === color.value && !isCustom && (
              <div className="absolute inset-0 flex items-center justify-center">
                <Check className="h-4 w-4 text-white drop-shadow-md" strokeWidth={3} />
              </div>
            )}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <Label className="text-sm text-gray-500 font-normal">Custom Color</Label>
        <div className="flex items-center gap-3">
          <div className="relative">
            <input
              type="color"
              value={customColor}
              onChange={handleCustomColorChange}
              className="w-20 h-10 rounded-[5px] cursor-pointer border border-gray-300"
            />
          </div>
          <div className="flex-1">
            <input
              type="text"
              value={customColor}
              onChange={(e) => {
                const color = e.target.value;
                setCustomColor(color);
                if (/^#[0-9A-F]{6}$/i.test(color)) {
                  setIsCustom(true);
                  onChange(color);
                }
              }}
              placeholder="#000000"
              className="w-full px-3 py-2 text-base border border-gray-300 rounded-[5px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
