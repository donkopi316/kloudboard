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

  const displayName = [formData.firstName, formData.lastName].filter(Boolean).join(" ");

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-4">
        <div className="relative group cursor-pointer" onClick={() => fileInputRef.current?.click()}>
          <AvatarImage
            src={formData.avatarPreview}
            alt={displayName || "Profile"}
            fallbackText={displayName}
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
        <p className="text-xs text-gray-500">Square image, at least 200x200px. Max 5MB.</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label htmlFor="firstName" className="text-xs font-medium text-gray-500">
            First name
          </label>
          <Input
            id="firstName"
            placeholder="First name"
            value={formData.firstName}
            onChange={(e) => updateField("firstName", e.target.value)}
            autoFocus
            className="h-10 text-sm border-[#E4E7EB] rounded-lg"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="lastName" className="text-xs font-medium text-gray-500">
            Last name
          </label>
          <Input
            id="lastName"
            placeholder="Last name"
            value={formData.lastName}
            onChange={(e) => updateField("lastName", e.target.value)}
            className="h-10 text-sm border-[#E4E7EB] rounded-lg"
          />
        </div>
      </div>
    </div>
  );
}
