"use client";

import { useRef } from "react";
import { Camera } from "lucide-react";
import { AvatarImage } from "@/components/ui/avatar-image";
import { Input } from "@/components/ui/input";
import type { ProfileStepProps } from "../types";

export function ProfileStep({ formData, updateField }: ProfileStepProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) return;

    updateField("avatarFile", file);

    const reader = new FileReader();
    reader.onload = (event) => {
      updateField("avatarPreview", event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-4">
        <div className="relative group cursor-pointer" onClick={() => fileInputRef.current?.click()}>
          <AvatarImage
            src={formData.avatarPreview}
            alt={formData.fullName || "Profile"}
            fallbackText={formData.fullName}
            size="xl"
            className="h-20 w-20 text-xl"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
            <Camera className="h-5 w-5 text-white" />
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileSelect}
          />
        </div>
        <p className="text-xs text-gray-400">Click to upload photo</p>
        <p className="text-xs text-gray-500">Square image, at least 200×200px. Max 5MB.</p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="fullName" className="text-xs font-medium text-gray-500">
          Full name
        </label>
        <Input
          id="fullName"
          placeholder="Your name"
          value={formData.fullName}
          onChange={(e) => updateField("fullName", e.target.value)}
          autoFocus
          className="h-10 text-sm border-[#E4E7EB] rounded-lg"
        />
      </div>
    </div>
  );
}
